import { cache } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/**
 * 요청 단위 세션 조회 캐시.
 * 루트 레이아웃·어드민 레이아웃·페이지·스켈레톤이 각자 getServerSession을
 * 호출해 한 요청에서 세션 판정(DB 조회 포함)이 3회까지 반복되던 것을
 * React cache로 요청당 1회로 합친다.
 */
export const getCachedSession = cache(async () => getServerSession(authOptions));
