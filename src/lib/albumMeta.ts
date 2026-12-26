/**
 * 앨범 메타데이터(종류·장르·사용 보컬로이드) 파싱.
 *
 * VocaDB 태그는 분류(categoryName)가 붙어 있어, 장르는 'Genres'
 * 분류만 추린다. 색상(Design)·테마(Themes)·매체(Media)·출처(Sources)
 * 같은 비장르 태그는 제외한다 (실제 응답 확인: blue=Design,
 * instrumental=Vocalists, DVD=Media).
 */

import type { AlbumArtistEntry } from './albumArtist';

export interface AlbumTagEntry {
  tag?: { name?: string; categoryName?: string } | null;
}

const DISC_TYPE_LABELS: Record<string, string> = {
  Album: '정규 앨범',
  Single: '싱글',
  EP: 'EP',
  SplitAlbum: '스플릿 앨범',
  Compilation: '컴필레이션',
  Video: '영상',
  Artbook: '아트북',
  Game: '게임',
  Fanmade: '팬메이드',
  Instrumental: '인스트루멘털',
  Other: '기타',
};

/** VocaDB discType을 한국어 종류 라벨로 바꾼다. 모르는 값은 그대로. */
export function discTypeLabel(discType: string | null | undefined): string {
  const value = discType?.trim() ?? '';
  if (!value) return '';
  return DISC_TYPE_LABELS[value] ?? value;
}

/** 장르 태그만 추린다 (categoryName === 'Genres'). */
export function albumGenres(
  tags: AlbumTagEntry[] | undefined,
): string[] {
  if (!Array.isArray(tags)) return [];
  const names: string[] = [];
  for (const entry of tags) {
    if (entry.tag?.categoryName !== 'Genres') continue;
    const name = entry.tag.name?.trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

// 자주 쓰는 보컬로이드의 한국어 표기. 나머지는 VocaDB 이름 그대로.
const VOCALIST_LABELS: Record<string, string> = {
  '初音ミク': '하츠네 미쿠',
  'Hatsune Miku': '하츠네 미쿠',
  '鏡音リン': '카가미네 린',
  'Kagamine Rin': '카가미네 린',
  '鏡音レン': '카가미네 렌',
  'Kagamine Len': '카가미네 렌',
  '巡音ルカ': '메구리네 루카',
  'Megurine Luka': '메구리네 루카',
  'MEIKO': '메이코',
  'KAITO': '카이토',
  '結月ゆかり': '유즈키 유카리',
  'Yuzuki Yukari': '유즈키 유카리',
  '紲星あかり': '키즈나 아카리',
  'Kizuna Akari': '키즈나 아카리',
  '音街ウナ': '오토마치 우나',
  '歌愛ユキ': '카아이 유키',
  '重音テト': '카사네 테토',
  'Kasane Teto': '카사네 테토',
  '足立レイ': '아다치 레이',
  'Adachi Rei': '아다치 레이',
  'flower': 'v flower',
  'v flower': 'v flower',
  'IA': 'IA',
  'GUMI': 'GUMI',
  '시유': '시유',
  'SeeU': '시유',
};

/** 서포트(게스트)를 제외한 사용 보컬로이드 이름 목록. */
export function albumVocalists(
  artists: AlbumArtistEntry[] | undefined,
): string[] {
  if (!Array.isArray(artists)) return [];
  const names: string[] = [];
  for (const entry of artists) {
    if (entry.isSupport) continue;
    const categories = (entry.categories ?? '')
      .split(',')
      .map((value) => value.trim());
    if (!categories.includes('Vocalist')) continue;
    const raw = (entry.name ?? entry.artist?.name ?? '').trim();
    if (!raw) continue;
    // '初音ミク Append (Sweet)'·'KAITO V3 (Unknown)' 같은 버전 표기는
    // 기본 이름으로 합쳐 같은 보컬로이드가 여러 번 뜨지 않게 한다.
    const base = raw
      .replace(/\s*\([^)]*\)\s*$/, '')
      .replace(/\s+(Append|V\d+\w*|AI)\s*$/, '')
      .replace(/^AI\s+/, '')
      .trim();
    const name = VOCALIST_LABELS[base] ?? VOCALIST_LABELS[raw] ?? base;
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** 폼 입력(쉼표 구분)과 저장값을 이름 목록으로 바꾼다. */
export function parseNameList(
  value: string | null | undefined,
): string[] {
  if (!value) return [];
  const names: string[] = [];
  for (const part of value.split(',')) {
    const name = part.trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}
