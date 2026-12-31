"use client";

import { useState } from "react";
import { ChevronDown, Mail, UserPlus } from "lucide-react";
import type { TeamMember } from "@/services/teamMemberService";
import { SnsIcon, snsLabel } from "@/components/SnsIcon";
import { vocaloidColor } from "@/lib/vocaloidColor";

const VISIBLE_COUNT = 3;
const MEMBER_COLORS = ["#39c5bb", "#f2c94c", "#ff7aa8"] as const;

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
        className="h-[76px] w-[76px] flex-none rounded-2xl object-cover md:h-[84px] md:w-[84px]"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex h-[76px] w-[76px] flex-none items-center justify-center rounded-2xl text-[30px] font-black text-white md:h-[84px] md:w-[84px]"
      style={{ backgroundColor: color }}
    >
      {member.name.charAt(0).toUpperCase()}
    </span>
  );
}

function CardHead({ index, muted = false }: { index: number; muted?: boolean }) {
  return (
    <div className="mb-[1.375rem] flex items-center justify-between gap-4">
      <span aria-hidden className={`text-[13px] font-black tracking-[0.04em] tabular-nums ${muted ? "text-[var(--muted-strong)]" : "text-[var(--accent)]"}`}>
        {String(index + 1).padStart(2, "0")}
      </span>
      <span aria-hidden className="text-[11.5px] font-black tracking-[0.14em] text-[var(--muted-faint)]">39AREA</span>
    </div>
  );
}

function MemberCard({ member, index }: { member: TeamMember; index: number }) {
  const color = MEMBER_COLORS[index % MEMBER_COLORS.length];
  return (
    <li className="relative flex min-h-[30rem] flex-col rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)] px-[1.375rem] pt-[1.625rem] pb-[1.375rem] transition-[transform,border-color] duration-[180ms] hover:-translate-y-[3px] hover:border-[var(--border-hover)] md:min-h-[33rem] md:px-[1.625rem] md:pt-[1.875rem] md:pb-6">
      <CardHead index={index} />
      <div className="mb-5"><MemberAvatar member={member} color={color} /></div>
      <h3 className="text-[21px] font-black tracking-[-0.01em] break-keep text-[var(--ink-strong)]">{member.name}</h3>
      <p className="mt-2.5 inline-flex items-center gap-[0.4375rem] self-start text-[11px] font-black tracking-[0.08em] text-[var(--muted-strong)] uppercase">
        <i aria-hidden className="h-[7px] w-[7px] flex-none rounded-full" style={{ backgroundColor: color }} />
        {member.roleLabel}
      </p>

      <blockquote className="mt-5 flex flex-1 flex-col">
        <span aria-hidden className="block h-[1.375rem] text-[2rem] leading-none font-black text-[var(--quote-mark)]">&ldquo;</span>
        <p className="mt-1.5 flex-1 text-[14.5px] leading-[1.8] break-keep whitespace-pre-line text-[var(--ink-body)]">
          {member.bio?.trim() ? member.bio : "소개글 준비 중"}
        </p>
      </blockquote>

      {(member.favoriteVocaloid || member.snsUrl) && (
        <div className="mt-[1.375rem] flex items-end justify-between gap-3 border-t border-[var(--line)] pt-[1.375rem]">
          {member.favoriteVocaloid ? (
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-black tracking-[0.08em] text-[var(--muted-strong)] uppercase">
                좋아하는 보컬로이드
              </p>
              <p className="mt-1.5 flex items-start gap-2.5 text-[14.5px] leading-snug font-bold break-keep text-[var(--ink-body)]">
                <i aria-hidden className="mt-[5px] h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: vocaloidColor(member.favoriteVocaloid) }} />
                <span className="min-w-0">{member.favoriteVocaloid}</span>
              </p>
            </div>
          ) : (<span />)}
          {member.snsUrl && (
            <a href={member.snsUrl} target="_blank" rel="noopener noreferrer" aria-label={`${member.name} ${snsLabel(member.snsUrl)} 링크`} title={snsLabel(member.snsUrl)} className="flex h-11 w-11 flex-none items-center justify-center rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] text-[var(--ink-body)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]">
              <SnsIcon url={member.snsUrl} size={17} />
            </a>
          )}
        </div>
      )}
    </li>
  );
}

/** 팀원 모집 문의 카드. 멤버가 3명 미만일 때만 표시된다. */
function RecruitCard({ index }: { index: number }) {
  return (
    <li className="relative flex min-h-[30rem] flex-col rounded-2xl border-[1.5px] border-dashed border-[var(--line-soft)] bg-[var(--card)] px-[1.375rem] pt-[1.625rem] pb-[1.375rem] transition-[transform,border-color] duration-[180ms] hover:-translate-y-[3px] hover:border-[var(--border-hover)] md:min-h-[33rem] md:px-[1.625rem] md:pt-[1.875rem] md:pb-6">
      <CardHead index={index} muted />
      <span aria-hidden className="mb-5 flex h-[76px] w-[76px] items-center justify-center rounded-2xl border-[1.5px] border-dashed border-[var(--line-soft)] text-[var(--muted-faint)] md:h-[84px] md:w-[84px]">
        <UserPlus className="h-8 w-8" />
      </span>
      <h3 className="text-[21px] font-black tracking-[-0.01em] break-keep text-[var(--ink-strong)]">팀원 모집</h3>
      <p className="mt-2.5 inline-flex items-center gap-[0.4375rem] self-start text-[11px] font-black tracking-[0.08em] text-[var(--muted-strong)] uppercase">
        <i aria-hidden className="h-[7px] w-[7px] flex-none rounded-full bg-miku-pink" />
        Join Us
      </p>
      <div className="mt-5 flex-1">
        <p className="text-[14.5px] leading-[1.8] break-keep text-[var(--ink-body)]">
          Vocaloid.me를 함께 만들어 갈 팀원을 찾고 있습니다. 관심 있으시면 편하게 문의해 주세요.
        </p>
        <dl className="mt-6 space-y-4">
          <div className="border-t border-[var(--line)] pt-4">
            <dt className="flex items-center gap-2 text-[14.5px] font-black text-[var(--ink-strong)]">
              <i aria-hidden className="h-[7px] w-[7px] flex-none rounded-full bg-miku-400" />
              개발자
              <span className="text-[11px] font-black tracking-[0.08em] text-[var(--muted-strong)] uppercase">Developer</span>
            </dt>
            <dd className="mt-1.5 pl-[15px] text-[14px] leading-[1.7] break-keep text-[var(--ink-body)]">
              사이트 유지보수 및 기능 개발
            </dd>
          </div>
          <div className="border-t border-[var(--line)] pt-4">
            <dt className="flex items-center gap-2 text-[14.5px] font-black text-[var(--ink-strong)]">
              <i aria-hidden className="h-[7px] w-[7px] flex-none rounded-full bg-miku-pink" />
              에디터
              <span className="text-[11px] font-black tracking-[0.08em] text-[var(--muted-strong)] uppercase">Editor</span>
            </dt>
            <dd className="mt-1.5 pl-[15px] text-[14px] leading-[1.7] break-keep text-[var(--ink-body)]">
              운영 및 데이터 추가
            </dd>
          </div>
        </dl>
      </div>
      <div className="mt-[1.375rem] border-t border-[var(--line)] pt-[1.375rem]">
        <a
          href="mailto:contact@vocaloid.me"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] px-5 text-sm font-bold text-[var(--ink-body)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <Mail size={16} aria-hidden />
          문의하기
        </a>
      </div>
    </li>
  );
}

/**
 * 소개 페이지 팀 멤버 에디토리얼 프로필 카드 목록.
 * 3장 초과 시 처음 3장만 보이고 더보기로 펼친다.
 * 팀원 모집 문의 카드는 멤버 3명 미만일 때만 표시한다.
 */
export function TeamMembers({ members }: { members: TeamMember[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? members : members.slice(0, VISIBLE_COUNT);
  const showRecruitCard = members.length < VISIBLE_COUNT;

  return (
    <div>
      <ul className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((member, index) => (
          <MemberCard key={member.id} member={member} index={index} />
        ))}
        {showRecruitCard && <RecruitCard index={visible.length} />}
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
