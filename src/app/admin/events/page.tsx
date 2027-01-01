import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import EventManagementClient from "@/components/EventManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "이벤트 관리",
};

export default async function EventManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "events")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/events");
    }
    return <AccessDenied />;
  }

  const events = await prisma.vocaEvent.findMany({
    orderBy: { start_date: 'desc' },
  });

  // Date 객체를 string으로 변환하여 클라이언트 컴포넌트에 전달
  const serializedEvents = events.map(event => ({
    ...event,
    start_date: event.start_date.toISOString(),
    end_date: event.end_date.toISOString(),
  }));

  return <EventManagementClient initialEvents={serializedEvents} />;
}
