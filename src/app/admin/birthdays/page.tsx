import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import BirthdayManagementClient from "@/components/BirthdayManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";

export default async function BirthdayManagementPage() {
  const session = await getServerSession(authOptions);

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
