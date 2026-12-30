"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink, UserPlus } from "lucide-react";
import type { TeamMember } from "@/services/teamMemberService";

const VISIBLE_COUNT = 3;

/** 좋아하는 보컬로이드 칩의 캐릭터 컬러 점. 모르는 이름은 미쿠 민트. */
const VOCALOID_COLORS: Record<string, string> = {
  "하츠네 미쿠": "#39c5bb",
  미쿠: "#39c5bb",
  "카가미네 린": "#f2c94c",
  린: "#f2c94c",
  "카가미네 렌": "#f5a623",
  렌: "#f5a623",
  "메구리네 루카": "#ff7aa8",
  루카: "#ff7aa8",
  카이토: "#3366cc",
  메이코: "#d93636",
  구미: "#7ac74f",
  GUMI: "#7ac74f",
  시유: "#f39c12",
  SeeU: "#f39c12",
  유키미쿠: "#a8d8ea",
  아다치레이: "#e63946",
  "아다치 레이": "#e63946",
};

function vocaloidColor(name: string) {
  return VOCALOID_COLORS[name.trim()] ?? "#39c5bb";
}

function MemberAvatar({ member }: { member: TeamMember }) {
  const [failed, setFailed] = useState(false);
  if (member.image && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={member.image}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-14 w-14 flex-none rounded-full border-[1.5px] border-[var(--line)] object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex h-14 w-14 flex-none items-center justify-center rounded-full bg-[#39c5bb] text-[22px] font-black text-white"
    >
      {member.name.charAt(0).toUpperCase()}
    </span>
  );
}

/** 티켓 스텁: 왼쪽 민트 영역에 번호와 세로 39AREA. */
function TicketStub({ index, muted = false }: { index: number; muted?: boolean }) {
  return (
    <div
      aria-hidden
      className={`relative flex w-14 flex-none flex-col items-center justify-between py-5 md:w-16 ${
        muted ? "bg-[var(--mint-chip)] text-[var(--muted-strong)]" : "bg-[#39c5bb] text-[#04211e]"
      }`}
    >
      <span className="text-[15px] font-black tracking-[0.04em] tabular-nums">
        {String(index + 1).padStart(2, "0")}
      </span>
      <span className="text-[11px] font-black tracking-[0.32em] [writing-mode:vertical-rl]">
        39AREA
      </span>
      {/* 절취선 노치 */}
      <span className="absolute -top-[9px] -right-[9px] h-[18px] w-[18px] rounded-full bg-[var(--bg)]" />
      <span className="absolute -right-[9px] -bottom-[9px] h-[18px] w-[18px] rounded-full bg-[var(--bg)]" />
    </div>
  );
}

function MemberCard({ member, index }: { member: TeamMember; index: number }) {
  return (
    <li className="relative flex overflow-hidden rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)] transition-[transform,border-color] duration-[180ms] hover:-translate-y-[3px] hover:border-[var(--border-hover)]">
      <TicketStub index={index} />
      <div className="flex min-w-0 flex-1 flex-col border-l border-dashed border-[var(--line)] px-5 py-5 md:px-6">
        <div className="flex items-center gap-3.5">
          <MemberAvatar member={member} />
          <div className="min-w-0">
            <h3 className="text-[20px] font-black tracking-[-0.01em] break-keep text-[var(--ink-strong)]">
              {member.name}
            </h3>
            <p className="mt-0.5 text-[13px] font-bold text-[var(--muted-strong)]">
              {member.roleLabel}
            </p>
          </div>
        </div>

        {member.bio && (
          <p className="mt-4 flex-1 text-[14.5px] leading-[1.8] break-keep whitespace-pre-line text-[var(--ink-body)]">
            {member.bio}
          </p>
        )}

        {member.areas.length > 0 && (
          <div className="mt-4">
            <p className="text-[11px] font-black tracking-[0.14em] text-[var(--muted-faint)]">
              담당 분야
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {member.areas.map((area) => (
                <li
                  key={area}
                  className="rounded-full bg-[var(--mint-chip)] px-2.5 py-1 text-[12px] font-bold text-[var(--ink-body)]"
                >
                  {area}
                </li>
              ))}
            </ul>
          </div>
        )}

        {(member.favoriteVocaloid || member.snsUrl) && (
          <div className="mt-5 flex items-start justify-between gap-2 border-t border-dashed border-[var(--line)] pt-4">
            {member.favoriteVocaloid ? (
              <span className="inline-flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 rounded-[23px] border-[1.5px] border-[var(--line)] bg-[var(--card)] px-4 py-2 text-[14.5px] leading-snug font-bold break-keep text-[var(--ink-body)]">
                <i
                  aria-hidden
                  className="h-2.5 w-2.5 flex-none rounded-full"
                  style={{ backgroundColor: vocaloidColor(member.favoriteVocaloid) }}
                />
                <span className="min-w-0">{member.favoriteVocaloid}</span>
              </span>
            ) : (
              <span />
            )}
            {member.snsUrl && (
              <a
                href={member.snsUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${member.name} SNS 링크`}
                className="flex h-[46px] w-[46px] flex-none items-center justify-center rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] text-[var(--ink-body)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                <ExternalLink size={16} aria-hidden />
              </a>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** 에디터 모집 중단 카드. 멤버가 3명 미만일 때만 표시된다. */
function RecruitClosedCard({ index }: { index: number }) {
  return (
    <li className="relative flex overflow-hidden rounded-2xl border-[1.5px] border-dashed border-[var(--line-soft)] bg-[var(--card)]">
      <TicketStub index={index} muted />
      <div className="flex min-w-0 flex-1 flex-col border-l border-dashed border-[var(--line)] px-5 py-5 md:px-6">
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden
            className="flex h-14 w-14 flex-none items-center justify-center rounded-full border-[1.5px] border-dashed border-[var(--line-soft)] text-[var(--muted-faint)]"
          >
            <UserPlus className="h-6 w-6" />
          </span>
          <h3 className="text-[20px] font-black tracking-[-0.01em] break-keep text-[var(--ink-strong)]">
            에디터 모집 중단
          </h3>
        </div>
        <p className="mt-4 flex-1 text-[14.5px] leading-[1.8] break-keep text-[var(--ink-body)]">
          현재 에디터 모집은 중단된 상태입니다. 다시 열리면 이곳에서 안내하겠습니다.
        </p>
      </div>
    </li>
  );
}

/**
 * 소개 페이지 팀 멤버 티켓 스텁 카드 목록.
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
