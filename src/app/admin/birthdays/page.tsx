import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import BirthdayManagementClient from "@/components/BirthdayManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "생일 관리",
};

export default async function BirthdayManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "birthdays")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/birthdays");
    }
    return <AccessDenied />;
  }

  const birthdays = await prisma.vocaBirthday.findMany({
    orderBy: { date: 'asc' },
  });

  return <BirthdayManagementClient initialBirthdays={birthdays} />;
}
