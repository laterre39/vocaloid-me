import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { AdminPermission } from "@/lib/permissions";

/**
 * 어드민 이미지 업로드 (Supabase Storage 공개 버킷 `images`).
 *
 * 용도(purpose)마다 필요한 어드민 권한과 저장 폴더를 정한다.
 * 새 화면에 업로드를 붙일 때는 여기에 항목을 추가하면 된다.
 * 예: 갤러리가 DB화되면 `gallery: { permission: "gallery", folder: "gallery" }`
 * 처럼 권한을 새로 만들고 이 표에 한 줄 추가하는 식으로 재사용한다.
 */
export const IMAGE_UPLOAD_PURPOSES = {
  "album-cover": { permission: "albums", folder: "albums" },
  "promo-popup": { permission: "promoPopups", folder: "promo-popups" },
  // permission이 null이면 어드민 권한 없이 로그인한 본인 누구나 올릴 수 있다.
  "profile-image": { permission: null, folder: "profiles" },
} as const satisfies Record<
  string,
  { permission: AdminPermission | null; folder: string }
>;

export type ImageUploadPurpose = keyof typeof IMAGE_UPLOAD_PURPOSES;

export function isImageUploadPurpose(
  value: unknown,
): value is ImageUploadPurpose {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(IMAGE_UPLOAD_PURPOSES, value)
  );
}

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB
const MAX_IMAGE_PIXELS = 50_000_000; // 디코딩 폭탄 방지
const MAX_DIMENSION = 1600; // 긴 변 상한 (표지·갤러리 표시 크기 대비 충분)
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "gif"]);

export class ImageUploadError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

interface OptimizedImage {
  body: Buffer;
  contentType: string;
  extension: string;
  width: number | null;
  height: number | null;
}

/**
 * 업로드 이미지를 검증하고 최적화한다.
 * - 실제 포맷은 파일 내용(sharp 메타데이터)으로 확인해 MIME 위조를 막는다.
 * - EXIF 회전을 반영하고 메타데이터를 제거한다.
 * - 긴 변 1600px 상한으로 줄이고 WebP(품질 82)로 변환한다.
 * - 애니메이션(gif·움직이는 webp/png)은 프레임을 보존해 긴 변 상한까지만 줄인다.
 */
export async function optimizeImage(
  input: Buffer,
): Promise<OptimizedImage> {
  let metadata;
  try {
    metadata = await sharp(input, {
      limitInputPixels: MAX_IMAGE_PIXELS,
    }).metadata();
  } catch {
    throw new ImageUploadError("이미지 파일을 읽을 수 없습니다.");
  }

  if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
    throw new ImageUploadError(
      "jpg, png, webp, gif 이미지만 업로드할 수 있습니다.",
    );
  }
  if (
    metadata.width &&
    metadata.height &&
    metadata.width * metadata.height > MAX_IMAGE_PIXELS
  ) {
    throw new ImageUploadError("이미지 해상도가 너무 큽니다.");
  }
  // 애니메이션 프레임 수까지 곱해 디코딩 폭탄을 막는다.
  const pages = metadata.pages ?? 1;
  if (
    metadata.width &&
    (metadata.pageHeight ?? metadata.height) &&
    metadata.width * (metadata.pageHeight ?? metadata.height ?? 0) * pages >
      MAX_IMAGE_PIXELS
  ) {
    throw new ImageUploadError("이미지 해상도가 너무 큽니다.");
  }

  // 애니메이션(gif·움직이는 webp/png)은 프레임을 보존한다.
  // 긴 변이 상한을 넘으면 animated 모드로 줄이고, 프레임이 줄면 거부한다.
  if (metadata.format === "gif" || pages > 1) {
    const contentTypes: Record<string, string> = {
      gif: "image/gif",
      webp: "image/webp",
      png: "image/png",
      jpeg: "image/jpeg",
    };
    const frameHeight = metadata.pageHeight ?? metadata.height ?? null;
    const longest = Math.max(metadata.width ?? 0, frameHeight ?? 0);
    if (longest <= MAX_DIMENSION) {
      return {
        body: input,
        contentType: contentTypes[metadata.format] ?? "application/octet-stream",
        extension: metadata.format === "jpeg" ? "jpg" : metadata.format,
        width: metadata.width ?? null,
        height: frameHeight,
      };
    }
    try {
      const pipeline = sharp(input, {
        animated: true,
        limitInputPixels: MAX_IMAGE_PIXELS,
      }).resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      });
      const { data, info } = await (
        metadata.format === "webp"
          ? pipeline.webp({ quality: 82 })
          : metadata.format === "png"
            ? pipeline.png()
            : pipeline.gif()
      ).toBuffer({ resolveWithObject: true });
      const outMeta = await sharp(data).metadata();
      if ((outMeta.pages ?? 1) < pages) {
        throw new ImageUploadError(
          `애니메이션 이미지는 긴 변 ${MAX_DIMENSION}px 이하로 줄여서 업로드해 주세요.`,
        );
      }
      return {
        body: data,
        contentType: contentTypes[metadata.format] ?? "application/octet-stream",
        extension: metadata.format === "jpeg" ? "jpg" : metadata.format,
        width: info.width,
        height: outMeta.pageHeight ?? info.height,
      };
    } catch (error) {
      if (error instanceof ImageUploadError) throw error;
      throw new ImageUploadError(
        `애니메이션 이미지를 줄이지 못했습니다. 긴 변 ${MAX_DIMENSION}px 이하로 줄여서 업로드해 주세요.`,
      );
    }
  }

  try {
    const { data, info } = await sharp(input, {
      limitInputPixels: MAX_IMAGE_PIXELS,
    })
      .rotate()
      .resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return {
      body: data,
      contentType: "image/webp",
      extension: "webp",
      width: info.width,
      height: info.height,
    };
  } catch {
    throw new ImageUploadError("이미지를 변환하지 못했습니다.");
  }
}

/**
 * 최적화된 이미지를 Supabase Storage에 올리고 공개 URL을 반환한다.
 * 새 secret 키(sb_secret_)는 Authorization Bearer가 아니라 apikey 헤더로 보낸다.
 */
export async function uploadImageToStorage(
  purpose: ImageUploadPurpose,
  image: OptimizedImage,
): Promise<{ url: string; path: string }> {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!baseUrl || !secretKey) {
    throw new ImageUploadError(
      "이미지 저장소가 설정되지 않았습니다. 관리자에게 문의해 주세요.",
      500,
    );
  }

  const { folder } = IMAGE_UPLOAD_PURPOSES[purpose];
  const year = new Date().getUTCFullYear();
  const path = `${folder}/${year}/${randomUUID()}.${image.extension}`;

  let response: Response;
  try {
    response = await fetch(
      `${baseUrl}/storage/v1/object/images/${path}`,
      {
        method: "POST",
        headers: {
          apikey: secretKey,
          "Content-Type": image.contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
          "x-upsert": "false",
        },
        body: new Uint8Array(image.body),
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch {
    throw new ImageUploadError(
      "이미지 저장소에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      502,
    );
  }

  if (!response.ok) {
    console.error(
      "[image-upload] Supabase Storage 업로드 실패:",
      response.status,
      await response.text().catch(() => ""),
    );
    throw new ImageUploadError(
      "이미지 업로드에 실패했습니다. 잠시 후 다시 시도해 주세요.",
      502,
    );
  }

  return {
    url: `${baseUrl}/storage/v1/object/public/images/${path}`,
    path,
  };
}

/**
 * 우리 스토리지(images 버킷) 공개 URL이면 해당 파일을 삭제한다.
 * 외부 URL은 건드리지 않고, 실패해도 예외를 던지지 않는다
 * (삭제 실패가 저장을 막으면 안 된다).
 */
export async function deleteStorageImageByUrl(
  url: string | null | undefined,
): Promise<void> {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !baseUrl || !secretKey) return;
  let path: string;
  try {
    const parsed = new URL(url);
    if (parsed.origin !== new URL(baseUrl).origin) return;
    const prefix = "/storage/v1/object/public/images/";
    if (!parsed.pathname.startsWith(prefix)) return;
    path = decodeURIComponent(parsed.pathname.slice(prefix.length));
    if (!path || path.includes("..")) return;
  } catch {
    return;
  }
  try {
    const response = await fetch(`${baseUrl}/storage/v1/object/images/${path}`, {
      method: "DELETE",
      headers: { apikey: secretKey },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok && response.status !== 404) {
      console.error(
        "[image-upload] 옛 이미지 삭제 실패:",
        response.status,
        await response.text().catch(() => ""),
      );
    }
  } catch (error) {
    console.error("[image-upload] 옛 이미지 삭제 실패:", error);
  }
}

/** 저장으로 이미지가 교체됐으면 옛 업로드 파일을 정리한다. */
export async function deleteReplacedStorageImage(
  beforeUrl: string | null | undefined,
  afterUrl: string | null | undefined,
): Promise<void> {
  if (!beforeUrl || beforeUrl === afterUrl) return;
  await deleteStorageImageByUrl(beforeUrl);
}
