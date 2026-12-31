import { NextRequest, NextResponse } from 'next/server';
import { getPlaylistTracks } from '@/services/playlistTracksService';
import { getVocaPlaylists } from '@/services/playlistService';
import { normalizeYouTubePlaylistId } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rateLimit';
import { isEmptyCacheResultError } from '@/lib/emptyCacheResult';

export async function GET(request: NextRequest) {
  const rateLimit = checkRateLimit(request, 'playlist', 300, 60_000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rateLimit.retryAfterSeconds),
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const platform = searchParams.get('platform');
  const playlistId = normalizeYouTubePlaylistId(searchParams.get('playlistId'));

  if (!platform || !playlistId) {
    return NextResponse.json({ error: 'Platform and Playlist ID are required' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  if (platform !== 'youtube') {
    return NextResponse.json({ error: 'Unsupported platform' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    // 임의 플레이리스트 ID로 YouTube API 쿼터를 소진하는 남용을 막기 위해
    // DB에 등록된 유튜브 플레이리스트만 조회한다.
    const registered = await getVocaPlaylists().catch((error: unknown) => {
      // 등록 목록이 비어 있으면(빈 결과 throw) 없는 플레이리스트로 본다.
      if (isEmptyCacheResultError(error)) return [];
      throw error;
    });
    if (!registered.some((playlist) => playlist.id === playlistId)) {
      return NextResponse.json(
        { error: 'Playlist not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const data = await getPlaylistTracks(playlistId);
    return NextResponse.json(data, {
      headers: {
        // 트랙 목록이 서버에서 6시간 캐시되므로 CDN도 같은 주기로 캐시한다.
        'Cache-Control':
          'public, max-age=300, s-maxage=21600, stale-while-revalidate=3600',
      },
    });
  } catch (error) {
    if (isEmptyCacheResultError(error)) {
      // 빈 트랙 목록은 CDN에 캐시하지 않고 빈 목록으로만 표시한다.
      return NextResponse.json(
        { totalResults: 0, items: [] },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    console.error(`[API PLAYLIST] Error fetching ${platform} playlist (${playlistId}):`, errorMessage);
    return NextResponse.json({ error: `Failed to fetch ${platform} playlist` }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
