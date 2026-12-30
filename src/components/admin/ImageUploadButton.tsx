"use client";

import { useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { adminErrorMessage } from "@/components/admin/AdminUI";
import { adminToast } from "@/components/admin/AdminToast";

/**
 * 어드민 폼 공용 이미지 업로드 버튼.
 * purpose는 서버(src/lib/imageUpload.ts)의 용도 표와 맞춘다.
 * 용도별 권한 검사는 서버에서 하며, 성공하면 공개 URL을 콜백으로 넘긴다.
 */
export function useImageUpload({
  purpose,
  successMessage = "이미지를 업로드했습니다.",
  onUploaded,
}: {
  purpose: string;
  successMessage?: string;
  onUploaded: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      adminToast.error("이미지는 10MB 이하만 업로드할 수 있습니다.");
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("purpose", purpose);
      body.append("file", file);
      const res = await fetch("/api/uploads/image", {
        method: "POST",
        body,
      });
      if (!res.ok) {
        adminToast.error(
          await adminErrorMessage(res, "이미지 업로드에 실패했습니다."),
        );
        return;
      }
      const data = (await res.json()) as { url?: string };
      if (!data.url) {
        adminToast.error("이미지 업로드에 실패했습니다.");
        return;
      }
      onUploaded(data.url);
      adminToast.success(successMessage);
    } catch {
      adminToast.error(
        "이미지 업로드에 실패했습니다. 네트워크 상태를 확인해 주세요.",
      );
    } finally {
      setUploading(false);
    }
  };

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/gif"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void handleFile(file);
      }}
    />
  );
  return {
    uploading,
    openFilePicker: () => inputRef.current?.click(),
    fileInput,
  };
}

export function ImageUploadButton(props: {
  purpose: string;
  successMessage?: string;
  onUploaded: (url: string) => void;
}) {
  const { uploading, openFilePicker, fileInput } = useImageUpload(props);
  return (
    <>
      <button
        type="button"
        disabled={uploading}
        onClick={openFilePicker}
        className="admin-btn flex-none disabled:opacity-40"
      >
        <ImageUp size={16} aria-hidden />
        {uploading ? "업로드 중…" : "업로드"}
      </button>
      {fileInput}
    </>
  );
}
