import type { Metadata } from "next";
import { MemberProfileSection } from "@/components/MemberProfileSection";

export const metadata: Metadata = {
  title: "회원 정보",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** 어드민 셸 안에서 여는 회원 정보. 사이트 /mypage와 본문을 공유한다. */
export default function AdminMyPage() {
  return <MemberProfileSection variant="admin" />;
}
