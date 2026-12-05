import type { Metadata } from "next";
import "./globals.css";
import "./theme-dark.css";
import { IDEAVE_CURSOR_STYLES } from "../components/reference-prototype/ideaveCursor";
import { Black_Han_Sans, Nanum_Gothic_Coding, Nanum_Pen_Script, Noto_Serif_KR } from "next/font/google";

// 캔버스 텍스트 글꼴(텍스트 설정 창에서 고른다). 쓸 때만 내려받도록 미리 불러오지 않는다.
const boardSerif = Noto_Serif_KR({ subsets: ["latin"], variable: "--font-board-serif", preload: false, display: "swap" });
const boardDisplay = Black_Han_Sans({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-board-display",
  preload: false,
  display: "swap",
});
const boardHand = Nanum_Pen_Script({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-board-hand",
  preload: false,
  display: "swap",
});
const boardMono = Nanum_Gothic_Coding({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-board-mono",
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: "IDEAVE",
  description: "Design reference curation with AI-powered exploration.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`h-full antialiased ${boardSerif.variable} ${boardDisplay.variable} ${boardHand.variable} ${boardMono.variable}`} suppressHydrationWarning>
      <head>
        {/* 저장된 화면 모드를 그리기 전에 적용해 화이트→다크 깜빡임을 막는다 */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('ideave.theme')==='dark'){document.documentElement.dataset.theme='dark'}}catch(e){}",
          }}
        />
        <style dangerouslySetInnerHTML={{ __html: IDEAVE_CURSOR_STYLES }} />
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"
        />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
