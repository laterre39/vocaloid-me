"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink, Heart, UserPlus } from "lucide-react";
import type { TeamMember } from "@/services/teamMemberService";

const MEMBER_COLORS = ["#39c5bb", "#f2c94c", "#ff7aa8"] as const;
const VISIBLE_COUNT = 3;

function MemberAvatar({ member, color }: { member: TeamMember; color: string }) {
  const [failed, setFailed] = useState(false);
  if (member.image && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={member.image}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-[4.25rem] w-[4.25rem] rounded-full border-[1.5px] border-[var(--line)] object-cover md:h-[4.75rem] md:w-[4.75rem]"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex h-[4.25rem] w-[4.25rem] items-center justify-center rounded-full text-[28px] font-black text-white md:h-[4.75rem] md:w-[4.75rem]"
      style={{ backgroundColor: color }}
    >
      {member.name.charAt(0).toUpperCase()}
    </span>
  );
}

function MemberCard({ member, index }: { member: TeamMember; index: number }) {
  const color = MEMBER_COLORS[index % MEMBER_COLORS.length];
  return (
    <li className="relative flex flex-col rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)] px-[1.375rem] pt-[1.625rem] pb-[1.375rem] transition-[transform,border-color] duration-[180ms] hover:-translate-y-[3px] hover:border-[var(--border-hover)] md:px-[1.625rem] md:pt-[1.875rem] md:pb-6">
      <div className="mb-[1.375rem] flex items-center justify-between gap-4">
        <span aria-hidden className="text-[13px] font-black tracking-[0.04em] tabular-nums text-[var(--accent)]">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span aria-hidden className="text-[11.5px] font-black tracking-[0.14em] text-[var(--muted-faint)]">
          39AREA
        </span>
      </div>

      <div className="mb-5">
        <MemberAvatar member={member} color={color} />
      </div>
      <h3 className="text-[21px] font-black tracking-[-0.01em] break-keep text-[var(--ink-strong)]">
        {member.name}
      </h3>
      <p className="mt-2.5 inline-flex items-center gap-[0.4375rem] self-start text-[11px] font-black tracking-[0.08em] text-[var(--muted-strong)] uppercase">
        <i aria-hidden className="h-[7px] w-[7px] flex-none rounded-full" style={{ backgroundColor: color }} />
        {member.roleLabel}
      </p>

      {member.bio && (
        <blockquote className="mt-5 flex-1">
          <span aria-hidden className="block h-[1.375rem] text-[2rem] leading-none font-black text-[var(--quote-mark)]">
            &ldquo;
          </span>
          <p className="mt-1.5 text-[14.5px] leading-[1.8] break-keep whitespace-pre-line text-[var(--ink-body)]">
            {member.bio}
          </p>
        </blockquote>
      )}

      {(member.favoriteVocaloid || member.snsUrl) && (
        <div className="mt-[1.375rem] flex flex-wrap gap-2 border-t border-[var(--line)] pt-[1.375rem]">
          {member.favoriteVocaloid && (
            <span className="inline-flex min-h-[42px] items-center gap-[0.4375rem] rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] px-[0.9375rem] text-[13px] font-bold text-[var(--ink-body)]">
              <Heart size={15} aria-hidden style={{ color }} />
              {member.favoriteVocaloid}
            </span>
          )}
          {member.snsUrl && (
            <a
              href={member.snsUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${member.name} SNS 링크`}
              className="inline-flex min-h-[42px] items-center gap-[0.4375rem] rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] px-[0.9375rem] text-[13px] font-bold text-[var(--ink-body)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <ExternalLink size={15} aria-hidden />
              SNS
            </a>
          )}
        </div>
      )}
    </li>
  );
}

/** 에디터 모집 중단 카드. 멤버가 3명 미만일 때만 표시된다. */
function RecruitClosedCard({ index }: { index: number }) {
  return (
    <li className="relative flex flex-col rounded-2xl border-[1.5px] border-dashed border-[var(--line-soft)] bg-[var(--card)] px-[1.375rem] pt-[1.625rem] pb-[1.375rem] md:px-[1.625rem] md:pt-[1.875rem] md:pb-6">
      <div className="mb-[1.375rem] flex items-center justify-between gap-4">
        <span aria-hidden className="text-[13px] font-black tracking-[0.04em] tabular-nums text-[var(--muted-strong)]">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span aria-hidden className="text-[11.5px] font-black tracking-[0.14em] text-[var(--muted-faint)]">
          39AREA
        </span>
      </div>

      <span
        aria-hidden
        className="mb-5 flex h-[4.25rem] w-[4.25rem] items-center justify-center rounded-full border-[1.5px] border-dashed border-[var(--line-soft)] text-[var(--muted-faint)] md:h-[4.75rem] md:w-[4.75rem]"
      >
        <UserPlus className="h-8 w-8" />
      </span>
      <h3 className="text-[21px] font-black tracking-[-0.01em] text-[var(--ink-strong)]">
        에디터 모집 중단
      </h3>
      <p className="mt-2.5 inline-flex items-center gap-[0.4375rem] self-start text-[11px] font-black tracking-[0.08em] text-[var(--muted-strong)] uppercase">
        <i aria-hidden className="h-[7px] w-[7px] flex-none rounded-full bg-miku-pink" />
        Editor
      </p>

      <blockquote className="mt-5 flex-1">
        <span aria-hidden className="block h-[1.375rem] text-[2rem] leading-none font-black text-[var(--quote-mark)]">
          &ldquo;
        </span>
        <p className="mt-1.5 text-[14.5px] leading-[1.8] break-keep text-[var(--ink-body)]">
          현재 에디터 모집은 중단된 상태입니다. 다시 열리면 이곳에서 안내하겠습니다.
        </p>
      </blockquote>
    </li>
  );
}

/**
 * 소개 페이지 팀 멤버 카드 목록.
 * 3장 초과 시 처음 3장만 보이고 더보기로 펼친다.
 * 에디터 모집 카드는 멤버 3명 미만일 때만 표시한다.
 */
export function TeamMembers({ members }: { members: TeamMember[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? members : members.slice(0, VISIBLE_COUNT);
  const showRecruit = members.length < VISIBLE_COUNT;

  return (
    <div>
      <ul className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((member, index) => (
          <MemberCard key={member.id} member={member} index={index} />
        ))}
        {showRecruit && <RecruitClosedCard index={members.length} />}
      </ul>

      {members.length > VISIBLE_COUNT && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] px-5 text-sm font-bold text-[var(--ink-body)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            {expanded ? "접기" : `멤버 ${members.length - VISIBLE_COUNT}명 더 보기`}
            <ChevronDown
              size={16}
              aria-hidden
              className={`transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      )}
    </div>
  );
}
