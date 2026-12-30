import type { Metadata } from "next";
import { MemberProfileSection } from "@/components/MemberProfileSection";

export const metadata: Metadata = {
  title: "회원 정보",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function MyPage() {
  return <MemberProfileSection variant="site" />;
}
