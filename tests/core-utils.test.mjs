// 핵심 유틸 단위 테스트 (node:test, 별도 프레임워크 없음).
// Node 22+ 타입 스트리핑으로 TS 모듈을 직접 import한다.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildArtistLine } from '../src/lib/artistLine.ts';
import {
  isHttpsUrl,
  isSafeLinkUrl,
  isValidDateValue,
  isValidIds,
  normalizeYouTubeVideoId,
  sanitizeCallbackUrl,
} from '../src/lib/validation.ts';
import {
  effectivePermissions,
  hasAnyPermission,
  hasPermission,
  sanitizePermissions,
} from '../src/lib/permissions.ts';
import {
  formatDuration,
  getYouTubeId,
  transformRankingSongs,
} from '../src/lib/rankingTransform.ts';
import { isTransientStatus, withRetry } from '../src/lib/fetchWithRetry.ts';
import { isAuthorizedBearer } from '../src/lib/secrets.ts';
import { snsService } from '../src/lib/snsLink.ts';
import {
  sortCommunities,
  withLegacyFeatured,
} from '../src/lib/communityOrder.ts';
import { sortSites } from '../src/lib/siteOrder.ts';
import { paginationItems } from '../src/lib/pagination.ts';
import {
  isMissingColumnError,
  isMissingTableError,
} from '../src/lib/prismaError.ts';
import {
  classicPeriodKey,
  classicPeriodLabel,
  compareClassicPeriodsDesc,
  isValidClassicHalf,
  isValidClassicRank,
  isValidClassicYear,
  parseClassicPeriodKey,
} from '../src/lib/classicPeriod.ts';

describe('buildArtistLine', () => {
  it('프로듀서 feat. 보컬로이드 형식으로 만든다', () => {
    assert.equal(
      buildArtistLine(
        [
          { categories: 'Producer', name: 'DECO*27' },
          { categories: 'Vocalist', name: 'Hatsune Miku' },
        ],
        '',
      ),
      'DECO*27 feat. Hatsune Miku',
    );
  });

  it('버전 접미사와 중복 이름을 정리한다', () => {
    assert.equal(
      buildArtistLine(
        [
          { categories: 'Producer', name: 'Producer A' },
          { categories: 'Vocalist', name: '足立レイ AI' },
          { categories: 'Vocalist', name: '足立レイ' },
        ],
        '',
      ),
      'Producer A feat. 足立レイ',
    );
  });

  it('아티스트 정보가 없으면 artistString으로 폴백한다', () => {
    assert.equal(buildArtistLine([], 'A feat. B'), 'A feat. B');
    assert.equal(buildArtistLine(undefined, undefined), '');
  });
});

describe('validation', () => {
  it('https URL만 허용한다', () => {
    assert.equal(isHttpsUrl('https://example.com'), true);
    assert.equal(isHttpsUrl('http://example.com'), false);
    assert.equal(isHttpsUrl('//evil.com'), false);
    assert.equal(isHttpsUrl('javascript:alert(1)'), false);
  });

  it('안전한 링크 URL을 구분한다', () => {
    assert.equal(isSafeLinkUrl('/admin'), true);
    assert.equal(isSafeLinkUrl('https://example.com'), true);
    assert.equal(isSafeLinkUrl('//evil.com'), false);
    assert.equal(isSafeLinkUrl('/\\evil.com'), false);
  });

  it('날짜 값 유효성을 검사한다', () => {
    assert.equal(isValidDateValue('2026-12-27'), true);
    assert.equal(isValidDateValue('not-a-date'), false);
    assert.equal(isValidDateValue(123), false);
  });

  it('ID 배열을 검사한다', () => {
    assert.equal(isValidIds([1, 2], 'int'), true);
    assert.equal(isValidIds([], 'int'), false);
    assert.equal(isValidIds([1.5], 'int'), false);
    assert.equal(isValidIds(['a'], 'string'), true);
  });

  it('유튜브 영상 ID를 정규화한다', () => {
    assert.equal(
      normalizeYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
      'dQw4w9WgXcQ',
    );
    assert.equal(normalizeYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(normalizeYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(normalizeYouTubeVideoId('https://example.com'), null);
  });

  it('callbackUrl은 내부 경로만 허용한다', () => {
    assert.equal(sanitizeCallbackUrl('/admin/picks'), '/admin/picks');
    assert.equal(sanitizeCallbackUrl('//evil.com'), '/admin');
    assert.equal(sanitizeCallbackUrl('/\\evil.com'), '/admin');
    assert.equal(sanitizeCallbackUrl('\\\\evil.com'), '/admin');
    assert.equal(sanitizeCallbackUrl('/\\/evil.com'), '/admin');
    assert.equal(sanitizeCallbackUrl('https://evil.com'), '/admin');
    assert.equal(sanitizeCallbackUrl(null), '/admin');
  });
});

describe('permissions', () => {
  it('ADMIN은 전권, STAFF는 부여된 권한만, USER는 없음', () => {
    assert.equal(hasPermission({ role: 'ADMIN', permissions: [] }, 'users'), true);
    assert.equal(
      hasPermission({ role: 'STAFF', permissions: ['picks'] }, 'picks'),
      true,
    );
    assert.equal(
      hasPermission({ role: 'STAFF', permissions: ['picks'] }, 'users'),
      false,
    );
    assert.equal(hasPermission({ role: 'USER', permissions: ['picks'] }, 'picks'), false);
    assert.equal(hasPermission(null, 'picks'), false);
  });

  it('권한 목록을 정제한다', () => {
    assert.deepEqual(sanitizePermissions(['picks', 'bogus', 'picks']), ['picks']);
    assert.deepEqual(sanitizePermissions('picks'), []);
  });

  it('유효 권한과 보유 여부를 계산한다', () => {
    assert.equal(hasAnyPermission({ role: 'STAFF', permissions: [] }), false);
    assert.equal(hasAnyPermission({ role: 'STAFF', permissions: ['news'] }), true);
    assert.ok(effectivePermissions({ role: 'ADMIN', permissions: [] }).includes('users'));
    assert.deepEqual(effectivePermissions(null), []);
  });
});

describe('rankingTransform', () => {
  const song = (overrides = {}) => ({
    name: 'Song',
    artistString: 'P feat. Miku',
    artists: [],
    pvs: [
      {
        id: 1,
        service: 'Youtube',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        thumbUrl: '',
        author: 'P',
        pvType: 'Original',
        disabled: false,
      },
    ],
    webLinks: [],
    lengthSeconds: 187,
    ...overrides,
  });

  it('유튜브 ID와 재생시간을 변환한다', () => {
    assert.equal(getYouTubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(getYouTubeId('https://example.com'), null);
    assert.equal(formatDuration(187), '3:07');
    assert.equal(formatDuration(0), 'N/A');
    assert.equal(formatDuration(undefined), 'N/A');
  });

  it('순위·썸네일·아티스트 줄을 만든다', () => {
    const [result] = transformRankingSongs([song()], 8);
    assert.equal(result.rank, 1);
    assert.equal(result.platformId, 'dQw4w9WgXcQ');
    assert.equal(result.thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
    assert.equal(result.duration, '3:07');
  });

  it('유효 PV가 없는 곡은 제외하고 limit을 지킨다', () => {
    const results = transformRankingSongs(
      [song({ pvs: [] }), song(), song(), song()],
      2,
    );
    assert.equal(results.length, 2);
    assert.deepEqual(results.map((r) => r.rank), [1, 2]);
  });

  it('preferSpotify면 유튜브가 없을 때 Spotify를 대표 링크로 쓴다', () => {
    const spotifyOnly = song({
      pvs: [
        {
          id: 2,
          service: 'NicoNicoDouga',
          url: 'https://www.nicovideo.jp/watch/sm1',
          thumbUrl: 'https://example.com/t.jpg',
          author: 'P',
          pvType: 'Original',
          disabled: false,
        },
      ],
      webLinks: [{ description: 'Spotify', url: 'https://open.spotify.com/track/x' }],
    });
    assert.equal(
      transformRankingSongs([spotifyOnly], 8, { preferSpotify: true })[0].mainUrl,
      'https://open.spotify.com/track/x',
    );
    assert.equal(
      transformRankingSongs([spotifyOnly], 8)[0].mainUrl,
      'https://www.nicovideo.jp/watch/sm1',
    );
  });
});

describe('fetchWithRetry', () => {
  it('일시 오류 상태를 구분한다', () => {
    assert.equal(isTransientStatus(403), true);
    assert.equal(isTransientStatus(429), true);
    assert.equal(isTransientStatus(503), true);
    assert.equal(isTransientStatus(404), false);
    assert.equal(isTransientStatus(400), false);
  });

  it('실패하면 재시도하고 성공 값을 반환한다', async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new Error('flaky');
        return 'ok';
      },
      [1, 1],
    );
    assert.equal(result, 'ok');
    assert.equal(attempts, 3);
  });

  it('shouldRetry가 false면 바로 실패한다', async () => {
    let attempts = 0;
    await assert.rejects(
      withRetry(
        async () => {
          attempts += 1;
          throw new Error('permanent');
        },
        [1, 1],
        () => false,
      ),
    );
    assert.equal(attempts, 1);
  });
});

import {
  albumProducers,
  formatProducerLine,
  resolveAlbumArtist,
} from '../src/lib/albumArtist.ts';

describe('resolveAlbumArtist', () => {
  const compilation = [
    { categories: 'Producer', name: 'fmy.' },
    { categories: 'Producer', name: 'xaryan' },
    { categories: 'Producer', name: 'レンジャクP' },
    { categories: 'Producer', name: 'General' },
    { categories: 'Circle', name: 'outorbit' },
    { categories: 'Circle', name: 'Altanaphixx' },
    { categories: 'Vocalist', name: 'うさ', isSupport: true },
    { categories: 'Producer', name: '게스트', isSupport: true },
  ];

  it('저장된 수정본이 최우선이다', () => {
    assert.equal(
      resolveAlbumArtist({ stored: '수정본', artistString: '원본' }),
      '수정본',
    );
  });

  it('일반 artistString은 그대로 쓴다', () => {
    assert.equal(
      resolveAlbumArtist({
        artistString: 'DECO*27 feat. GUMI',
        artists: compilation,
      }),
      'DECO*27 feat. GUMI',
    );
  });

  it('Various artists면 앨범명에 들어간 서클명을 쓴다', () => {
    assert.equal(
      resolveAlbumArtist({
        artistString: 'Various artists',
        artists: compilation,
        albumName: 'Altanaphixx Opus IV : tranquilize tuneD',
      }),
      'Altanaphixx',
    );
  });

  it('서클이 없으면 서포트 제외 프로듀서를 최대 3명+외 N명으로 나열한다', () => {
    assert.equal(
      resolveAlbumArtist({
        artistString: 'Various artists',
        artists: compilation.filter((a) => a.categories !== 'Circle'),
      }),
      'fmy. · xaryan · レンジャクP 외 1명',
    );
  });

  it('복수 categories와 서포트 제외를 처리한다', () => {
    assert.deepEqual(
      albumProducers([
        { categories: 'Vocalist, Producer', name: 'A' },
        { categories: 'Producer', name: 'B', isSupport: true },
      ]),
      ['A'],
    );
    assert.equal(formatProducerLine(['A', 'B']), 'A · B');
  });
});

import {
  albumLinkCategoryLabel,
  isFamousAlbumLink,
  selectAlbumLinkCandidates,
  sortAlbumLinks,
  visibleAlbumLinkCount,
} from '../src/lib/albumLinks.ts';

describe('selectAlbumLinkCandidates', () => {
  it('참조·비활성만 빼고 전부 후보로 남긴다', () => {
    const candidates = selectAlbumLinkCandidates([
      { category: 'Commercial', description: 'BOOTH', url: 'https://booth.pm/a' },
      { category: 'Commercial', description: 'Spotify', url: 'https://open.spotify.com/a' },
      { category: 'Commercial', description: 'Amazon', url: 'https://amazon.co.jp/a' },
      { category: 'Commercial', description: 'mora', url: 'https://mora.jp/a' },
      { category: 'Official', description: 'Website', url: 'https://example.com' },
      { category: 'Reference', description: 'Wiki', url: 'https://wiki.example.com' },
      { category: 'Commercial', description: 'Old', url: 'https://old.example.com', disabled: true },
    ]);
    assert.deepEqual(
      candidates.map((link) => link.description),
      ['BOOTH', 'Spotify', 'Amazon', 'mora', 'Website'],
    );
    assert.equal(candidates[4].category, 'Official');
  });

  it('같은 주소는 한 번만, 같은 이름 다른 주소는 둘 다 남긴다', () => {
    const candidates = selectAlbumLinkCandidates([
      { category: 'Commercial', description: 'Amazon', url: 'https://amazon.co.jp/a' },
      { category: 'Commercial', description: 'Amazon', url: 'https://amazon.com/a' },
      { category: 'Commercial', description: 'Amazon US', url: 'https://amazon.com/a' },
    ]);
    assert.equal(candidates.length, 2);
  });

  it('유튜브부터 유명 스트리밍, 구매처 순으로 정렬한다', () => {
    const links = sortAlbumLinks([
      { description: 'BOOTH', url: 'https://booth.pm/a' },
      { description: 'YouTube Music', url: 'https://music.youtube.com/a' },
      { description: 'Amazon', url: 'https://amazon.co.jp/a' },
      { description: 'Apple Music (JP)', url: 'https://music.apple.com/a' },
      { description: 'Spotify', url: 'https://open.spotify.com/a' },
      { description: 'Bandcamp', url: 'https://example.bandcamp.com/a' },
      { description: 'KARENT', url: 'https://karent.jp/a' },
      { description: 'Amazon Music', url: 'https://music.amazon.co.jp/a' },
      { description: 'iTunes', url: 'https://itunes.apple.com/a' },
      { description: 'YouTube', url: 'https://www.youtube.com/a' },
    ]);
    assert.deepEqual(
      links.map((link) => link.description),
      [
        'YouTube',
        'YouTube Music',
        'Spotify',
        'Apple Music (JP)',
        'iTunes',
        'Amazon Music',
        'KARENT',
        'Bandcamp',
        'BOOTH',
        'Amazon',
      ],
    );
  });

  it('너비에 맞춰 더보기까지 2줄 안에 들어가는 개수만 남긴다', () => {
    // 100px 버튼 6개, 컨테이너 320px, 간격 8px이면 한 줄에 3개씩 2줄에 전부 들어간다.
    assert.equal(
      visibleAlbumLinkCount([100, 100, 100, 100, 100, 100], 6, 320, 8, 2, () => 90),
      6,
    );
    // 7개면 더보기(90px)까지 포함해 5개만 보여야 2줄을 넘지 않는다.
    assert.equal(
      visibleAlbumLinkCount(
        [100, 100, 100, 100, 100, 100, 100],
        7,
        320,
        8,
        2,
        () => 90,
      ),
      5,
    );
    // 좁은 너비에서는 긴 버튼 1개와 더보기만 남긴다.
    assert.equal(
      visibleAlbumLinkCount([180, 180, 180], 3, 200, 8, 2, () => 90),
      1,
    );
  });

  it('유명 플랫폼이 아닌 링크는 너비가 남아도 더보기 뒤에 숨긴다', () => {
    // 후보(유명) 3개가 넓은 너비에 다 들어가도 전체 8개 중 나머지는 숨는다.
    assert.equal(
      visibleAlbumLinkCount([100, 100, 100], 8, 1000, 8, 2, () => 90),
      3,
    );
    // 후보가 2줄을 꽉 채우면 더보기 버튼 자리만큼 후보를 하나 줄인다.
    assert.equal(
      visibleAlbumLinkCount(
        [100, 100, 100, 100, 100, 100],
        8,
        320,
        8,
        2,
        () => 90,
      ),
      5,
    );
    assert.equal(
      isFamousAlbumLink({ description: 'YouTube', url: 'https://youtu.be/a' }),
      true,
    );
    assert.equal(
      isFamousAlbumLink({ description: 'Spotify', url: 'https://open.spotify.com/a' }),
      true,
    );
    assert.equal(
      isFamousAlbumLink({ description: 'iTunes', url: 'https://itunes.apple.com/a' }),
      true,
    );
    assert.equal(
      isFamousAlbumLink({ description: 'BOOTH', url: 'https://booth.pm/a' }),
      false,
    );
    assert.equal(
      isFamousAlbumLink({ description: 'Amazon', url: 'https://amazon.co.jp/a' }),
      false,
    );
  });

  it('분류 라벨을 한국어로 바꾼다', () => {
    assert.equal(albumLinkCategoryLabel('Commercial'), '구매·스트리밍');
    assert.equal(albumLinkCategoryLabel('Official'), '공식');
    assert.equal(albumLinkCategoryLabel('Other'), '기타');
  });
});

import { albumAnchorId } from '../src/lib/albumAnchor.ts';

describe('albumAnchorId', () => {
  it('VocaDB 앨범은 기존 앵커를 유지한다', () => {
    assert.equal(albumAnchorId(3, 132), 'album-132');
  });
  it('직접 등록 앨범은 내부 id 앵커로 충돌을 피한다', () => {
    assert.equal(albumAnchorId(132, null), 'album-manual-132');
    assert.notEqual(albumAnchorId(132, null), albumAnchorId(1, 132));
  });
});

import {
  albumGenres,
  albumVocalists,
  discTypeLabel,
  parseNameList,
} from '../src/lib/albumMeta.ts';

describe('albumMeta', () => {
  it('장르 태그만 추리고 색상 등 비장르는 제외한다', () => {
    assert.deepEqual(
      albumGenres([
        { tag: { name: 'instrumental', categoryName: 'Vocalists' } },
        { tag: { name: 'trance', categoryName: 'Genres' } },
        { tag: { name: 'blue', categoryName: 'Design' } },
        { tag: { name: 'trance', categoryName: 'Genres' } },
      ]),
      ['trance'],
    );
  });
  it('사용 보컬로이드는 서포트를 빼고 한국어 표기로 바꾼다', () => {
    assert.deepEqual(
      albumVocalists([
        { categories: 'Vocalist', name: '初音ミク' },
        { categories: 'Vocalist', name: 'うさ', isSupport: true },
        { categories: 'Producer', name: 'DECO*27' },
        { categories: 'Vocalist', name: 'GUMI' },
      ]),
      ['하츠네 미쿠', 'GUMI'],
    );
  });
  it('종류 라벨과 쉼표 목록을 변환한다', () => {
    assert.equal(discTypeLabel('Compilation'), '컴필레이션');
    assert.equal(discTypeLabel('Album'), '정규 앨범');
    assert.equal(discTypeLabel(undefined), '');
    assert.deepEqual(parseNameList(' trance, pop ,trance '), ['trance', 'pop']);
    assert.deepEqual(parseNameList(null), []);
  });
});

describe('secrets', () => {
  it('Bearer 시크릿을 상수 시간으로 비교한다', () => {
    const headers = (value) =>
      new Request('https://example.com', {
        headers: value ? { authorization: value } : {},
      });
    assert.equal(isAuthorizedBearer(headers('Bearer secret'), 'secret'), true);
    assert.equal(isAuthorizedBearer(headers('Bearer wrong'), 'secret'), false);
    assert.equal(isAuthorizedBearer(headers(null), 'secret'), false);
    assert.equal(isAuthorizedBearer(headers('Bearer secret'), undefined), false);
  });
});


describe('classicPeriod', () => {
  it('연도·상하반기·순위를 검증한다', () => {
    assert.equal(isValidClassicYear(2026), true);
    assert.equal(isValidClassicYear(2006), false);
    assert.equal(isValidClassicYear(2026.5), false);
    assert.equal(isValidClassicHalf(1), true);
    assert.equal(isValidClassicHalf(2), true);
    assert.equal(isValidClassicHalf(3), false);
    assert.equal(isValidClassicRank(1), true);
    assert.equal(isValidClassicRank(50), true);
    assert.equal(isValidClassicRank(51), false);
  });

  it('기간 키를 만들고 파싱한다', () => {
    assert.equal(classicPeriodKey({ year: 2026, half: 2 }), '2026-2');
    assert.deepEqual(parseClassicPeriodKey('2026-1'), { year: 2026, half: 1 });
    assert.equal(parseClassicPeriodKey('2026-3'), null);
    assert.equal(parseClassicPeriodKey('abc'), null);
    assert.equal(classicPeriodLabel({ year: 2026, half: 1 }), '2026년 상반기');
  });

  it('최신 기간이 먼저 오도록 정렬한다', () => {
    const periods = [
      { year: 2025, half: 2 },
      { year: 2026, half: 1 },
      { year: 2026, half: 2 },
    ].sort(compareClassicPeriodsDesc);
    assert.deepEqual(periods, [
      { year: 2026, half: 2 },
      { year: 2026, half: 1 },
      { year: 2025, half: 2 },
    ]);
  });

  it('classics 권한을 구분한다', () => {
    assert.equal(
      hasPermission({ role: 'STAFF', permissions: ['classics'] }, 'classics'),
      true,
    );
    assert.equal(
      hasPermission({ role: 'STAFF', permissions: ['picks'] }, 'classics'),
      false,
    );
    assert.deepEqual(sanitizePermissions(['classics', 'unknown']), ['classics']);
  });
});

describe('snsService', () => {
  it('유명 SNS 도메인을 구분한다', () => {
    assert.equal(snsService('x.com/user'), 'x');
    assert.equal(snsService('https://www.youtube.com/@user'), 'youtube');
    assert.equal(snsService('https://discord.gg/abc'), 'discord');
    assert.equal(snsService('https://instagram.com/user'), 'instagram');
    assert.equal(snsService('https://github.com/user'), 'github');
  });

  it('그 외 주소는 기본 링크로 둔다', () => {
    assert.equal(snsService('https://example.com/user'), 'link');
    assert.equal(snsService('https://notx.com/user'), 'link');
    assert.equal(snsService(''), 'link');
  });
});

describe('prismaError', () => {
  it('컬럼 없음만 마이그레이션 전 폴백 대상으로 본다', () => {
    assert.equal(isMissingColumnError({ code: 'P2022' }), true);
    assert.equal(
      isMissingColumnError(
        new Error('The column `bio` does not exist in the current database.'),
      ),
      true,
    );
    assert.equal(
      isMissingColumnError(
        new Error('Connection terminated due to connection timeout'),
      ),
      false,
    );
    assert.equal(isMissingColumnError({ code: 'P2024' }), false);
    assert.equal(isMissingColumnError(null), false);
  });

  it('테이블 없음만 구분한다', () => {
    assert.equal(isMissingTableError({ code: 'P2021' }), true);
    assert.equal(
      isMissingTableError(new Error('Connection terminated due to connection timeout')),
      false,
    );
  });
});

describe('communityOrder', () => {
  it('메인 노출은 지정 순서, 더보기는 최신순으로 정렬한다', () => {
    const sorted = sortCommunities([
      { id: 1, order: 1, is_featured: true },
      { id: 2, order: 0, is_featured: true },
      { id: 3, order: 5, is_featured: false },
      { id: 4, order: 2, is_featured: false },
    ]);
    assert.deepEqual(sorted.map((c) => c.id), [2, 1, 4, 3]);
  });

  it('컬럼이 없으면 기존 순서 앞 6개를 메인 노출로 본다', () => {
    const legacy = withLegacyFeatured(
      Array.from({ length: 8 }, (_, index) => ({ id: index + 1, order: index })),
    );
    assert.deepEqual(
      legacy.map((c) => c.is_featured),
      [true, true, true, true, true, true, false, false],
    );
  });
});

describe('siteOrder', () => {
  it('푸터 노출은 지정 순서, 전체 보기만은 기존 순서로 뒤에 정렬한다', () => {
    const sorted = sortSites([
      { id: 1, order: 1, show: true },
      { id: 2, order: 0, show: true },
      { id: 3, order: 5, show: false },
      { id: 4, order: 2, show: false },
    ]);
    assert.deepEqual(sorted.map((site) => site.id), [2, 1, 4, 3]);
  });
});


describe('paginationItems', () => {
  it('7페이지 이하는 전부 표시한다', () => {
    assert.deepEqual(paginationItems(3, 7), [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(paginationItems(1, 1), []);
  });

  it('많으면 말줄임으로 최대 7칸만 표시한다', () => {
    assert.deepEqual(paginationItems(1, 20), [1, 2, 3, 4, 5, 'ellipsis', 20]);
    assert.deepEqual(paginationItems(10, 20), [1, 'ellipsis', 9, 10, 11, 'ellipsis', 20]);
    assert.deepEqual(paginationItems(20, 20), [1, 'ellipsis', 16, 17, 18, 19, 20]);
  });
});
