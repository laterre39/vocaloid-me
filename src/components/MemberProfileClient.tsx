"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ChevronRight, Loader2, Pencil } from "lucide-react";
import { useImageUpload } from "@/components/admin/ImageUploadButton";
import LogoutButton from "@/components/LogoutButton";
import { SnsIcon, snsLabel } from "@/components/SnsIcon";
import { vocaloidColor } from "@/lib/vocaloidColor";
import { AdminToastViewport } from "@/components/admin/AdminToast";

export interface MemberProfile {
  name: string;
  email: string;
  image: string | null;
  roleLabel: string;
  bio: string;
  favoriteVocaloid: string;
  snsUrl: string;
}

/** 이니셜 원형 아바타. 이미지가 있으면 이미지를, 없거나 로드에 실패하면 이름 첫 글자를 보여준다. */
export function MemberAvatar({
  name,
  image,
  size = 72,
}: {
  name: string;
  image: string | null;
  size?: number;
}) {
  // 실패한 주소만 기억해, 이미지가 바뀌면 새 이미지를 다시 시도한다.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (image && failedSrc !== image) {
    return (
      // 업로드·소셜 프로필 이미지는 외부 주소라 최적화를 거치지 않는다.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(image)}
        className="flex-none rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid flex-none place-items-center rounded-full bg-miku-400 font-extrabold text-miku-ink"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
    >
      {(name.trim().slice(0, 1) || "?").toUpperCase()}
    </span>
  );
}

export function MemberProfileClient({
  profile,
  align = "center",
  showLogout = true,
}: {
  profile: MemberProfile;
  align?: "center" | "left";
  /** 어드민 진입 시에는 상단바에 로그아웃이 따로 있어 행을 숨긴다. */
  showLogout?: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(profile.name);
  const [image, setImage] = useState<string | null>(profile.image);
  const [bio, setBio] = useState(profile.bio);
  const [favoriteVocaloid, setFavoriteVocaloid] = useState(
    profile.favoriteVocaloid,
  );
  const [snsUrl, setSnsUrl] = useState(profile.snsUrl);
  const [saving, setSaving] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  // 저장된 값 스냅샷과 비교해 이탈 경고를 띄운다 (어드민 폼 dirty 확인과 같은 문구).
  const savedRef = useRef({
    name: profile.name,
    image: profile.image,
    bio: profile.bio,
    favoriteVocaloid: profile.favoriteVocaloid,
    snsUrl: profile.snsUrl,
  });
  const dirty =
    name !== savedRef.current.name ||
    image !== savedRef.current.image ||
    bio !== savedRef.current.bio ||
    favoriteVocaloid !== savedRef.current.favoriteVocaloid ||
    snsUrl !== savedRef.current.snsUrl;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement).closest?.("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      setPendingHref(url.pathname + url.search + url.hash);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const {
    uploading: uploadingImage,
    openFilePicker,
    fileInput: imageFileInput,
  } = useImageUpload({
    purpose: "profile-image",
    successMessage: "프로필 이미지를 업로드했습니다. 저장하면 반영됩니다.",
    onUploaded: (url) => setImage(url),
  });

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, image, bio, favoriteVocaloid, snsUrl }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        user?: {
          name: string | null;
          image: string | null;
          bio?: string | null;
          favorite_vocaloid?: string | null;
          sns_url?: string | null;
        };
      } | null;
      if (!res.ok) {
        setMessage({
          ok: false,
          text: data?.error ?? "저장에 실패했습니다. 잠시 후 다시 시도해 주세요.",
        });
        return;
      }
      if (data?.user) {
        setName(data.user.name ?? name);
        setImage(data.user.image);
        setBio(data.user.bio ?? "");
        setFavoriteVocaloid(data.user.favorite_vocaloid ?? "");
        setSnsUrl(data.user.sns_url ?? "");
      }
      savedRef.current = {
        name: data?.user?.name ?? name,
        image: data?.user ? data.user.image : image,
        bio: data?.user?.bio ?? bio,
        favoriteVocaloid: data?.user?.favorite_vocaloid ?? favoriteVocaloid,
        snsUrl: data?.user?.sns_url ?? snsUrl,
      };
      setMessage({ ok: true, text: "회원 정보를 저장했습니다." });
      router.refresh();
    } catch {
      setMessage({
        ok: false,
        text: "저장에 실패했습니다. 네트워크 상태를 확인해 주세요.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`w-full max-w-2xl ${align === "center" ? "mx-auto" : ""}`}>
      <section className="overflow-hidden rounded-3xl border-[1.5px] border-[var(--line)] bg-[var(--card)]">
        <div
          aria-hidden
          className="relative h-[72px]"
          style={{
            background: "linear-gradient(135deg, #39c5bb, #f4a7c3)",
          }}
        >
          <span className="absolute right-4 top-3 text-sm font-extrabold tracking-[0.2em] text-white/70">
            39
          </span>
        </div>
        <div className="px-5 pb-5 sm:px-6 sm:pb-6">
          <div className="flex items-end justify-between gap-3">
            <button
              type="button"
              onClick={openFilePicker}
              disabled={uploadingImage}
              aria-label="프로필 이미지 변경"
              title="프로필 이미지 변경"
              className="group relative -mt-[42px] inline-flex flex-none rounded-full outline-none transition-transform focus-visible:ring-2 focus-visible:ring-miku-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--card)] disabled:cursor-wait"
              style={{ boxShadow: "0 0 0 4px var(--card)" }}
            >
              <MemberAvatar name={name || profile.name} image={image} size={84} />
              <span
                aria-hidden
                className={`absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white transition-opacity ${
                  uploadingImage
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                }`}
              >
                {uploadingImage ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Camera className="h-6 w-6" />
                )}
              </span>
              <span
                aria-hidden
                className="absolute bottom-0 right-0 grid h-7 w-7 translate-x-1 translate-y-1 place-items-center rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] text-[var(--ink)] shadow-sm transition-colors group-hover:border-miku-400 group-hover:text-[var(--accent)]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
          {imageFileInput}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[22px] font-extrabold tracking-tight text-[var(--ink)]">
                {name || profile.name}
              </p>
              <p className="truncate text-sm text-[var(--muted)]">{profile.email}</p>
            </div>
            <span className="flex-none rounded-full bg-[var(--mint-chip)] px-3 py-1 text-xs font-extrabold text-[var(--accent)]">
              {profile.roleLabel}
            </span>
          </div>
          {(favoriteVocaloid.trim() || snsUrl.trim()) && (
            <div className="mt-4 flex items-end justify-between gap-3 border-t border-[var(--line)] pt-4">
              {favoriteVocaloid.trim() ? (
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-extrabold tracking-[0.08em] text-[var(--muted)] uppercase">
                    좋아하는 보컬로이드
                  </p>
                  <p className="mt-1.5 flex items-start gap-2.5 text-[14.5px] leading-snug font-bold break-keep text-[var(--ink)]">
                    <i
                      aria-hidden
                      className="mt-[5px] h-2.5 w-2.5 flex-none rounded-full"
                      style={{ backgroundColor: vocaloidColor(favoriteVocaloid) }}
                    />
                    <span className="min-w-0">{favoriteVocaloid.trim()}</span>
                  </p>
                </div>
              ) : (
                <span />
              )}
              {snsUrl.trim() && (
                <a
                  href={/^https?:\/\//i.test(snsUrl.trim()) ? snsUrl.trim() : `https://${snsUrl.trim()}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${snsLabel(snsUrl)} 링크`}
                  title={snsLabel(snsUrl)}
                  className="flex h-11 w-11 flex-none items-center justify-center rounded-full border-[1.5px] border-[var(--line)] text-[var(--ink)] transition-colors hover:border-miku-400 hover:text-[var(--accent)]"
                >
                  <SnsIcon url={snsUrl} size={17} />
                </a>
              )}
            </div>
          )}
          {bio.trim() && (
            <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-[var(--muted)]">
              {bio.trim()}
            </p>
          )}
        </div>
      </section>

      <section className="mt-3 rounded-3xl border-[1.5px] border-[var(--line)] bg-[var(--card)] p-5 sm:p-7">
        <h2 className="text-base font-extrabold text-[var(--ink)]">프로필 수정</h2>

        <div className="mt-6 grid gap-6">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1.5 sm:grid-rows-[20px_44px_18px]">
              <span className="flex h-5 items-center text-[13px] font-bold leading-5 text-[var(--ink)]">
                이름
              </span>
              <input
                value={name}
                maxLength={50}
                onChange={(e) => setName(e.target.value)}
                className="admin-input h-11 rounded-xl px-4 transition-shadow focus:shadow-[0_0_0_3px_var(--mint-chip)]"
                autoComplete="name"
              />
              {/* 이메일 설명과 같은 높이의 빈 행으로 2열 하단 정렬을 맞춘다. */}
              <span aria-hidden className="hidden h-[18px] sm:block" />
            </label>
            <label className="grid min-w-0 gap-1.5 sm:grid-rows-[20px_44px_18px]">
              <span className="flex h-5 items-center text-[13px] font-bold leading-5 text-[var(--ink)]">
                이메일
              </span>
              <input
                value={profile.email}
                readOnly
                disabled
                className="admin-input h-11 rounded-xl bg-[var(--surface)] px-4 text-[var(--muted)]"
              />
              <span className="flex h-[18px] items-center text-xs font-medium leading-[18px] text-[var(--muted)]">
                로그인 계정 이메일은 바꿀 수 없습니다.
              </span>
            </label>
          </div>

          <label className="grid gap-1.5">
            <span className="flex h-5 items-center justify-between text-[13px] font-bold leading-5 text-[var(--ink)]">
              소개글
              <span className="text-xs font-medium tabular-nums text-[var(--muted)]">
                {bio.length} / 500
              </span>
            </span>
            <textarea
              value={bio}
              maxLength={500}
              rows={4}
              onChange={(e) => setBio(e.target.value)}
              placeholder="자신을 소개해 주세요."
              className="admin-input resize-y rounded-xl px-4 py-3 leading-relaxed transition-shadow focus:shadow-[0_0_0_3px_var(--mint-chip)]"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1.5">
              <span className="flex h-5 items-center text-[13px] font-bold leading-5 text-[var(--ink)]">
                좋아하는 보컬로이드
              </span>
              <input
                value={favoriteVocaloid}
                maxLength={100}
                onChange={(e) => setFavoriteVocaloid(e.target.value)}
                placeholder="예: 하츠네 미쿠"
                className="admin-input h-11 rounded-xl px-4 transition-shadow focus:shadow-[0_0_0_3px_var(--mint-chip)]"
              />
            </label>
            <label className="grid min-w-0 gap-1.5">
              <span className="flex h-5 items-center text-[13px] font-bold leading-5 text-[var(--ink)]">SNS 링크</span>
              <input
                value={snsUrl}
                maxLength={2048}
                inputMode="url"
                onChange={(e) => setSnsUrl(e.target.value)}
                placeholder="예: x.com/username"
                className="admin-input h-11 rounded-xl px-4 transition-shadow focus:shadow-[0_0_0_3px_var(--mint-chip)]"
              />
            </label>
          </div>
        </div>

        {message && (
          <p
            role="status"
            className={`mt-5 rounded-xl px-4 py-3 text-sm font-semibold ${
              message.ok
                ? "bg-[var(--mint-chip)] text-[var(--accent)]"
                : "bg-[var(--danger)]/10 text-[var(--danger-ink)]"
            }`}
          >
            {message.text}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] font-medium text-[var(--muted)]" aria-live="polite">
            {dirty ? "저장하지 않은 변경 사항이 있습니다." : "모든 변경 사항이 저장됐습니다."}
          </p>
          <button
            type="button"
            onClick={save}
            disabled={saving || !name.trim() || !dirty}
            className="admin-btn admin-btn-primary flex min-h-11 w-full items-center justify-center rounded-full px-8 text-[15px] disabled:opacity-50 sm:w-auto"
          >
            {saving ? "저장 중…" : "저장하기"}
          </button>
        </div>
      </section>

      {showLogout && (
      <section className="mt-3 overflow-hidden rounded-3xl border-[1.5px] border-[var(--line)] bg-[var(--card)]">
        <LogoutButton
          iconSize={18}
          className="group flex min-h-16 w-full items-center gap-3 px-5 py-3 text-left text-[var(--danger-ink)] transition-colors hover:bg-[var(--danger)]/5 sm:px-6"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-tight text-[var(--ink)] transition-colors group-hover:text-[var(--danger-ink)]">
              로그아웃
            </span>
            <span className="mt-0.5 block truncate text-[13px] font-medium text-[var(--muted)]">
              현재 계정에서 로그아웃합니다
            </span>
          </span>
          <ChevronRight
            className="h-5 w-5 flex-none text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--danger-ink)]"
            aria-hidden
          />
        </LogoutButton>
      </section>
      )}
      {pendingHref && (
        <div
          className="fixed inset-0 z-[90] grid place-items-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="입력 내용 확인"
          onClick={() => setPendingHref(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-base font-extrabold text-[var(--ink)]">
              입력 내용을 버리시겠습니까?
            </p>
            <p className="mt-1.5 text-sm text-[var(--muted)]">
              저장하지 않은 변경 내용이 있습니다.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="admin-btn"
                onClick={() => setPendingHref(null)}
              >
                계속 작성
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-primary"
                onClick={() => {
                  const href = pendingHref;
                  dirtyRef.current = false;
                  setPendingHref(null);
                  router.push(href);
                }}
              >
                나가기
              </button>
            </div>
          </div>
        </div>
      )}
      <AdminToastViewport />
    </div>
  );
}
