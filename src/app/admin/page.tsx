import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Cake,
  Calendar,
  Disc3,
  Globe,
  Info,
  ListMusic,
  Megaphone,
  Newspaper,
  PlayCircle,
  Plus,
  ShieldCheck,
  Trophy,
  Users,
  TriangleAlert,
} from "lucide-react";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import { getTodayInKST } from "@/lib/dateUtils";
import { getAlbumDelegate } from "@/services/albumService";
import { getClassicDelegate } from "@/services/classicService";
import AccessDenied from "@/components/AccessDenied";
import CacheClearCard from "@/components/admin/CacheClearCard";
import { AdminBadge, AdminPageHead } from "@/components/admin/AdminUI";
import {
  hasAnyPermission,
  hasPermission,
  type AdminPermission,
} from "@/lib/permissions";

export const metadata: Metadata = {
  title: "대시보드",
};

const DAY_MS = 1000 * 60 * 60 * 24;

// Prisma 클라이언트 생성 전에도 타입 검사가 깨지지 않도록 행 타입을 명시한다
// (albumService의 delegate 캐스팅과 같은 이유).
interface EventRow {
  id: number;
  name: string;
  start_date: Date;
  end_date: Date;
}

interface BirthdayRow {
  id: number;
  name: string;
  date: Date;
  color: string;
}

interface NewsRow {
  id: number;
  category: string;
  date: Date;
  title_jp: string;
  title_kr: string;
}

/** 조회 실패 시 대시보드 전체가 깨지지 않도록 null로 떨어뜨린다. */
async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (error) {
    console.error("대시보드 데이터 조회 실패:", error);
    return null;
  }
}

function formatDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate(),
  ).padStart(2, "0")}`;
}

function DashCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="flex h-full w-full flex-col rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-5">
      <h2 className="flex items-center gap-2 text-base font-bold tracking-[-0.02em] text-[var(--ink)]">
        <span className="h-[7px] w-[7px] flex-none rounded-full bg-miku-400" aria-hidden />
        {title}
      </h2>
      <p className="mb-4 ml-[15px] mt-1 line-clamp-2 min-h-[39px] text-[13px] leading-[1.5] text-[var(--muted)]">{description}</p>
      {children}
    </section>
  );
}

function DashEmpty({ children }: { children: ReactNode }) {
  return <p className="flex flex-1 items-center py-3 text-sm text-[var(--muted)]">{children}</p>;
}

/** 최근 뉴스 보드 전용 빈 상태: 점선 박스가 남은 높이를 채운다. */
function NewsBoardEmpty({ failed }: { failed: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-[11px] border-[1.5px] border-dashed border-[var(--line)] px-4 py-6 text-center">
      <span
        className="mb-2.5 grid h-[38px] w-[38px] place-items-center rounded-full bg-[var(--mint-chip)] text-[var(--accent)]"
        aria-hidden
      >
        <TriangleAlert className="h-[19px] w-[19px]" />
      </span>
      <p className="text-sm font-bold text-[var(--ink)]">
        {failed ? "뉴스 서비스 점검 중입니다" : "표시할 뉴스가 없습니다"}
      </p>
      <p className="mt-1 text-[12.5px] leading-[1.5] text-[var(--muted)]">
        {failed ? (
          <>
            점검 중이라 최근 뉴스 목록을 불러오지 못했습니다.
            <br />
            점검 완료 후 자동으로 표시됩니다.
          </>
        ) : (
          "등록된 뉴스가 생기면 여기에 표시됩니다."
        )}
      </p>
    </div>
  );
}

/**
 * 보드 열: 양쪽 열 높이가 같아지도록 마지막 보드가 늘어나 하단 경계를 맞춘다.
 * 모바일 1열에서는 자연스럽게 쌓인다.
 */
function BoardColumn({ boards }: { boards: ReactNode[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {boards.map((board, index) => (
        <div
          key={index}
          className={index === boards.length - 1 ? "flex flex-1" : "flex"}
        >
          {board}
        </div>
      ))}
    </div>
  );
}

// 행 높이를 일정하게: 제목 최대 2줄 + 메타 1줄 기준으로 최소 높이를 잡는다.
const rowClass =
  "flex min-h-[60px] items-center gap-3 border-b border-[var(--line)] py-[11px] last:border-b-0 last:pb-0.5 first:pt-0";
const rowTitleClass = "line-clamp-2 break-words text-sm font-bold leading-5 text-[var(--ink)]";

const NEWS_CATEGORY_LABEL: Record<string, string> = {
  miku: "하츠네 미쿠",
  vocaloid: "보컬로이드",
};

export default async function AdminDashboard() {
  const session = await getCachedSession();

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin");
  }

  // 권한이 하나라도 있어야 대시보드에 접근할 수 있다.
  if (!hasAnyPermission(session.user)) {
    return <AccessDenied />;
  }
  const can = (permission: AdminPermission) =>
    hasPermission(session.user, permission);

  const today = getTodayInKST();

  const [
    albums,
    playlistCounts,
    upcomingEventCount,
    newsCount,
    pickCount,
    classicCount,
    communityCount,
    siteCounts,
    userCounts,
    promoPopupCount,
    upcomingEvents,
    birthdays,
    recentNews,
  ] = await Promise.all([
    safe(async () => {
      const delegate = getAlbumDelegate();
      if (!delegate) return null;
      return delegate.findMany({ orderBy: { id: "desc" } });
    }),
    // 총합+부분합 카운트. groupBy는 Prisma 확장 클라이언트에서 제네릭
    // 추론이 깨져 타입 오류가 나므로(Vercel 빌드) count 조합으로 센다.
    safe(async () => {
      const [total, slider] = await Promise.all([
        prisma.vocaPlaylist.count(),
        prisma.vocaPlaylist.count({ where: { is_slider: true } }),
      ]);
      return { total, slider };
    }),
    safe<number>(() => prisma.vocaEvent.count({ where: { end_date: { gte: today } } })),
    safe<number>(() => prisma.vocaNews.count()),
    safe<number>(() => prisma.vocaPick.count()),
    safe<number>(async () => {
      const delegate = getClassicDelegate();
      if (!delegate) throw new Error("voca_classic delegate 없음");
      return delegate.count();
    }),
    safe<number>(() => prisma.vocaCommunity.count()),
    safe(async () => {
      const [total, shown] = await Promise.all([
        prisma.vocaSite.count(),
        prisma.vocaSite.count({ where: { show: true } }),
      ]);
      return { total, shown };
    }),
    safe(async () => {
      const [total, admin, pending] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: "ADMIN" } }),
        prisma.user.count({ where: { role: "USER" } }),
      ]);
      return { total, admin, pending };
    }),
    safe<number>(() => prisma.vocaPromoPopup.count()),
    safe<EventRow[]>(() =>
      prisma.vocaEvent.findMany({
        where: { end_date: { gte: today } },
        orderBy: { start_date: "asc" },
        take: 3,
      }),
    ),
    safe<BirthdayRow[]>(() => prisma.vocaBirthday.findMany()),
    safe<NewsRow[]>(() =>
      prisma.vocaNews.findMany({
        orderBy: { date: "desc" },
        take: 3,
        select: { id: true, category: true, date: true, title_jp: true, title_kr: true },
      }),
    ),
  ]);

  const playlistCount = playlistCounts?.total ?? null;
  const playlistSliderCount = playlistCounts?.slider ?? null;
  const siteCount = siteCounts?.total ?? null;
  const siteShownCount = siteCounts?.shown ?? null;
  const userCount = userCounts?.total ?? null;
  const adminCount = userCounts?.admin ?? null;
  const pendingUserCount = userCounts?.pending ?? null;

  // 가까운 생일: 올해 생일이 지났으면 내년 기준으로 D-day 계산
  const upcomingBirthdays = (birthdays ?? [])
    .map((birthday) => {
      const month = birthday.date.getUTCMonth();
      const day = birthday.date.getUTCDate();
      let next = new Date(Date.UTC(today.getUTCFullYear(), month, day));
      if (next.getTime() < today.getTime()) {
        next = new Date(Date.UTC(today.getUTCFullYear() + 1, month, day));
      }
      return {
        ...birthday,
        next,
        dDay: Math.round((next.getTime() - today.getTime()) / DAY_MS),
        anniversary: next.getUTCFullYear() - birthday.date.getUTCFullYear(),
      };
    })
    .sort((a, b) => a.dDay - b.dDay);

  const nearestBirthday = upcomingBirthdays[0];
  const showBirthdayNotice =
    can("birthdays") && nearestBirthday !== undefined && nearestBirthday.dDay <= 30;

  const todayLabel = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());

  const allStats: Array<{
    permission: AdminPermission;
    href: string | null;
    icon: typeof Disc3;
    label: string;
    value: number | null;
    unit: string;
    description: string;
  }> = [
    {
      permission: "albums",
      href: "/admin/albums",
      icon: Disc3,
      label: "앨범",
      value: albums ? albums.length : null,
      unit: "장",
      description: albums
        ? `추천 지정 ${albums.filter((album) => album.is_featured).length}장 (메인 앞 4장·쇼케이스 앞 5장)`
        : "조회 실패",
    },
    {
      permission: "playlists",
      href: "/admin/playlists",
      icon: ListMusic,
      label: "플레이리스트",
      value: playlistCount,
      unit: "개",
      description:
        playlistSliderCount !== null
          ? `추천 지정 ${playlistSliderCount}개 (공식·비공식 구분별 최대 3개)`
          : "조회 실패",
    },
    {
      permission: "events",
      href: "/admin/events",
      icon: Calendar,
      label: "다가오는 이벤트",
      value: upcomingEventCount,
      unit: "개",
      description: "메인·이벤트 페이지·캘린더에 표시 (메인 최대 5개)",
    },
    {
      permission: "news",
      href: "/admin/news",
      icon: Newspaper,
      label: "뉴스",
      value: newsCount,
      unit: "건",
      description: "뉴스 서비스 점검 중",
    },
    {
      permission: "picks",
      href: "/admin/picks",
      icon: PlayCircle,
      label: "추천곡",
      value: pickCount,
      unit: "곡",
      description: "후보 중 최대 10곡 표시",
    },
    {
      permission: "classics",
      href: "/admin/classics",
      icon: Trophy,
      label: "시즌 랭킹",
      value: classicCount,
      unit: "곡",
      description: "지정 기간 앞 8곡 메인 표시",
    },
    {
      permission: "communities",
      href: "/admin/communities",
      icon: Users,
      label: "커뮤니티",
      value: communityCount,
      unit: "곳",
      description: "메인 처음 6개·나머지 더보기",
    },
    {
      permission: "sites",
      href: "/admin/sites",
      icon: Globe,
      label: "사이트",
      value: siteCount,
      unit: "곳",
      description:
        siteShownCount !== null
          ? `푸터 바로 표시 ${siteShownCount}곳 (나머지는 전체 보기)`
          : "푸터 위젯",
    },
    {
      permission: "birthdays",
      href: "/admin/birthdays",
      icon: Cake,
      label: "생일",
      value: birthdays ? birthdays.length : null,
      unit: "명",
      description: nearestBirthday
        ? `가장 가까운 생일 ${nearestBirthday.name} D-${nearestBirthday.dDay}`
        : "푸터 생일 카드·생일 팝업에 표시",
    },
    {
      permission: "promoPopups",
      href: "/admin/promo-popups",
      icon: Megaphone,
      label: "홍보 팝업",
      value: promoPopupCount,
      unit: "개",
      description: "노출 기간·우선순위로 하나만 표시",
    },
    {
      permission: "users",
      href: "/admin/users",
      icon: ShieldCheck,
      label: "유저",
      value: userCount,
      unit: "명",
      description: adminCount !== null ? `관리자 ${adminCount}명` : "조회 실패",
    },
  ];
  const stats = allStats.filter((stat) => can(stat.permission));

  const quickLinks = (
    [
      { permission: "albums", href: "/admin/albums?new=1", label: "앨범 등록" },
      { permission: "events", href: "/admin/events?new=1", label: "이벤트 등록" },
      { permission: "picks", href: "/admin/picks?new=1", label: "추천곡 등록" },
      { permission: "classics", href: "/admin/classics?new=1", label: "시즌 등록" },
      {
        permission: "playlists",
        href: "/admin/playlists?new=1",
        label: "플레이리스트 등록",
      },
    ] as Array<{ permission: AdminPermission; href: string; label: string }>
  ).filter((link) => can(link.permission));

  // 대시보드 보드 구성: 새 보드는 아래 좌/우 배열에만 추가한다.
  // 캐시 관리 보드는 배열에 넣지 않고 렌더링 맨 마지막에 따로 붙여,
  // 보드가 늘어나도 항상 제일 하단에 위치하는 것을 구조로 보장한다.
  const leftBoards: ReactNode[] = [
    quickLinks.length > 0 ? (
          <DashCard title="빠른 등록" description="누르면 해당 관리 화면의 등록 창이 바로 열립니다.">
            <div className="grid flex-1 auto-rows-fr grid-cols-1 gap-2 min-[480px]:grid-cols-2">
              {quickLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex h-full min-h-[48px] items-center gap-[9px] rounded-[11px] border-[1.5px] border-[var(--line)] bg-[var(--card)] px-3.5 py-3 text-[13.5px] font-bold text-[var(--ink)] transition-colors hover:border-miku-400 hover:bg-[var(--hover-surface)]"
                >
                  <Plus className="h-[17px] w-[17px] flex-none text-[var(--accent)]" aria-hidden />
                  {link.label}
                </Link>
              ))}
            </div>
          </DashCard>
        ) : null,
    can("news") ? (
          <DashCard title="최근 뉴스" description="뉴스 서비스 점검 중이라 목록이 표시되지 않을 수 있습니다.">
            {recentNews && recentNews.length > 0 ? (
              recentNews.map((news) => (
                <div key={news.id} className={rowClass}>
                  <div className="min-w-0 flex-1">
                    <div className={rowTitleClass}>
                      {news.title_kr || news.title_jp}
                    </div>
                    <div className="mt-px text-[12.5px] text-[var(--muted)]">
                      {formatDate(news.date)}
                    </div>
                  </div>
                  <AdminBadge tone="mint">
                    {NEWS_CATEGORY_LABEL[news.category] ?? news.category}
                  </AdminBadge>
                </div>
              ))
            ) : (
              <NewsBoardEmpty failed={recentNews === null} />
            )}
          </DashCard>
        ) : null,
  ].filter((board) => board !== null);
  const rightBoards: ReactNode[] = [
    can("events") ? (
          <DashCard title="다가오는 이벤트" description="시작일 순">
            {upcomingEvents && upcomingEvents.length > 0 ? (
              upcomingEvents.map((event) => {
                const dDay = Math.round((event.start_date.getTime() - today.getTime()) / DAY_MS);
                return (
                  <div key={event.id} className={rowClass}>
                    <div className="min-w-0 flex-1">
                      <div className={rowTitleClass}>
                        {event.name}
                      </div>
                      <div className="mt-px text-[12.5px] text-[var(--muted)]">
                        {formatDate(event.start_date)}
                        {event.end_date.getTime() !== event.start_date.getTime() &&
                          ` – ${formatDate(event.end_date)}`}
                      </div>
                    </div>
                    <AdminBadge tone="pink">{dDay <= 0 ? "진행 중" : `D-${dDay}`}</AdminBadge>
                  </div>
                );
              })
            ) : (
              <DashEmpty>
                {upcomingEvents === null
                  ? "이벤트를 불러오지 못했습니다."
                  : "다가오는 이벤트가 없습니다."}
              </DashEmpty>
            )}
          </DashCard>
        ) : null,
    can("birthdays") ? (
          <DashCard title="가까운 생일" description="푸터 생일 카드와 생일 당일 팝업에 표시됩니다.">
            {upcomingBirthdays.length > 0 ? (
              upcomingBirthdays.slice(0, 3).map((birthday) => (
                <div key={birthday.id} className={rowClass}>
                  <span
                    className="h-2.5 w-2.5 flex-none rounded-full"
                    style={{ background: birthday.color }}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className={rowTitleClass}>
                      {birthday.name}
                    </div>
                    <div className="mt-px text-[12.5px] text-[var(--muted)]">
                      {formatDate(birthday.next)} · {birthday.anniversary}주년
                    </div>
                  </div>
                  <AdminBadge>{birthday.dDay === 0 ? "오늘" : `D-${birthday.dDay}`}</AdminBadge>
                </div>
              ))
            ) : (
              <DashEmpty>
                {birthdays === null
                  ? "생일 정보를 불러오지 못했습니다."
                  : "등록된 생일이 없습니다."}
              </DashEmpty>
            )}
          </DashCard>
        ) : null,
  ].filter((board) => board !== null);
  const hasBothColumns = leftBoards.length > 0 && rightBoards.length > 0;

  return (
    <div>
      <AdminPageHead
        title="대시보드"
        description={`${todayLabel} · 사이트 현황을 한눈에 확인하세요.`}
      />

      {can("users") && pendingUserCount !== null && pendingUserCount > 0 && (
        <div className="mb-3 flex gap-[11px] rounded-xl bg-[var(--mint-chip)] px-4 py-3.5 text-[13.5px] leading-[1.55] text-[var(--ink)]">
          <Users className="mt-px h-[18px] w-[18px] flex-none text-[var(--accent)]" aria-hidden />
          <div>
            권한이 없는 일반 계정이 <b>{pendingUserCount}명</b> 있습니다.{" "}
            <Link href="/admin/users" className="font-bold text-[var(--accent)] underline">
              유저 관리
            </Link>
            에서 에디터 역할과 기능 권한을 부여하세요.
          </div>
        </div>
      )}

      {showBirthdayNotice && (
        <div className="mb-3 flex gap-[11px] rounded-xl bg-[var(--mint-chip)] px-4 py-3.5 text-[13.5px] leading-[1.55] text-[var(--ink)]">
          <Info className="mt-px h-[18px] w-[18px] flex-none text-[var(--accent)]" aria-hidden />
          <div>
            {nearestBirthday.dDay === 0 ? (
              <>
                오늘은 <b>
                  {nearestBirthday.name} {nearestBirthday.anniversary}주년
                </b>
                입니다. 생일 팝업과 폭죽 효과가 오늘 자동으로 표시됩니다.
              </>
            ) : (
              <>
                <b>
                  {nearestBirthday.name} {nearestBirthday.anniversary}주년
                </b>
                이 {nearestBirthday.next.getUTCMonth() + 1}월 {nearestBirthday.next.getUTCDate()}일
                입니다. 생일 팝업과 폭죽 효과가 당일 자동으로 표시됩니다.
              </>
            )}
          </div>
        </div>
      )}

      <div className="mb-[26px] grid grid-cols-2 gap-[9px] sm:gap-3 min-[1021px]:grid-cols-4">
        {stats.map((stat) => {
          const inner = (
            <>
              <span className="flex items-center gap-[7px] text-[13px] font-bold text-[var(--muted)]">
                <stat.icon className="h-4 w-4 text-[var(--accent)]" aria-hidden />
                {stat.label}
              </span>
              <span className="mt-2 block text-[25px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ink)] sm:text-[30px]">
                {stat.value ?? "—"}
                <small className="ml-0.5 text-sm font-semibold text-[var(--muted)]">
                  {stat.unit}
                </small>
              </span>
              <span className="mt-auto block pt-[7px] text-[12.5px] leading-[1.45] text-[var(--muted)]">
                {stat.description}
              </span>
            </>
          );
          const className =
            "flex h-full flex-col rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-[15px] text-left transition-colors sm:p-[18px]";
          return stat.href ? (
            <Link
              key={stat.label}
              href={stat.href}
              className={`${className} hover:border-miku-400`}
            >
              {inner}
            </Link>
          ) : (
            <div key={stat.label} className={className}>
              {inner}
            </div>
          );
        })}
      </div>

      {(leftBoards.length > 0 || rightBoards.length > 0) && (
        <div
          className={`grid gap-3 ${
            hasBothColumns ? "min-[1021px]:grid-cols-[1.55fr_1fr]" : ""
          }`}
        >
          {leftBoards.length > 0 && <BoardColumn boards={leftBoards} />}
          {rightBoards.length > 0 && <BoardColumn boards={rightBoards} />}
        </div>
      )}

      {/* 캐시 관리 보드는 항상 대시보드 제일 하단: 이 아래에 보드를 추가하지 말 것.
          새 보드는 위 leftBoards/rightBoards 배열에 추가한다. */}
      {session.user.role === "ADMIN" && <CacheClearCard />}
    </div>
  );
}
