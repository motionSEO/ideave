"use client";

import { useEffect, useRef, useState } from "react";
import { ProfileIconButton } from "@/components/reference-prototype/IdeaveLogo";

// 픽셀 꺾쇠 ⌄ 의 다섯 칸(2px 단위). 메뉴를 열면 각 칸이 위아래로 자리를 바꿔 ⌃ 가 된다.
const CHEVRON_X = [0, 2, 4, 6, 8];
const CHEVRON_Y_CLOSED = [0, 2, 4, 2, 0];
const CHEVRON_Y_OPEN = [4, 2, 0, 2, 4];

function PixelChevron({ open }: { open: boolean }) {
  const ys = open ? CHEVRON_Y_OPEN : CHEVRON_Y_CLOSED;
  return (
    <svg width={14} height={8.4} viewBox="0 0 10 6" fill="#FFFFFF" shapeRendering="crispEdges" aria-hidden>
      {CHEVRON_X.map((x, index) => (
        <rect
          key={x}
          x={x}
          width={2}
          height={2}
          // 픽셀이 한꺼번에 바뀌면 순간 전환처럼 보여서, 한 칸씩 60ms 차이로 미끄러지게 한다
          // (열 때는 왼쪽부터, 닫을 때는 오른쪽부터).
          style={{
            y: ys[index],
            transition: `y 320ms cubic-bezier(0.34, 1.4, 0.64, 1) ${(open ? index : CHEVRON_X.length - 1 - index) * 60}ms`,
          }}
        />
      ))}
    </svg>
  );
}

/** 헤더 오른쪽: 프로필 아이콘 + 픽셀 꺾쇠 드롭다운(만들기). */
type ThemeMode = "light" | "dark";

function readTheme(): ThemeMode {
  if (typeof document === "undefined") {
    return "light";
  }
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function writeTheme(next: ThemeMode) {
  const root = document.documentElement;
  if (next === "dark") {
    root.setAttribute("data-theme", "dark");
  } else {
    root.removeAttribute("data-theme");
  }
  try {
    window.localStorage.setItem("ideave.theme", next);
  } catch {
    // 저장 불가 — 이번 방문 동안만 유지
  }
}

export function ProfileMenu({
  onCreate,
  onOpenProfile,
  profileActive = false,
  signedIn = false,
  accountHandle = null,
  onLogin,
  onLogout,
}: {
  onCreate: () => void;
  /** 프로필 아이콘을 누르면 마이페이지로 간다(로그인 전이면 로그인 창). 메뉴는 옆 꺾쇠로 연다. */
  onOpenProfile: () => void;
  profileActive?: boolean;
  signedIn?: boolean;
  accountHandle?: string | null;
  onLogin: () => void;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  // 화면 모드: <html data-theme>에 반영하고 브라우저에 기억한다(layout의 스크립트가 다음 방문 때 먼저 적용).
  const [theme, setTheme] = useState<ThemeMode>(readTheme);
  const applyTheme = (next: ThemeMode) => {
    setTheme(next);
    writeTheme(next);
  };
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative flex shrink-0 items-center gap-2">
      <ProfileIconButton
        aria-label="마이페이지"
        aria-current={profileActive ? "page" : undefined}
        title="마이페이지"
        onClick={() => {
          setOpen(false);
          if (signedIn) {
            onOpenProfile();
          } else {
            onLogin();
          }
        }}
        className={`outline-offset-2 transition-[outline-color] hover:outline-2 hover:outline-[#F5F53D] ${
          profileActive ? "outline-2 outline-[#F5F53D]" : ""
        }`}
      />
      <button
        type="button"
        aria-label="메뉴"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-8 w-6 items-center justify-center rounded-[4px] transition-colors hover:bg-[#333333]"
      >
        <PixelChevron open={open} />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+8px)] z-[60] w-[232px] rounded-[10px] bg-white p-1.5 font-[family-name:var(--font-pretendard)] shadow-[0_12px_32px_rgba(0,0,0,0.16),0_2px_6px_rgba(0,0,0,0.06)]"
        >
          {signedIn ? (
            <p className="truncate px-2.5 pb-2 pt-1 text-[12px] font-medium text-[#848484]">
              {accountHandle ? `@${accountHandle}` : "로그인됨"}
            </p>
          ) : (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogin();
              }}
              className="mb-1 flex w-full items-center rounded-[6px] px-2.5 py-2 text-left text-[13px] font-semibold text-[#222222] transition-colors hover:bg-[#F3F3F3]"
            >
              로그인 · 가입
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onCreate();
            }}
            className="group/create flex w-full items-center gap-3 rounded-[8px] p-2.5 text-left transition-colors hover:bg-[#F5F53D]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#222222]">
              <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden>
                <path d="M8 2v12M2 8h12" stroke="#FFFFFF" strokeWidth={2} />
              </svg>
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[15px] font-bold leading-tight text-[#222222]">만들기</span>
              <span className="mt-0.5 text-[12px] font-medium leading-tight text-[#848484] group-hover/create:text-[#555555]">
                레퍼런스 업로드
              </span>
            </span>
          </button>
          <div data-menu-divider className="mx-0.5 mb-1 mt-1.5 h-px bg-[#E5E5E5]" />
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <span className="text-[12px] font-medium text-[#848484]">화면 모드</span>
            <div
              className="relative grid w-[100px] grid-cols-2 rounded-[4px] border border-[#E5E5E5] p-0.5"
              role="group"
              aria-label="화면 모드"
            >
              {/* 라임 사각형이 고른 쪽으로 미끄러진다 */}
              <span
                aria-hidden
                className="absolute left-0.5 top-0.5 h-[calc(100%-4px)] w-[calc(50%-2px)] rounded-[2px] bg-[#F5F53D] transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
                style={{ transform: theme === "dark" ? "translateX(100%)" : "none" }}
              />
              {(
                [
                  { id: "light", label: "화이트" },
                  { id: "dark", label: "다크" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={theme === mode.id}
                  onClick={() => applyTheme(mode.id)}
                  className={`relative h-6 rounded-[2px] text-[11px] font-semibold transition-colors ${
                    theme === mode.id ? "text-[#222222]" : "text-[#9A9A9A] hover:text-[#222222]"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
          {signedIn ? (
            <>
              <div data-menu-divider className="mx-0.5 my-1 h-px bg-[#E5E5E5]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center rounded-[6px] px-2.5 py-2 text-left text-[13px] font-medium text-[#848484] transition-colors hover:bg-[#F3F3F3] hover:text-[#222222]"
              >
                로그아웃
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
