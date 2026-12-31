import prisma from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import { isHttpsUrl, isSafeLinkUrl } from "@/lib/validation";
import {
  assertNonEmpty,
  isEmptyCacheResultError,
} from "@/lib/emptyCacheResult";

export interface PromoPopup {
  id: number;
  title: string;
  description: string | null;
  imageUrl: string | null;
  linkUrl: string | null;
  buttonLabel: string;
  displayScope: "all" | "home";
  priority: number;
  startsAt: string | null;
  endsAt: string | null;
}

/**
 * 켜져 있는 홍보·공지 팝업 목록 (우선순위 높은 순).
 * 노출 기간 판정은 클라이언트에서 해 캐시 경계와 무관하게 정확히 끊는다.
 *
 * DB 조회 실패는 throw해 빈 목록이 캐시에 남지 않게 하고(앨범 서비스와
 * 같은 패턴), 호출부(getActivePromoPopups)에서 빈 목록으로 대체한다.
 * 저장된 URL도 표시 전에 다시 검증해, 검증 도입 전에 저장된
 * //evil.com 같은 값이 그대로 링크로 나가지 않게 한다.
 */
const getActivePromoPopupsCached = unstable_cache(
  async (): Promise<PromoPopup[]> => {
    const popups = await prisma.vocaPromoPopup.findMany({
      where: { is_active: true },
      orderBy: [{ priority: "desc" }, { id: "desc" }],
    });
    return assertNonEmpty(popups.map((popup: {
      id: number;
      title: string;
      description: string | null;
      image_url: string | null;
      link_url: string | null;
      button_label: string;
      display_scope: string;
      priority: number;
      starts_at: Date | null;
      ends_at: Date | null;
    }) => ({
      id: popup.id,
      title: popup.title,
      description: popup.description,
      imageUrl:
        popup.image_url && isHttpsUrl(popup.image_url) ? popup.image_url : null,
      linkUrl:
        popup.link_url && isSafeLinkUrl(popup.link_url) ? popup.link_url : null,
      buttonLabel: popup.button_label,
      displayScope: popup.display_scope === "home" ? "home" : "all",
      priority: popup.priority,
      startsAt: popup.starts_at?.toISOString() ?? null,
      endsAt: popup.ends_at?.toISOString() ?? null,
    })), "promo-popups");
  },
  // v4: 기간 만료 없이 어드민 수정 시 태그 무효화로만 갱신한다.
  // 노출 기간 판정은 클라이언트에서 하므로 캐시가 오래돼도 기간이
  // 지난 팝업이 뜨지 않고, 시작 시각이 된 팝업도 바로 뜬다.
  ["voca-promo-popups-list-v4"],
  {
    revalidate: false, // DB 데이터: 기간 만료 없이 어드민 수정 시 태그 무효화로만 갱신
    tags: ["voca-promo-popups"],
  },
);

export async function getActivePromoPopups(): Promise<PromoPopup[]> {
  try {
    return await getActivePromoPopupsCached();
  } catch (error) {
    // 테이블이 아직 운영 DB에 없거나(마이그레이션 전) DB 장애여도
    // 팝업만 숨기고 사이트는 정상 표시한다. 실패는 캐시되지 않는다.
    if (!isEmptyCacheResultError(error)) {
      console.error("홍보 팝업 조회 실패 (팝업 숨김):", error);
    }
    return [];
  }
}
