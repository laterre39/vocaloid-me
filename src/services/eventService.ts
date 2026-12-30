import prisma from "@/lib/prisma";
import { VocaEvent } from "@/types/event";
import { unstable_cache } from "next/cache";
import { assertNonEmpty } from "@/lib/emptyCacheResult";

export const getVocaEvents = unstable_cache(
  async (): Promise<VocaEvent[]> => {
    const events = await prisma.vocaEvent.findMany({
      orderBy: {
        start_date: 'asc',
      },
    });

    return assertNonEmpty(events.map((event) => ({
      id: event.id,
      name: event.name,
      startDate: event.start_date,
      endDate: event.end_date,
      url: event.url,
      comment: event.comment,
    })), "events");
  },
  ['voca-events-list-v2'], // Cache Key
  { 
    revalidate: 21600,
    tags: ['voca-events'] // Cache Tag
  }
);
