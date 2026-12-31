import { ArrowDownRight, Coffee, ExternalLink, Link as LinkIcon, Mail } from 'lucide-react';
import { FaFacebook, FaGithub, FaInstagram, FaXTwitter } from 'react-icons/fa6';
import Link from 'next/link';
import { Metadata } from 'next';
import { specialThanksList } from '@/data/specialThanksList';
import { createPageMetadata } from '@/lib/seo';
import { getTeamMembers } from '@/services/teamMemberService';
import { TeamMembers } from '@/components/TeamMembers';

export const metadata: Metadata = createPageMetadata({
  path: '/about',
  title: '소개',
  description:
    'Vocaloid.me는 하츠네 미쿠와 보컬로이드 팬들을 위한 비공식 팬 사이트입니다. 프로젝트와 팀 39AREA를 소개합니다.',
  keywords: ['Vocaloid.me 소개', '39AREA', '보컬로이드 팬 사이트', '하츠네 미쿠 팬 사이트'],
});

const MEMBER_COLORS = ['#39c5bb', '#f2c94c', '#ff7aa8'] as const;

const projectDoes = [
  {
    title: '음악을 모으다',
    label: 'MUSIC',
    color: '#39c5bb',
    noteClass: 'left-[8%] w-[42%]',
    body: '오늘의 추천곡과 신곡·시즌 랭킹, 유튜브 플레이리스트로 지금 들을 곡을 찾습니다.',
  },
  {
    title: '일정을 전하다',
    label: 'EVENT',
    color: '#f2c94c',
    noteClass: 'left-[30%] w-[34%]',
    body: '다가오는 보컬로이드 이벤트와 캐릭터 생일을 놓치지 않게 정리합니다.',
  },
  {
    title: '팬을 잇다',
    label: 'COMMUNITY',
    color: '#ff7aa8',
    noteClass: 'left-[52%] w-[38%]',
    body: '커뮤니티 링크와 갤러리로 같은 취향의 팬들이 모일 자리를 만듭니다.',
  },
] as const;

const pageIndex = [
  { no: '01', label: '프로젝트 소개', href: '#about-project' },
  { no: '02', label: '팀 소개', href: '#about-team' },
  { no: '03', label: '기여 및 피드백', href: '#about-join' },
  { no: '04', label: 'Special Thanks', href: '#about-thanks' },
] as const;

function getSocialIcon(type: string) {
  const iconProps = { size: 15, 'aria-hidden': true } as const;
  switch (type) {
    case 'instagram':
      return <FaInstagram {...iconProps} />;
    case 'x':
      return <FaXTwitter {...iconProps} />;
    case 'facebook':
      return <FaFacebook {...iconProps} />;
    case 'github':
      return <FaGithub {...iconProps} />;
    case 'link':
      return <LinkIcon {...iconProps} />;
    default:
      return <ExternalLink {...iconProps} />;
  }
}

/**
 * 섹션 왼쪽 레일. 본문과 분리된 트랙 번호·아웃라인 워드로
 * 음악 포털의 목록 리듬을 소개 페이지 전체에 반복한다.
 */
function SectionRail({
  no,
  word,
  title,
  description,
}: {
  no: string;
  word: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="relative min-w-0 overflow-hidden lg:sticky lg:top-24">
      <span
        aria-hidden
        className="outline-word block text-[clamp(3.25rem,11vw,5.5rem)] font-black uppercase lg:text-[4.75rem]"
      >
        {word}
      </span>
      <div className="relative -mt-3 flex items-start gap-3 sm:-mt-4">
        <span className="mt-1 shrink-0 text-[13px] font-black tabular-nums text-[var(--accent)]">
          {no}
          <span aria-hidden className="ml-1 text-miku-400">♪</span>
        </span>
        <div className="min-w-0">
          <h2 className="text-2xl font-black tracking-[-0.035em] break-keep text-[var(--ink-strong)] sm:text-3xl">
            {title}
          </h2>
          {description && (
            <p className="mt-2 text-sm leading-relaxed break-keep text-[var(--muted-strong)]">
              {description}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** 다른 채팅에서 만든 39AREA 스티커 로고. 팀 소개 섹션의 디자인 요소로 쓴다. */
function TeamLogo() {
  return (
    <svg
      viewBox="0 0 720 300"
      role="img"
      aria-label="39AREA!"
      className="h-auto w-52 max-w-full drop-shadow-[0_10px_24px_rgba(16,20,24,0.14)] sm:w-64 lg:w-72"
    >
      <g transform="rotate(-2 360 150)">
        <rect x="72" y="72" width="576" height="156" rx="62" fill="#FF7EB6" />
        <rect x="56" y="56" width="576" height="156" rx="62" fill="#FFFFFF" stroke="#101418" strokeWidth="11" />
        <text
          x="344"
          y="170"
          textAnchor="middle"
          fontFamily="'Noto Sans','Arial Black',Arial,sans-serif"
          fontSize="96"
          fontWeight="900"
          letterSpacing="-5"
        >
          <tspan fill="#39C5BB">39</tspan>
          <tspan fill="#101418">AREA</tspan>
          <tspan fill="#FF7EB6">!</tspan>
        </text>
        <path d="M640 18 L650 46 L678 56 L650 66 L640 94 L630 66 L602 56 L630 46 Z" fill="#39C5BB" />
        <path d="M52 196 L62 224 L90 234 L62 244 L52 272 L42 244 L14 234 L42 224 Z" fill="#FF7EB6" />
      </g>
    </svg>
  );
}

export default async function AboutPage() {
  const teamMembers = await getTeamMembers().catch(() => []);

  return (
    <div className="overflow-x-clip">
      {/* 마스트헤드: 워드마크 타이포와 피아노롤 노트 블록을 한 화면에 배치 */}
      <header className="relative isolate overflow-hidden border-y-2 border-[var(--ink-strong)]">
        <div
          aria-hidden
          className="piano-roll absolute inset-y-0 right-0 -z-10 w-full opacity-70 sm:w-[58%]"
        />
        <span
          aria-hidden
          className="outline-word absolute -right-3 -bottom-10 -z-10 text-[10rem] leading-none font-black select-none sm:text-[15rem]"
        >
          39
        </span>

        <div className="grid gap-10 py-10 sm:py-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)] lg:items-end lg:gap-14 lg:py-16">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.18em] text-[var(--accent)] uppercase">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-miku-400" />
              About Vocaloid.me
            </p>
            <h1 className="mt-5 text-[clamp(3rem,9vw,6.75rem)] leading-[0.94] font-black tracking-[-0.055em] break-keep text-[var(--ink-strong)]">
              보컬로이드
              <br />
              음악을
              <span className="text-miku-400"> 함께</span>
              <br />
              듣는 곳
            </h1>
            <p className="mt-6 max-w-xl text-[15px] leading-[1.85] break-keep text-[var(--muted-strong)] sm:text-base">
              이곳은 하츠네 미쿠와 보컬로이드 문화를 사랑하는 모든 팬들을 위한 공간입니다.
              추천곡부터 랭킹, 플레이리스트, 앨범, 이벤트까지 한곳에서 만나보세요.
            </p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <Link
                href="/music"
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-miku-400 px-6 text-[14.5px] font-extrabold text-miku-ink transition-colors hover:bg-miku-hover"
              >
                음악 듣기
                <ArrowDownRight size={17} aria-hidden />
              </Link>
              <a
                href="#about-team"
                className="inline-flex min-h-12 items-center rounded-full border-[1.5px] border-[var(--ink-strong)] bg-[var(--card)] px-6 text-[14.5px] font-extrabold text-[var(--ink-strong)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                팀 소개
              </a>
            </div>
          </div>

          {/* 실제 기능 세 가지를 피아노롤 트랙처럼 읽는 인덱스 */}
          <div className="relative min-w-0 rounded-[1.75rem] border-[1.5px] border-[var(--line)] bg-[var(--card)]/90 p-5 shadow-[8px_8px_0_var(--shadow-accent)] backdrop-blur-sm sm:p-6">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] pb-4">
              <p className="text-[11px] font-black tracking-[0.16em] text-[var(--muted-strong)] uppercase">
                Vocaloid.me Tracklist
              </p>
              <span aria-hidden className="text-lg leading-none font-black text-miku-400">♪</span>
            </div>
            <ul className="divide-y divide-[var(--line)]">
              {projectDoes.map((item, index) => (
                <li key={item.title} className="py-4 first:pt-5 last:pb-1">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="min-w-0 text-[15px] font-extrabold break-keep text-[var(--ink-strong)]">
                      <span className="mr-2 text-[12px] font-black tabular-nums text-[var(--accent)]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {item.title}
                    </p>
                    <span className="shrink-0 text-[10px] font-black tracking-[0.14em] text-[var(--muted-faint)]">
                      {item.label}
                    </span>
                  </div>
                  <span aria-hidden className="relative mt-3 block h-2.5 overflow-hidden rounded-full bg-[var(--chip-bg)]">
                    <span
                      className={`absolute top-0 h-full rounded-full ${item.noteClass}`}
                      style={{ backgroundColor: item.color }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <nav aria-label="소개 페이지 목차" className="border-t border-[var(--line)]">
          <ol className="grid grid-cols-2 lg:grid-cols-4">
            {pageIndex.map((item) => (
              <li key={item.href} className="border-[var(--line)] odd:border-r lg:border-r lg:last:border-r-0">
                <a
                  href={item.href}
                  className="group flex min-h-14 items-center gap-2.5 px-3 py-3 text-[13px] font-extrabold break-keep text-[var(--ink-body)] transition-colors hover:bg-[var(--mint-band)] hover:text-[var(--accent)] sm:px-4 sm:text-sm"
                >
                  <span className="text-[11px] font-black tabular-nums text-[var(--accent)]">{item.no}</span>
                  <span className="min-w-0">{item.label}</span>
                  <ArrowDownRight
                    size={15}
                    aria-hidden
                    className="ml-auto shrink-0 opacity-45 transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5"
                  />
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </header>

      {/* 프로젝트: 왼쪽 레일 + 오른쪽 에디토리얼 본문/트랙 행 */}
      <section
        id="about-project"
        className="grid scroll-mt-24 gap-8 border-b border-[var(--line)] py-14 sm:py-16 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14 lg:py-20"
        aria-labelledby="about-project-title"
      >
        <div id="about-project-title">
          <SectionRail
            no="01"
            word="Project"
            title="프로젝트 소개"
            description="추천곡부터 이벤트까지, 한곳에서"
          />
        </div>

        <div className="min-w-0">
          <p className="max-w-[52rem] text-[clamp(1.45rem,3.4vw,2.25rem)] leading-[1.42] font-black tracking-[-0.035em] break-keep text-balance text-[var(--ink-strong)]">
            <strong className="text-[var(--accent)]">Vocaloid.me</strong>는 하츠네 미쿠와
            보컬로이드 음악을 사랑하는 팬들을 위한 비영리 팬 프로젝트입니다.
          </p>
          <div className="mt-7 grid gap-5 text-[15px] leading-[1.9] break-keep text-pretty text-[var(--ink-body)] min-[900px]:grid-cols-2 min-[900px]:gap-x-10">
            <p>
              보컬로이드 정보는 유튜브와 니코니코, 각 커뮤니티에 흩어져 있어 처음 접하는
              팬에게는 어디서부터 봐야 할지 막막할 수 있습니다. 이곳은 그 정보들을 한국 팬이
              한곳에서 확인할 수 있게 모으는 것을 목표로 합니다.
            </p>
            <p>
              오늘의 추천곡과 신곡·시즌 랭킹으로 들을 곡을 찾고, 큐레이션한 유튜브
              플레이리스트와 다가오는 이벤트·보컬로이드 생일 일정을 확인할 수 있습니다.
              커뮤니티 링크와 갤러리까지, 좋아하는 마음을 이어갈 자리를 조금씩 넓혀가고
              있습니다.
            </p>
          </div>

          <ul className="mt-10 border-t-2 border-[var(--ink-strong)]">
            {projectDoes.map((item, index) => (
              <li
                key={item.title}
                className="group grid gap-3 border-b border-[var(--line)] py-6 transition-colors hover:bg-[var(--hover-surface)] sm:grid-cols-[3.5rem_minmax(0,0.8fr)_minmax(0,1.2fr)] sm:items-center sm:gap-6 sm:px-3"
              >
                <span className="text-sm font-black tabular-nums text-[var(--accent)]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2.5 text-lg font-black tracking-[-0.025em] break-keep text-[var(--ink-strong)]">
                    <i
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.title}
                  </h3>
                  <p className="mt-1 pl-5 text-[10px] font-black tracking-[0.16em] text-[var(--muted-faint)]">
                    {item.label}
                  </p>
                </div>
                <p className="text-sm leading-[1.8] break-keep text-[var(--muted-strong)]">
                  {item.body}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 팀: 민트 밴드 위에 기존 DB 멤버 카드/더보기/팀원 모집 문의 카드 유지 */}
      <section
        id="about-team"
        className="relative isolate scroll-mt-24 overflow-hidden rounded-[2rem] bg-[var(--mint-band)] px-5 py-12 sm:px-8 sm:py-14 lg:px-10 lg:py-16"
        aria-labelledby="about-team-title"
      >
        <div aria-hidden className="piano-roll absolute inset-0 -z-10 opacity-60" />
        <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-end lg:gap-14">
          <div id="about-team-title">
            <SectionRail
              no="02"
              word="Team"
              title="팀 소개"
              description={`39AREA · ${String(teamMembers.length).padStart(2, '0')} MEMBER`}
            />
          </div>
          <div className="flex lg:justify-end">
            <TeamLogo />
          </div>
        </div>
        <TeamMembers members={teamMembers} />
      </section>

      {/* 기여: 다크 밴드와 핑크 노트 블록으로 CTA를 분리 */}
      <section
        id="about-join"
        className="grid scroll-mt-24 gap-8 py-14 sm:py-16 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14 lg:py-20"
        aria-labelledby="about-join-title"
      >
        <div id="about-join-title">
          <SectionRail no="03" word="Join" title="기여 및 피드백" />
        </div>

        <div className="relative isolate overflow-hidden rounded-[2rem] bg-[var(--dark-band)] px-6 py-9 text-white sm:px-9 sm:py-11">
          <div aria-hidden className="piano-roll absolute inset-0 -z-10 opacity-50" />
          <span
            aria-hidden
            className="absolute -top-8 -right-2 -z-10 text-[9rem] leading-none font-black text-white/5 select-none"
          >
            39
          </span>
          <span aria-hidden className="mb-7 flex gap-2">
            <i className="h-3 w-16 rounded-full bg-miku-400" />
            <i className="h-3 w-9 rounded-full bg-miku-pink" />
            <i className="h-3 w-5 rounded-full bg-[#f2c94c]" />
          </span>
          <p className="max-w-3xl text-[clamp(1.35rem,3vw,2rem)] leading-[1.45] font-black tracking-[-0.03em] break-keep text-balance">
            이 사이트는 팬들의 참여로 함께 만들어 가며, 여러분의 제안을 언제나 환영합니다.
          </p>
          <p className="mt-4 max-w-2xl text-sm leading-[1.85] break-keep text-white/70 sm:text-[15px]">
            기능 제안, 버그 리포트, 디자인 개선 등 어떤 형태의 기여든 소중히 생각하겠습니다.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            <a
              href="mailto:contact@vocaloid.me"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-miku-400 px-6 text-[14.5px] font-extrabold whitespace-nowrap text-miku-ink transition-colors hover:bg-miku-hover max-[479px]:flex-[1_1_100%]"
            >
              <Mail size={16} aria-hidden />
              문의하기
            </a>
            <a
              href="https://buymeacoffee.com/mikumiku"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-[1.5px] border-white/35 bg-white/5 px-6 text-[14.5px] font-extrabold whitespace-nowrap text-white transition-colors hover:border-miku-pink hover:text-miku-pink max-[479px]:flex-[1_1_100%]"
            >
              <Coffee size={16} aria-hidden />
              개발자에게 커피 사주기
            </a>
          </div>
        </div>
      </section>

      {/* Special Thanks: 앨범 크레딧처럼 이름과 기여를 나눈 목록 */}
      <section
        id="about-thanks"
        className="grid scroll-mt-24 gap-8 border-t border-[var(--line)] py-14 sm:py-16 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14 lg:py-20"
        aria-labelledby="about-thanks-title"
      >
        <div id="about-thanks-title">
          <SectionRail
            no="04"
            word="Thanks"
            title="Special Thanks"
            description="이 사이트를 가능하게 해주신 분들"
          />
        </div>

        <div className="min-w-0">
          <ul className="border-t-2 border-[var(--ink-strong)]">
            {specialThanksList.map(({ name, contribution, links }, index) => (
              <li
                key={name}
                className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-b border-[var(--line)] px-1 py-6 transition-colors hover:bg-[var(--hover-surface)] sm:grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:px-3"
              >
                <span aria-hidden className="pt-0.5 text-[13px] font-black tabular-nums text-[var(--accent)]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <h3 className="flex min-w-0 items-center gap-2.5 text-[17px] font-black tracking-[-0.02em] break-keep text-[var(--ink-strong)]">
                    <i
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: MEMBER_COLORS[index % MEMBER_COLORS.length] }}
                    />
                    {name}
                  </h3>
                  <p className="mt-1.5 pl-5 text-sm leading-[1.75] break-keep text-[var(--muted-strong)]">
                    {contribution}
                  </p>
                </div>
                <span className="flex items-center gap-1">
                  {links?.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${name} 링크`}
                      className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-[var(--line)] text-[var(--muted-strong)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--mint-tint)] hover:text-[var(--accent)]"
                    >
                      {getSocialIcon(link.type)}
                    </a>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-8 flex items-center gap-3 text-[12px] font-black tracking-[0.16em] text-[var(--muted-faint)] uppercase">
            <span aria-hidden className="h-px flex-1 bg-[var(--line)]" />
            Thank you
            <span aria-hidden className="text-miku-400">♪</span>
            39
            <span aria-hidden className="h-px flex-1 bg-[var(--line)]" />
          </p>
        </div>
      </section>
    </div>
  );
}
