import prisma from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import { assertNonEmpty } from "@/lib/emptyCacheResult";
import { sortSites } from "@/lib/siteOrder";

export interface VocaSite {
  id: number;
  name: string;
  url: string;
  show: boolean;
}

export const getVocaSites = unstable_cache(
  async (): Promise<VocaSite[]> => {
    const sites: Array<VocaSite & { order: number }> = await prisma.vocaSite.findMany({
      orderBy: [
        { order: 'asc' },
        { id: 'desc' }
      ],
    });

    return assertNonEmpty(sortSites(sites).map((site) => ({
      id: site.id,
      name: site.name,
      url: site.url,
      show: site.show,
    })), "sites");
  },
  ['voca-sites-list-v3'], // Cache Key
  { 
    revalidate: false, // DB 데이터: 기간 만료 없이 어드민 수정 시 태그 무효화로만 갱신
    tags: ['voca-sites'] // Cache Tag
  }
);
