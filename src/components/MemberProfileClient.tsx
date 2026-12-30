"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { ImageUploadButton } from "@/components/admin/ImageUploadButton";
import LogoutButton from "@/components/LogoutButton";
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
}: {
  profile: MemberProfile;
  align?: "center" | "left";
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
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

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
      <section className="rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)] p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <MemberAvatar name={name || profile.name} image={image} />
          <div className="min-w-0">
            <p className="truncate text-xl font-extrabold tracking-tight text-[var(--ink)]">
              {name || profile.name}
            </p>
            <p className="truncate text-sm text-[var(--muted)]">{profile.email}</p>
            <span className="mt-1.5 inline-block rounded-full bg-[var(--mint-chip)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent)]">
              {profile.roleLabel}
            </span>
          </div>
        </div>

        <div className="mt-6 grid gap-4">
          <label className="grid gap-1.5 text-sm font-bold text-[var(--ink)]">
            이름
            <input
              value={name}
              maxLength={50}
              onChange={(e) => setName(e.target.value)}
              className="admin-input"
              autoComplete="name"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-[var(--ink)]">
            이메일
            <input
              value={profile.email}
              readOnly
              disabled
              className="admin-input bg-[var(--surface)] text-[var(--muted)]"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-[var(--ink)]">
            소개글
            <textarea
              value={bio}
              maxLength={500}
              rows={4}
              onChange={(e) => setBio(e.target.value)}
              placeholder="자신을 소개해 주세요."
              className="admin-input h-auto resize-y py-2.5 leading-relaxed"
            />
            <span className="text-right text-xs font-medium text-[var(--muted)]">
              {bio.length} / 500
            </span>
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-[var(--ink)]">
            좋아하는 보컬로이드
            <input
              value={favoriteVocaloid}
              maxLength={100}
              onChange={(e) => setFavoriteVocaloid(e.target.value)}
              placeholder="예: 하츠네 미쿠"
              className="admin-input"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-[var(--ink)]">
            SNS 링크
            <input
              value={snsUrl}
              maxLength={2048}
              inputMode="url"
              onChange={(e) => setSnsUrl(e.target.value)}
              placeholder="예: x.com/username"
              className="admin-input"
            />
          </label>
          <div className="grid gap-1.5 text-sm font-bold text-[var(--ink)]">
            프로필 이미지
            <div className="flex flex-wrap items-center gap-2">
              <ImageUploadButton
                purpose="profile-image"
                successMessage="프로필 이미지를 업로드했습니다. 저장하면 반영됩니다."
                onUploaded={(url) => setImage(url)}
              />
              {image && (
                <button
                  type="button"
                  onClick={() => setImage(null)}
                  className="admin-btn"
                >
                  기본 이미지로
                </button>
              )}
            </div>
            <p className="text-xs font-medium text-[var(--muted)]">
              이미지가 없으면 이름 첫 글자 이니셜이 표시됩니다.
            </p>
          </div>
        </div>

        {message && (
          <p
            role="status"
            className={`mt-4 rounded-[10px] px-3.5 py-2.5 text-sm font-semibold ${
              message.ok
                ? "bg-[var(--mint-chip)] text-[var(--accent)]"
                : "bg-[var(--danger)]/10 text-[var(--danger-ink)]"
            }`}
          >
            {message.text}
          </p>
        )}

        <button
          type="button"
          onClick={save}
          disabled={saving || !name.trim()}
          className="admin-btn admin-btn-primary mt-5 flex min-h-11 w-full items-center justify-center rounded-full text-[15px] disabled:opacity-50"
        >
          {saving ? "저장 중…" : "저장하기"}
        </button>
      </section>

      <section className="mt-3 rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)]">
        <LogoutButton className="flex min-h-14 w-full items-center justify-between px-5 text-[15px] font-bold text-[var(--ink)] transition-colors hover:text-[var(--danger-ink)] sm:px-6">
          <span className="flex items-center gap-2">로그아웃</span>
          <ChevronRight className="h-5 w-5 text-[var(--muted)]" aria-hidden />
        </LogoutButton>
      </section>
      <AdminToastViewport />
    </div>
  );
}
