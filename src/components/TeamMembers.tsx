"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink, UserPlus } from "lucide-react";
import type { TeamMember } from "@/services/teamMemberService";

const VISIBLE_COUNT = 3;
const MEMBER_COLORS = ["#39c5bb", "#f2c94c", "#ff7aa8"] as const;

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
        className="h-[72px] w-[72px] flex-none rounded-full object-cover ring-[3px] ring-offset-2 ring-offset-[var(--card)]"
        style={{ ["--tw-ring-color" as string]: color }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex h-[72px] w-[72px] flex-none items-center justify-center rounded-full text-[28px] font-black text-white ring-[3px] ring-offset-2 ring-offset-[var(--card)]"
      style={{ backgroundColor: color, ["--tw-ring-color" as string]: color }}
    >
      {member.name.charAt(0).toUpperCase()}
    </span>
  );
}

/** 소개글이 없을 때 빈 공간 대신 채우는 피아노롤 노트 패턴. */
function EmptyBioPattern({ color }: { color: string }) {
  const notes = [
    { left: "4%", top: "18%", width: "22%" },
    { left: "34%", top: "18%", width: "14%" },
    { left: "16%", top: "46%", width: "28%" },
    { left: "56%", top: "46%", width: "18%" },
    { left: "8%", top: "74%", width: "16%" },
    { left: "42%", top: "74%", width: "24%" },
  ];
  return (
    <div
      aria-hidden
      className="relative mt-4 min-h-[76px] flex-1 overflow-hidden rounded-xl bg-[var(--panel-soft)]"
      style={{
        backgroundImage:
          "repeating-linear-gradient(90deg, var(--line-soft) 0 1px, transparent 1px 28px), repeating-linear-gradient(0deg, var(--line-soft) 0 1px, transparent 1px 19px)",
      }}
    >
      {notes.map((note, i) => (
        <span
          key={i}
          className="absolute h-[9px] rounded-full opacity-70"
          style={{ ...note, backgroundColor: i % 3 === 2 ? "#ff7aa8" : color }}
        />
      ))}
    </div>
  );
}

function MemberCard({ member, index }: { member: TeamMember; index: number }) {
  const color = MEMBER_COLORS[index % MEMBER_COLORS.length];
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)] p-6 transition-[transform,border-color] duration-[180ms] hover:-translate-y-[3px] hover:border-[var(--border-hover)]">
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: color }} />
      <span
        aria-hidden
        className="pointer-events-none absolute top-4 right-5 text-[34px] leading-none font-black tabular-nums text-[var(--line-soft)] select-none"
      >
        {String(index + 1).padStart(2, "0")}
      </span>

      <div className="flex items-center gap-4 pr-12">
        <MemberAvatar member={member} color={color} />
        <div className="min-w-0">
          <h3 className="text-[21px] leading-tight font-black tracking-[-0.01em] break-keep text-[var(--ink-strong)]">
            {member.name}
          </h3>
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--accent)]">
            <i aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
            {member.roleLabel}
          </p>
        </div>
      </div>

      {member.bio ? (
        <p className="mt-5 flex-1 text-[14.5px] leading-[1.8] break-keep whitespace-pre-line text-[var(--ink-body)]">
          {member.bio}
        </p>
      ) : (
        <EmptyBioPattern color={color} />
      )}

      {(member.favoriteVocaloid || member.snsUrl) && (
        <div className="mt-5 flex items-stretch justify-between gap-2 border-t border-[var(--line-soft)] pt-4">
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
              className="flex min-h-[46px] w-[46px] flex-none self-stretch items-center justify-center rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] text-[var(--ink-body)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <ExternalLink size={16} aria-hidden />
            </a>
          )}
        </div>
      )}
    </li>
  );
}

/** 에디터 모집 중단 카드. 멤버가 3명 미만일 때만 표시된다. */
function RecruitClosedCard() {
  return (
    <li className="relative flex flex-col overflow-hidden rounded-2xl border-[1.5px] border-dashed border-[var(--line-soft)] bg-[var(--card)] p-6">
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-[var(--line-soft)]" />
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="flex h-[72px] w-[72px] flex-none items-center justify-center rounded-full bg-[var(--panel-soft)] text-[var(--muted-faint)]"
        >
          <UserPlus className="h-8 w-8" />
        </span>
        <div className="min-w-0">
          <h3 className="text-[21px] leading-tight font-black tracking-[-0.01em] break-keep text-[var(--ink-strong)]">
            에디터 모집 중단
          </h3>
          <p className="mt-1.5 text-[13px] font-bold text-[var(--muted-faint)]">39AREA</p>
        </div>
      </div>
      <p className="mt-5 flex-1 text-[14.5px] leading-[1.8] break-keep text-[var(--ink-body)]">
        현재 에디터 모집은 중단된 상태입니다. 다시 열리면 이곳에서 안내하겠습니다.
      </p>
    </li>
  );
}

/**
 * 소개 페이지 팀 멤버 에디토리얼 프로필 카드 목록.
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
        {showRecruit && <RecruitClosedCard />}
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
