import prisma from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import { assertNonEmpty } from "@/lib/emptyCacheResult";

export interface VocaBirthday {
  id: number;
  name: string;
  date: Date;
  color: string;
}

export const getVocaBirthdays = unstable_cache(
  async (): Promise<VocaBirthday[]> => {
    const birthdays = await prisma.vocaBirthday.findMany({
      orderBy: {
        id: 'asc',
      },
    });

    return assertNonEmpty(birthdays.map((item) => ({
      id: item.id,
      name: item.name,
      date: item.date,
      color: item.color,
    })), "birthdays");
  },
  ['voca-birthdays-v2'],
  { 
    revalidate: false, // DB 데이터: 기간 만료 없이 어드민 수정 시 태그 무효화로만 갱신
    tags: ['voca-birthdays']
  }
);
