"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { BoardColorPicker, useAnchoredPopoverLayout } from "@/components/reference-prototype/BoardPenTool";
import {
  BOARD_TEXT_FONTS,
  BOARD_TEXT_SIZES,
  BOARD_TEXT_WEIGHTS,
  boardTextFontFamily,
  type BoardTextStyle,
} from "@/components/reference-prototype/boardTextSize";

const TEXT_POPOVER_WIDTH = 276;

/** 하단 바 텍스트 아이콘(T). 켜져 있으면 펜·지우개처럼 밝은 칸 위에 검정 글자. */
export function TextToolIcon({ active }: { active: boolean }) {
  // 켜진 칸은 밝은 회색이라, 다크 모드에서도 선을 검정으로 둔다(인라인 스타일이 다크 CSS보다 우선).
  const strokeStyle = active ? { stroke: "#222222" } : undefined;
  return (
    <span
      data-pen-icon={active ? "on" : "off"}
      className="relative flex h-8 w-8 items-center justify-center rounded-[4px] bg-transparent transition-colors"
      style={active ? { backgroundColor: "#F0F0F0" } : undefined}
    >
      <svg width={20} height={20} viewBox="0 0 20 20" fill="none" strokeLinecap="square" aria-hidden>
        <path d="M4 4.5h12" stroke="#222222" style={strokeStyle} strokeWidth={1.8} />
        <path d="M10 4.5v11.5" stroke="#222222" style={strokeStyle} strokeWidth={1.8} />
        <path d="M7.5 16h5" stroke="#222222" style={strokeStyle} strokeWidth={1.8} />
      </svg>
    </span>
  );
}

/**
 * 텍스트 설정 창: 펜 설정 창과 같은 틀(흰 면 + 그림자, 고른 항목은 라임).
 * 글꼴 드롭다운 → 크기 → 두께 → 색상.
 */
export function TextSettingsPopover({
  settings,
  onChange,
  onClose,
  anchorRef,
  boundsRef,
}: {
  settings: BoardTextStyle;
  onChange: (next: BoardTextStyle) => void;
  onClose: () => void;
  /** 텍스트 아이콘 버튼: 창의 말꼬리가 가리킬 곳 */
  anchorRef: RefObject<HTMLElement | null>;
  /** 캔버스 상자: 창이 이 안에서 잘리지 않게 위치·너비·높이를 맞춘다 */
  boundsRef: RefObject<HTMLElement | null>;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const layout = useAnchoredPopoverLayout(anchorRef, boundsRef, TEXT_POPOVER_WIDTH);
  const [fontOpen, setFontOpen] = useState(false);

  // 바깥을 누르면 닫는다(텍스트 모드는 유지). 텍스트 아이콘 버튼은 직접 열고 닫으므로 제외.
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || rootRef.current?.contains(target) || target.closest("[data-text-toggle]")) {
        return;
      }
      onClose();
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [onClose]);

  const currentFont = BOARD_TEXT_FONTS.find((font) => font.id === settings.font) ?? BOARD_TEXT_FONTS[0];
  const labelClass =
    "font-[family-name:var(--font-pretendard)] text-[11px] font-semibold tracking-[0.06em] text-[#9A9A9A]";

  return (
    <div
      ref={rootRef}
      data-board-chrome
      role="dialog"
      aria-label="텍스트 설정"
      onMouseDown={(event) => event.stopPropagation()}
      className="absolute z-50 flex select-none flex-col rounded-lg bg-white shadow-[0_12px_32px_rgba(0,0,0,0.14),0_2px_6px_rgba(0,0,0,0.06)]"
      style={
        layout
          ? { left: layout.left, bottom: layout.bottom, width: layout.width }
          : { right: 96, bottom: 70, width: TEXT_POPOVER_WIDTH, visibility: "hidden" }
      }
    >
      {/* 말꼬리: 텍스트 아이콘을 가리킨다 */}
      <span
        aria-hidden
        className="absolute -bottom-[6px] h-3 w-3 rotate-45 bg-white"
        style={{ left: layout?.arrowLeft ?? TEXT_POPOVER_WIDTH - 36 }}
      />
      {/* 캔버스가 낮으면 창 안쪽만 세로로 스크롤된다 */}
      <div
        className="flex min-h-0 flex-col gap-2.5 overflow-y-auto overscroll-contain p-4 [scrollbar-width:thin]"
        style={{ maxHeight: layout?.maxHeight }}
      >
        <span className={labelClass}>글꼴</span>
        <div className="relative">
          <button
            type="button"
            onClick={() => setFontOpen((prev) => !prev)}
            aria-expanded={fontOpen}
            className="flex h-[38px] w-full items-center gap-2.5 rounded-[6px] bg-[#F3F3F3] px-2.5 text-[14px] text-[#222222]"
            style={{ fontFamily: currentFont.family }}
          >
            <span>{currentFont.label}</span>
            <svg
              width={10}
              height={6}
              viewBox="0 0 10 6"
              aria-hidden
              className={`ml-auto transition-transform ${fontOpen ? "rotate-180" : ""}`}
            >
              <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth={1.6} />
            </svg>
          </button>
          {fontOpen ? (
            <ul className="absolute inset-x-0 top-[calc(100%+4px)] z-10 m-0 list-none rounded-[6px] bg-white p-1 shadow-[0_10px_24px_rgba(0,0,0,0.16)]">
              {BOARD_TEXT_FONTS.map((font) => {
                const on = font.id === settings.font;
                return (
                  <li key={font.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange({ ...settings, font: font.id });
                        setFontOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-[3px] px-2 py-[7px] text-left text-[14px] text-[#222222] ${
                        on ? "bg-[#F5F53D]" : "hover:bg-[#F0F0F0]"
                      }`}
                      style={{ fontFamily: font.family }}
                    >
                      <span>{font.label}</span>
                      <i aria-hidden className={`ml-auto h-2 w-2 bg-[#222222] ${on ? "opacity-100" : "opacity-0"}`} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <span className={labelClass}>크기</span>
        <div className="grid grid-cols-6 gap-1.5">
          {BOARD_TEXT_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              aria-label={`크기 ${size}`}
              aria-pressed={settings.size === size}
              onClick={() => onChange({ ...settings, size })}
              className={`flex h-8 items-center justify-center rounded-[6px] font-mono text-[12px] text-[#222222] ${
                settings.size === size ? "bg-[#F5F53D] font-semibold" : "bg-[#F3F3F3]"
              }`}
            >
              {size}
            </button>
          ))}
        </div>

        <span className={labelClass}>두께</span>
        <div className="grid grid-cols-4 gap-1.5">
          {BOARD_TEXT_WEIGHTS.map((weight) => (
            <button
              key={weight.value}
              type="button"
              title={weight.label}
              aria-label={`두께 ${weight.label}`}
              aria-pressed={settings.weight === weight.value}
              onClick={() => onChange({ ...settings, weight: weight.value })}
              className={`flex h-8 items-center justify-center rounded-[6px] text-[15px] text-[#222222] ${
                settings.weight === weight.value ? "bg-[#F5F53D]" : "bg-[#F3F3F3]"
              }`}
              style={{ fontFamily: boardTextFontFamily(settings.font), fontWeight: weight.value }}
            >
              가
            </button>
          ))}
        </div>

        <span className={labelClass}>색상</span>
        <BoardColorPicker color={settings.color} onChange={(color) => onChange({ ...settings, color })} />
      </div>
    </div>
  );
}
