export const BOARD_TEXT_FONT_SIZE = 18;
export const BOARD_TEXT_PAD_X = 16;
export const BOARD_TEXT_PAD_Y = 16;
export const BOARD_TEXT_MIN_WIDTH = 120;
export const BOARD_TEXT_MIN_HEIGHT = 40;
export const BOARD_TEXT_MAX_WIDTH = 360;
/** 캔버스 글 상자 테두리 두께(BoardCanvasCard의 border-2) */
const BOARD_TEXT_BORDER = 2;

/** 캔버스 텍스트 글꼴. family는 CSS 값(글꼴 변수는 app/layout.tsx에서 html에 붙인다). */
export const BOARD_TEXT_FONTS = [
  { id: "pretendard", label: "프리텐다드", family: "var(--font-pretendard), sans-serif" },
  { id: "serif", label: "명조", family: "var(--font-board-serif), serif" },
  { id: "display", label: "제목체", family: "var(--font-board-display), sans-serif" },
  { id: "hand", label: "손글씨", family: "var(--font-board-hand), cursive" },
  { id: "mono", label: "코딩체", family: "var(--font-board-mono), monospace" },
] as const;
export type BoardTextFontId = (typeof BOARD_TEXT_FONTS)[number]["id"];

export const BOARD_TEXT_SIZES = [12, 14, 18, 24, 32, 48] as const;
export const BOARD_TEXT_WEIGHTS = [
  { value: 300, label: "가늘게" },
  { value: 500, label: "보통" },
  { value: 700, label: "굵게" },
  { value: 900, label: "아주 굵게" },
] as const;

export type BoardTextStyle = {
  font: BoardTextFontId;
  size: number;
  weight: number;
  color: string;
};

export const DEFAULT_BOARD_TEXT_STYLE: BoardTextStyle = {
  font: "pretendard",
  size: BOARD_TEXT_FONT_SIZE,
  weight: 500,
  color: "#222222",
};

const SAFE_TEXT_HEX = /^#[0-9a-f]{6}$/i;

/** 저장된 값이 이상하면 기본값으로 바꿔, 스타일·마크업에 그대로 넣어도 안전하게 한다. */
export function normalizeBoardTextStyle(style?: Partial<BoardTextStyle> | null): BoardTextStyle {
  const font = BOARD_TEXT_FONTS.some((entry) => entry.id === style?.font)
    ? (style!.font as BoardTextFontId)
    : DEFAULT_BOARD_TEXT_STYLE.font;
  const size =
    typeof style?.size === "number" && style.size >= 8 && style.size <= 200 ? style.size : DEFAULT_BOARD_TEXT_STYLE.size;
  const weight =
    typeof style?.weight === "number" && style.weight >= 100 && style.weight <= 900
      ? style.weight
      : DEFAULT_BOARD_TEXT_STYLE.weight;
  const color = typeof style?.color === "string" && SAFE_TEXT_HEX.test(style.color) ? style.color : DEFAULT_BOARD_TEXT_STYLE.color;
  return { font, size, weight, color };
}

export function boardTextFontFamily(font: BoardTextFontId): string {
  return (BOARD_TEXT_FONTS.find((entry) => entry.id === font) ?? BOARD_TEXT_FONTS[0]).family;
}

/**
 * 캔버스(2D) 그리기용 글꼴 이름: CSS 변수를 실제 글꼴 이름으로 풀어 준다.
 * (ctx.font·내보낸 SVG에는 var(...)를 쓸 수 없다)
 */
export function resolveBoardTextFontFamily(font: BoardTextFontId): string {
  const family = boardTextFontFamily(font);
  if (typeof document === "undefined") {
    return "Pretendard, sans-serif";
  }
  const root = getComputedStyle(document.documentElement);
  return family.replace(/var\((--[a-z0-9-]+)\)/gi, (_, name: string) => root.getPropertyValue(name).trim() || "sans-serif");
}

export function measureBoardTextBox(
  text: string,
  fontSize = BOARD_TEXT_FONT_SIZE,
  style?: { font?: BoardTextFontId; weight?: number },
): { width: number; height: number } {
  // 빈 글은 줄 높이가 0이 되지 않게 줄바꿈 없는 공백으로 잰다.
  const value = text.length > 0 ? text : "\u00a0";

  if (typeof document === "undefined") {
    const estimated = Math.round(value.length * fontSize * 0.95);
    const width = Math.min(
      BOARD_TEXT_MAX_WIDTH,
      Math.max(BOARD_TEXT_MIN_WIDTH, estimated + BOARD_TEXT_PAD_X),
    );
    const lines = Math.max(1, Math.ceil(estimated / (BOARD_TEXT_MAX_WIDTH - BOARD_TEXT_PAD_X)));
    return {
      width,
      height: Math.max(BOARD_TEXT_MIN_HEIGHT, Math.round(fontSize * 1.5 * lines) + BOARD_TEXT_PAD_Y),
    };
  }

  const el = document.createElement("div");
  el.style.position = "absolute";
  el.style.left = "-9999px";
  el.style.top = "0";
  el.style.visibility = "hidden";
  el.style.pointerEvents = "none";
  el.style.fontFamily = boardTextFontFamily(style?.font ?? "pretendard");
  el.style.fontSize = `${fontSize}px`;
  el.style.fontWeight = String(style?.weight ?? 500);
  el.style.lineHeight = "1.5";
  el.style.whiteSpace = "nowrap";
  el.style.wordBreak = "keep-all";
  el.style.overflowWrap = "normal";
  el.style.width = "auto";
  el.style.maxWidth = "none";
  el.style.padding = "0";
  el.style.margin = "0";
  el.textContent = value;
  document.body.appendChild(el);

  let contentWidth = Math.ceil(el.offsetWidth);
  const maxContentWidth = BOARD_TEXT_MAX_WIDTH - BOARD_TEXT_PAD_X;
  if (contentWidth > maxContentWidth) {
    el.style.whiteSpace = "pre-wrap";
    el.style.overflowWrap = "break-word";
    el.style.wordBreak = "keep-all";
    el.style.width = `${maxContentWidth}px`;
    el.style.maxWidth = `${maxContentWidth}px`;
    contentWidth = maxContentWidth;
  }

  const contentHeight = Math.ceil(el.offsetHeight);
  el.remove();

  // 카드 테두리(2px × 양쪽)와 반올림 여유 2px까지 더해야 글이 줄바꿈되거나 아래가 잘리지 않는다.
  const frame = BOARD_TEXT_BORDER * 2 + 2;
  // 텍스트 도구 글(style 있음)은 피그마처럼 글자 크기만큼만 — 빈 상자도 커서 하나 폭에서 시작해 글을 따라 늘어난다.
  const minWidth = style ? BOARD_TEXT_PAD_X + frame + 4 : BOARD_TEXT_MIN_WIDTH;
  const minHeight = style ? 0 : BOARD_TEXT_MIN_HEIGHT;
  return {
    width: Math.max(minWidth, (text.length > 0 ? contentWidth : 0) + BOARD_TEXT_PAD_X + frame),
    height: Math.max(minHeight, contentHeight + BOARD_TEXT_PAD_Y + frame),
  };
}
