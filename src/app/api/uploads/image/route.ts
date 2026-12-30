import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/adminAuth";
import { getCachedSession } from "@/lib/session";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  IMAGE_UPLOAD_PURPOSES,
  ImageUploadError,
  MAX_IMAGE_UPLOAD_BYTES,
  isImageUploadPurpose,
  optimizeImage,
  uploadImageToStorage,
} from "@/lib/imageUpload";

export const runtime = "nodejs";

/**
 * 어드민 이미지 업로드.
 * multipart/form-data: file(필수), purpose(필수, 예: album-cover)
 * purpose에 연결된 기능 권한이 있는 계정만 업로드할 수 있다 (에디터 포함).
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(request, "image-upload", 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "업로드가 너무 잦습니다. 잠시 후 다시 시도해 주세요." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  // 본문을 파싱하기 전에 크기를 먼저 걸러, 거대한 요청이 메모리를
  // 차지하지 않게 한다 (multipart 오버헤드 여유 포함).
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_IMAGE_UPLOAD_BYTES + 1024 * 1024) {
    return NextResponse.json(
      { error: "이미지는 10MB 이하만 업로드할 수 있습니다." },
      { status: 413 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "업로드 형식이 올바르지 않습니다." },
      { status: 400 },
    );
  }

  const purpose = formData.get("purpose");
  if (!isImageUploadPurpose(purpose)) {
    return NextResponse.json(
      { error: "업로드 용도가 올바르지 않습니다." },
      { status: 400 },
    );
  }

  const { permission } = IMAGE_UPLOAD_PURPOSES[purpose];
  // permission이 null인 용도(프로필 이미지)는 로그인한 본인이면 권한 무관하게 허용한다.
  const session = permission
    ? await requirePermission(permission)
    : await getCachedSession();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "이미지를 업로드할 권한이 없습니다." },
      { status: 403 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { error: "업로드할 이미지를 선택해 주세요." },
      { status: 400 },
    );
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "이미지는 10MB 이하만 업로드할 수 있습니다." },
      { status: 413 },
    );
  }

  try {
    const input = Buffer.from(await file.arrayBuffer());
    const optimized = await optimizeImage(input);
    const { url, path } = await uploadImageToStorage(purpose, optimized);
    return NextResponse.json({
      url,
      path,
      width: optimized.width,
      height: optimized.height,
      size: optimized.body.length,
    });
  } catch (error) {
    if (error instanceof ImageUploadError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    console.error("[image-upload] 업로드 실패:", error);
    return NextResponse.json(
      { error: "이미지 업로드에 실패했습니다." },
      { status: 500 },
    );
  }
}
