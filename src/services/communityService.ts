import prisma from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import { assertNonEmpty } from "@/lib/emptyCacheResult";

export interface VocaCommunity {
  id: number;
  name: string;
  description: string;
  url: string;
}

/**
 * 모든 보컬로이드 커뮤니티를 조회합니다.
 */
export const getVocaCommunities = unstable_cache(
  async (): Promise<VocaCommunity[]> => {
    const communities = await prisma.vocaCommunity.findMany({
      orderBy: [
        { order: 'asc' }, // 순서 기준 정렬
        { id: 'desc' }    // 같은 순서일 경우 최신순
      ],
    });

    return assertNonEmpty(communities.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      url: item.url,
    })), "communities");
  },
  ['voca-communities-list-v2'], // Cache Key
  { 
    revalidate: false, // DB 데이터: 기간 만료 없이 어드민 수정 시 태그 무효화로만 갱신
    tags: ['voca-communities'] // Cache Tag
  }
);
