import prisma from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import { assertNonEmpty } from "@/lib/emptyCacheResult";
import { isMissingColumnError } from "@/lib/prismaError";
import {
  sortCommunities,
  withLegacyFeatured,
} from "@/lib/communityOrder";

export interface VocaCommunity {
  id: number;
  name: string;
  description: string;
  url: string;
  /** 메인 위젯에 바로 표시되는지 여부. false면 더보기 뒤에 최신순으로 표시된다. */
  isFeatured: boolean;
}

/**
 * 모든 보컬로이드 커뮤니티를 조회합니다.
 * 메인 노출 지정 항목이 지정 순서대로 먼저 오고, 나머지는 최신순이다.
 */
export const getVocaCommunities = unstable_cache(
  async (): Promise<VocaCommunity[]> => {
    let communities: Array<{
      id: number;
      name: string;
      description: string;
      url: string;
      order: number;
      is_featured: boolean;
    }>;
    try {
      communities = await prisma.vocaCommunity.findMany();
    } catch (error) {
      // is_featured 컬럼 SQL 실행 전에는 기존 순서 앞 6개를 메인 노출로 본다.
      if (!isMissingColumnError(error)) throw error;
      const legacy = await prisma.vocaCommunity.findMany({
        orderBy: [{ order: "asc" }, { id: "desc" }],
        select: {
          id: true,
          name: true,
          description: true,
          url: true,
          order: true,
        },
      });
      communities = withLegacyFeatured(legacy);
    }

    return assertNonEmpty(
      sortCommunities(communities).map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        url: item.url,
        isFeatured: item.is_featured,
      })),
      "communities",
    );
  },
  ["voca-communities-list-v3"], // Cache Key
  {
    revalidate: false, // DB 데이터: 기간 만료 없이 어드민 수정 시 태그 무효화로만 갱신
    tags: ["voca-communities"], // Cache Tag
  },
);
