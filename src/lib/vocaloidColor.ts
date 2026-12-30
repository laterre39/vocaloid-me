/** 좋아하는 보컬로이드 표시의 캐릭터 컬러 점. 모르는 이름은 미쿠 민트. */
const VOCALOID_COLORS: Record<string, string> = {
  "하츠네 미쿠": "#39c5bb",
  미쿠: "#39c5bb",
  "카가미네 린": "#f2c94c",
  린: "#f2c94c",
  "카가미네 렌": "#f5a623",
  렌: "#f5a623",
  "메구리네 루카": "#ff7aa8",
  루카: "#ff7aa8",
  카이토: "#3366cc",
  메이코: "#d93636",
  구미: "#7ac74f",
  GUMI: "#7ac74f",
  시유: "#f39c12",
  SeeU: "#f39c12",
  유키미쿠: "#a8d8ea",
  아다치레이: "#e63946",
  "아다치 레이": "#e63946",
};

export function vocaloidColor(name: string) {
  // 여러 이름을 적은 경우 첫 이름의 색을 쓴다.
  const first = name.split(/[,/·]/)[0]?.trim() ?? "";
  return VOCALOID_COLORS[first] ?? VOCALOID_COLORS[name.trim()] ?? "#39c5bb";
}
