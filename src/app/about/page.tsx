import {
  Coffee,
  ExternalLink,
  Mail,
  Link as LinkIcon,
} from 'lucide-react';
import { FaFacebook, FaInstagram, FaXTwitter, FaGithub } from 'react-icons/fa6';
import React from 'react';
import { specialThanksList } from '@/data/specialThanksList';
import Link from 'next/link';
import { Metadata } from 'next';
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

/*
 * 확정 목업(#page-about) 수치 기준.
 * 색상은 globals.css 토큰 사용: --ink-strong/--ink-body/--muted-strong/
 * --muted-faint/--line-soft/--accent/--mint-tint/--card.
 * 섹션 간격 모바일 3rem / 데스크톱 4rem.
 */
const MEMBER_COLORS = ['#39c5bb', '#f2c94c', '#ff7aa8'] as const;

const getSocialIcon = (type: string) => {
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
};




const projectDoes = [
  {
    title: '음악을 모으다',
    color: '#39c5bb',
    body: '오늘의 추천곡과 신곡·시즌 랭킹, 유튜브 플레이리스트로 지금 들을 곡을 찾습니다.',
  },
  {
    title: '일정을 전하다',
    color: '#f2c94c',
    body: '다가오는 보컬로이드 이벤트와 캐릭터 생일을 놓치지 않게 정리합니다.',
  },
  {
    title: '팬을 잇다',
    color: '#ff7aa8',
    body: '커뮤니티 링크와 갤러리로 같은 취향의 팬들이 모일 자리를 만듭니다.',
  },
];

/** 목업 .sec-head: 번호♪ + 제목 + 설명, 우측 아웃라인 영문, 하단 2px 선 + 민트 구간 */
function AboutSectionHead({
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
    <div className="relative isolate flex items-baseline justify-between gap-4 border-b-2 border-[var(--ink-strong)] pb-3">
      <span
        aria-hidden
        className="outline-word pointer-events-none absolute -top-[1.2rem] right-0 -z-10 whitespace-nowrap text-[clamp(2.75rem,9vw,5.25rem)] font-black uppercase opacity-65 md:-top-[1.6rem]"
      >
        {word}
      </span>
      <div className="flex min-w-0 flex-nowrap items-baseline gap-x-3">
        <span
          aria-hidden
          className="shrink-0 text-[13px] font-extrabold whitespace-nowrap tabular-nums tracking-[0.02em] text-[var(--accent)]"
        >
          {no}
          <span className="ml-1.5 text-xs text-miku-400">♪</span>
        </span>
        <h2 className="shrink-0 text-[clamp(1.375rem,3vw,1.75rem)] font-extrabold whitespace-nowrap tracking-[-0.035em] text-[var(--ink-strong)]">
          {title}
        </h2>
        {description && (
          <span className="hidden text-[13px] whitespace-nowrap text-[var(--muted-strong)] md:inline">
            {description}
          </span>
        )}
      </div>
      <span aria-hidden className="absolute -bottom-[2px] left-0 h-[3px] w-11 bg-miku-400" />
    </div>
  );
}

export default async function AboutPage() {
  const teamMembers = await getTeamMembers().catch(() => []);
  return (
    <div>
      {/* 히어로: 큰 타이포 + 피아노롤 패턴, 콘텐츠 영역 안 패널 */}
      <section className="relative isolate overflow-hidden rounded-[1.75rem] border-[1.5px] border-[var(--line-soft)] bg-[var(--mint-band)] px-6 py-10 sm:px-10 md:py-14" aria-labelledby="about-hero-title" style={{backgroundImage:'repeating-linear-gradient(90deg, rgba(11,110,102,.08) 0 1px, transparent 1px 56px), repeating-linear-gradient(0deg, rgba(11,110,102,.08) 0 1px, transparent 1px 28px)'}}>
        <span aria-hidden className="outline-word pointer-events-none absolute -right-2 -bottom-8 -z-10 text-[9rem] leading-none font-black opacity-50 select-none md:text-[13rem]">39</span>
        <p className="text-[11px] font-black tracking-[0.18em] text-[var(--accent)]">ABOUT VOCALOID.ME</p>
        <h1 id="about-hero-title" className="mt-4 max-w-[12ch] text-[clamp(2.5rem,7vw,4.5rem)] leading-[1.04] font-black tracking-[-0.045em] break-keep text-[var(--ink-strong)]">보컬로이드 음악을 함께 듣는 곳</h1>
        <p className="mt-5 max-w-2xl text-[15px] leading-[1.8] break-keep text-[var(--muted-strong)] md:text-base">이곳은 하츠네 미쿠와 보컬로이드 문화를 사랑하는 모든 팬들을 위한 공간입니다. 추천곡부터 랭킹, 플레이리스트, 앨범, 이벤트까지 한곳에서 만나보세요.</p>
        <div className="mt-7 flex flex-wrap gap-2.5">
          <Link href="/music" className="inline-flex min-h-12 items-center rounded-full bg-miku-400 px-6 text-[14.5px] font-extrabold text-miku-ink transition-colors hover:bg-miku-hover">음악 듣기</Link>
          <a href="#about-team-title" className="inline-flex min-h-12 items-center rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] px-6 text-[14.5px] font-extrabold text-[var(--ink-strong)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]">팀 소개</a>
        </div>
      </section>

      {/* 프로젝트 소개: 리드 문장 + 기능 카드 그리드 */}
      <section className="pt-12 md:pt-16" aria-labelledby="about-project-title">
        <div id="about-project-title">
          <AboutSectionHead no="01" word="Project" title="프로젝트 소개" description="추천곡부터 이벤트까지, 한곳에서" />
        </div>
        <p className="mt-7 max-w-[54rem] text-[19px] leading-[1.65] font-extrabold tracking-[-0.015em] break-keep text-balance text-[var(--ink-strong)] md:text-[22px]"><strong className="text-[var(--accent)]">Vocaloid.me</strong>는 하츠네 미쿠와 보컬로이드 음악을 사랑하는 팬들을 위한 비영리 팬 프로젝트입니다.</p>
        <div className="mt-5 grid gap-4 text-[15px] leading-[1.85] break-keep text-pretty text-[var(--ink-body)] min-[900px]:grid-cols-2 min-[900px]:gap-x-12">
          <p>보컬로이드 정보는 유튜브와 니코니코, 각 커뮤니티에 흩어져 있어 처음 접하는 팬에게는 어디서부터 봐야 할지 막막할 수 있습니다. 이곳은 그 정보들을 한국 팬이 한곳에서 확인할 수 있게 모으는 것을 목표로 합니다.</p>
          <p>오늘의 추천곡과 신곡·시즌 랭킹으로 들을 곡을 찾고, 큐레이션한 유튜브 플레이리스트와 다가오는 이벤트·보컬로이드 생일 일정을 확인할 수 있습니다. 커뮤니티 링크와 갤러리까지, 좋아하는 마음을 이어갈 자리를 조금씩 넓혀가고 있습니다.</p>
        </div>
        <ul className="mt-8 grid gap-4 min-[820px]:grid-cols-3">
          {projectDoes.map((item,index)=>(
            <li key={item.title} className="relative overflow-hidden rounded-3xl border-[1.5px] border-[var(--line)] bg-[var(--card)] p-6 transition-[transform,border-color] duration-[180ms] hover:-translate-y-[3px] hover:border-[var(--border-hover)]">
              <span aria-hidden className="absolute top-0 left-0 h-1.5 w-full" style={{backgroundColor:item.color}} />
              <span aria-hidden className="text-[13px] font-black tabular-nums text-[var(--accent)]">{String(index+1).padStart(2,'0')}</span>
              <b className="mt-3 block text-lg font-extrabold text-[var(--ink-strong)]">{item.title}<i aria-hidden className="ml-2 inline-block h-2 w-2 rounded-full align-[1px]" style={{backgroundColor:item.color}} /></b>
              <span className="mt-2 block text-sm leading-[1.7] break-keep text-[var(--muted-strong)]">{item.body}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 팀 소개: 39AREA 워드마크 인트로 + 회원 정보 DB 멤버 카드 */}
      <section className="pt-12 md:pt-16" aria-labelledby="about-team-title">
        <div id="about-team-title">
          <AboutSectionHead no="02" word="Team" title="팀 소개" description={`39AREA · ${String(teamMembers.length).padStart(2, '0')} MEMBER`} />
        </div>

        <TeamMembers members={teamMembers} />
      </section>

      {/* 기여 및 피드백: 피아노롤 패널 + CTA 행 */}
      <section className="pt-12 md:pt-16" aria-labelledby="about-join-title">
        <div id="about-join-title">
          <AboutSectionHead no="03" word="Join" title="기여 및 피드백" />
        </div>
        <div
          className="mt-6 grid gap-6 rounded-2xl border-[1.5px] border-[var(--line-soft)] bg-[var(--panel-soft)] p-6 min-[900px]:grid-cols-[minmax(0,1fr)_auto] min-[900px]:items-center min-[900px]:gap-10 min-[900px]:p-9"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(11,110,102,.10) 0 1px, transparent 1px 56px), repeating-linear-gradient(0deg, rgba(11,110,102,.10) 0 1px, transparent 1px 28px)',
          }}
        >
          <div>
            <p className="text-[17px] leading-[1.6] font-extrabold tracking-[-0.015em] break-keep text-[var(--ink-strong)] md:text-[19px]">
              이 사이트는 팬들의 참여로 함께 만들어 가며, 여러분의 제안을 언제나 환영합니다.
            </p>
            <p className="mt-2 text-sm leading-[1.75] break-keep text-[var(--muted-strong)]">
              기능 제안, 버그 리포트, 디자인 개선 등 어떤 형태의 기여든 소중히 생각하겠습니다.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <a
              href="mailto:contact@vocaloid.me"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-miku-400 px-[1.375rem] text-[14.5px] font-extrabold whitespace-nowrap text-miku-ink transition-colors hover:bg-miku-hover max-[479px]:flex-[1_1_100%]"
            >
              <Mail size={16} aria-hidden />
              문의하기
            </a>
            <a
              href="https://buymeacoffee.com/mikumiku"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-[1.5px] border-[var(--ink-strong)] bg-[var(--card)] px-[1.375rem] text-[14.5px] font-extrabold whitespace-nowrap text-[var(--ink-strong)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] max-[479px]:flex-[1_1_100%]"
            >
              <Coffee size={16} aria-hidden />
              개발자에게 커피 사주기
            </a>
          </div>
        </div>
      </section>

      {/* Special Thanks: 크레딧 롤 */}
      <section className="pt-12 md:pt-16" aria-labelledby="about-thanks-title">
        <div id="about-thanks-title">
          <AboutSectionHead no="04" word="Thanks" title="Special Thanks" description="이 사이트를 가능하게 해주신 분들" />
        </div>
        <ul className="mt-2">
          {specialThanksList.map(({ name, contribution, links }, index) => (
            <li
              key={name}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 border-b border-[var(--line)] px-1 py-[1.125rem] transition-colors hover:bg-[var(--hover-surface)] md:grid-cols-[3rem_minmax(0,5fr)_minmax(0,7fr)_auto]"
            >
              <span
                aria-hidden
                className="text-[13px] font-black tabular-nums text-[var(--accent)]"
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              <b className="flex min-w-0 items-center gap-[0.5625rem] text-[16.5px] font-extrabold tracking-[-0.01em] break-keep text-[var(--ink-strong)]">
                <i
                  aria-hidden
                  className="h-2 w-2 flex-none rounded-full"
                  style={{ backgroundColor: MEMBER_COLORS[index % MEMBER_COLORS.length] }}
                />
                {name}
              </b>
              <span className="col-start-2 text-sm leading-[1.7] break-keep text-[var(--muted-strong)] md:col-start-auto">
                {contribution}
              </span>
              <span className="col-start-3 row-start-1 flex items-center gap-1 md:col-start-auto md:row-start-auto">
                {links?.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${name} 링크`}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--muted-strong)] transition-colors hover:bg-[var(--mint-tint)] hover:text-[var(--accent)]"
                  >
                    {getSocialIcon(link.type)}
                  </a>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center text-[13px] font-bold tracking-[0.06em] text-[var(--muted-faint)]">
          THANK YOU
          <span aria-hidden className="mx-2 text-miku-400">
            ♪
          </span>
          39
        </p>
      </section>
    </div>
  );
}
