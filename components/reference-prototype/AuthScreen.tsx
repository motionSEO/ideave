"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { IdeaveLogo } from "@/components/reference-prototype/IdeaveLogo";
import {
  handleRuleError,
  normalizeHandle,
  PASSWORD_RULE_MESSAGE,
  passwordRuleError,
} from "@/shared/lib/ideaveHandle";
import {
  checkHandleAvailability,
  type IdeaveAuth,
} from "@/components/reference-prototype/useIdeaveAuth";

/** 로그인 · 가입 · (소셜로 처음 들어왔을 때) 아이디 정하기 — 시안 L-1, /login 전용 화면 */
export type AuthMode = "login" | "signup" | "handle";

type HandleCheck =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "ok"; handle: string; message: string }
  | { state: "bad"; message: string };

const FONT = "font-[family-name:var(--font-pretendard)]";
const LABEL_CLASS = "mb-1.5 block text-[13px] font-semibold text-[#222222]";
const INPUT_CLASS =
  "h-11 w-full min-w-0 rounded-lg bg-[#F0F0F0] px-3.5 text-[14px] font-medium text-[#222222] outline-none placeholder:text-[#A5A5A5] focus:shadow-[inset_0_0_0_1.5px_#222222]";
const PRIMARY_CLASS =
  "mt-5 flex h-12 w-full items-center justify-center rounded-lg bg-[#222222] text-[15px] font-bold text-white transition-colors hover:bg-black active:scale-[0.985] disabled:cursor-not-allowed disabled:bg-[#E5E5E5] disabled:text-[#A5A5A5] disabled:active:scale-100";
const SOCIAL_BASE =
  "flex h-12 w-12 items-center justify-center rounded-full transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:hover:translate-y-0";

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <path d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" fill="#4285F4" />
      <path d="M9 18c2.4 0 4.5-.8 5.9-2.2L12 13.6c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H1v2.3A9 9 0 0 0 9 18z" fill="#34A853" />
      <path d="M4 10.7a5.4 5.4 0 0 1 0-3.4V5H1a9 9 0 0 0 0 8l3-2.3z" fill="#FBBC05" />
      <path d="M9 3.6c1.3 0 2.5.5 3.4 1.3L15 2.4A9 9 0 0 0 1 5l3 2.3c.7-2.1 2.7-3.7 5-3.7z" fill="#EA4335" />
    </svg>
  );
}

function KakaoMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <path
        d="M9 1.5C4.6 1.5 1 4.3 1 7.8c0 2.2 1.5 4.2 3.7 5.3l-.9 3.4c-.1.3.2.5.5.3l4-2.7h.7c4.4 0 8-2.8 8-6.3S13.4 1.5 9 1.5z"
        fill="#000"
      />
    </svg>
  );
}

function NaverMark() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden>
      <path d="M10.8 8.6 5 0H0v16h5.2V7.4L11 16h5V0h-5.2z" fill="#fff" />
    </svg>
  );
}

/** 왼쪽 패널 카드 높이 — 렌더마다 같아야 해서 고정값. 4줄 × 6장, 반복 재생을 위해 두 번 그린다. */
const COLLAGE_COLUMNS = [
  [100, 140, 85, 120, 70, 100],
  [85, 120, 140, 70, 100, 85],
  [120, 70, 100, 140, 85, 120],
  [140, 100, 70, 85, 120, 100],
];

/** 시안 T-1 · 정방향 레퍼런스 카드 콜라주가 위아래로 흐르고, 그 위에 로고와 문구 */
function CollagePanel() {
  return (
    <aside className="relative hidden w-[440px] shrink-0 flex-col overflow-hidden bg-[#0E0E0E] p-10 text-white md:flex">
      <div className="absolute inset-x-[-20px] inset-y-[-40px] grid grid-cols-4 gap-3.5" aria-hidden>
        {COLLAGE_COLUMNS.map((heights, column) => (
          <div key={column} className="auth-collage-col flex flex-col gap-3.5">
            {[...heights, ...heights].map((height, index) => (
              <span
                key={index}
                className={`block shrink-0 rounded-lg ${
                  index % 3 === 2
                    ? "bg-[linear-gradient(160deg,#777777,#4A4A4A)]"
                    : "bg-[linear-gradient(160deg,#5A5A5A,#3A3A3A)]"
                }`}
                style={{ height }}
              />
            ))}
          </div>
        ))}
      </div>
      <div
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(14,14,14,0.45),rgba(14,14,14,0.6)_45%,rgba(14,14,14,0.97)_72%)]"
        aria-hidden
      />
      <div className="relative z-10">
        <IdeaveLogo theme="dark" />
      </div>
      <div className="relative z-10 mt-auto">
        <h2 className="text-[36px] font-extrabold leading-[1.3] tracking-[-0.02em]">
          저마다의
          <br />
          이데아를 향하여
        </h2>
        <p className="mt-3.5 text-[15px] tracking-[0.02em] text-[#BDBDBD]">Weave your idea</p>
      </div>
    </aside>
  );
}

function Message({ tone, children }: { tone: "ok" | "bad" | "hint"; children: ReactNode }) {
  const color = tone === "ok" ? "text-[#1F7A3A]" : tone === "bad" ? "text-[#E5484D]" : "text-[#848484]";
  return <p className={`mt-1.5 flex items-center gap-1.5 text-[12px] ${color}`}>{children}</p>;
}

function HandleField({
  value,
  onChange,
  check,
  onCheck,
}: {
  value: string;
  onChange: (next: string) => void;
  check: HandleCheck;
  onCheck: () => void;
}) {
  const ok = check.state === "ok" && check.handle === normalizeHandle(value);
  const bad = check.state === "bad";
  return (
    <div className="mb-3.5">
      <label htmlFor="auth-handle" className={LABEL_CLASS}>
        아이디
      </label>
      <div className="flex gap-2">
        <div
          className={`flex h-11 min-w-0 flex-1 items-center gap-1 rounded-lg bg-[#F0F0F0] pl-3.5 ${
            ok ? "shadow-[inset_0_0_0_1.5px_#222222]" : bad ? "shadow-[inset_0_0_0_1.5px_#E5484D]" : ""
          }`}
        >
          <span className="text-[14px] text-[#A5A5A5]">@</span>
          <input
            id="auth-handle"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="영문 소문자·숫자 4~20자"
            className="h-full min-w-0 flex-1 bg-transparent pr-3 text-[14px] font-medium text-[#222222] outline-none placeholder:text-[#A5A5A5]"
          />
        </div>
        <button
          type="button"
          onClick={onCheck}
          disabled={ok || check.state === "checking" || !value.trim()}
          className="flex h-11 shrink-0 items-center whitespace-nowrap rounded-lg bg-[#222222] px-3.5 text-[13px] font-semibold text-white disabled:bg-[#E5E5E5] disabled:text-[#A5A5A5]"
        >
          {check.state === "checking" ? (
            <span className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-[#CCCCCC] border-t-[#222222]" />
          ) : ok ? (
            "확인 완료"
          ) : (
            "중복 확인"
          )}
        </button>
      </div>
      {check.state === "checking" ? (
        <Message tone="hint">확인하고 있어요…</Message>
      ) : ok ? (
        <Message tone="ok">
          <svg width="12" height="12" aria-hidden>
            <path d="M2 6.5l2.5 2.5L10 3.5" stroke="currentColor" strokeWidth="1.6" fill="none" />
          </svg>
          {check.message}
        </Message>
      ) : bad ? (
        <Message tone="bad">{check.message}</Message>
      ) : value.trim() ? (
        <Message tone="hint">중복 확인을 눌러 주세요</Message>
      ) : null}
    </div>
  );
}

export function AuthScreen({ auth, onDone }: { auth: IdeaveAuth; onDone: () => void }) {
  const [chosenMode, setMode] = useState<"login" | "signup">("login");
  // 소셜로 처음 들어와 아직 아이디가 없으면 무조건 아이디 정하기 단계
  const mode: AuthMode = auth.needsHandle ? "handle" : chosenMode;
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  const [name, setName] = useState("");
  const [check, setCheck] = useState<HandleCheck>({ state: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 중복 확인 응답이 왔을 때 그 사이 아이디를 바꿨는지 보려고 최신 입력값을 들고 있는다.
  const latestHandleRef = useRef("");

  // 아이디 정하기 단계로 바뀌면 소셜 계정 이름을 미리 채운다(렌더 중 조정).
  const [prevNeedsHandle, setPrevNeedsHandle] = useState(auth.needsHandle);
  if (prevNeedsHandle !== auth.needsHandle) {
    setPrevNeedsHandle(auth.needsHandle);
    if (auth.needsHandle && !name) {
      setName(auth.account?.name ?? "");
    }
  }

  const switchMode = (next: "login" | "signup") => {
    setMode(next);
    setPassword("");
    setPasswordAgain("");
    setCheck({ state: "idle" });
    setError(null);
  };

  const changeHandle = (next: string) => {
    latestHandleRef.current = next;
    setHandle(next);
    // 글자를 바꾸면 확인이 풀린다(다시 확인해야 함)
    if (check.state !== "idle") {
      setCheck({ state: "idle" });
    }
  };

  const runCheck = async () => {
    const normalized = normalizeHandle(handle);
    const ruleError = handleRuleError(normalized);
    if (ruleError) {
      setCheck({ state: "bad", message: ruleError });
      return;
    }
    setCheck({ state: "checking" });
    const result = await checkHandleAvailability(normalized);
    // 확인하는 동안 글자를 바꿨으면 이 결과는 버린다
    if (normalizeHandle(latestHandleRef.current) !== normalized) {
      return;
    }
    setCheck(
      result.available
        ? { state: "ok", handle: normalized, message: result.message }
        : { state: "bad", message: result.message },
    );
  };

  const handleChecked = check.state === "ok" && check.handle === normalizeHandle(handle);
  const passwordProblem = password ? passwordRuleError(password) : null;
  const passwordMismatch = Boolean(passwordAgain) && password !== passwordAgain;
  const canSignUp =
    handleChecked && !passwordProblem && Boolean(password) && password === passwordAgain && Boolean(name.trim());
  const canLogin = Boolean(handle.trim()) && Boolean(password);
  const canChooseHandle = handleChecked;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const result =
      mode === "login"
        ? await auth.signIn(handle, password)
        : mode === "signup"
          ? await auth.signUp(handle, password, name.trim())
          : await auth.chooseHandle(handle, name.trim());
    setBusy(false);
    if (result.ok) {
      // 가입·로그인은 끝나면 홈으로. 아이디 정하기를 마친 소셜 사용자도 마찬가지.
      onDone();
      return;
    }
    setError(result.message);
    if (/아이디/.test(result.message) && mode !== "login") {
      setCheck({ state: "bad", message: result.message });
    }
  };

  // 간편 로그인은 버튼만 두고 아직 연결하지 않았다. 누르면 안내만 띄운다.
  const [socialNotice, setSocialNotice] = useState(false);
  const social = () => {
    setError(null);
    setSocialNotice(true);
  };

  const title = mode === "login" ? "로그인" : mode === "signup" ? "가입하기" : "아이디 정하기";

  return (
    <div className={`flex min-h-screen flex-col bg-[#F3F3F3] text-[#222222] ${FONT}`}>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="flex min-h-[620px] w-[960px] max-w-full overflow-hidden rounded-lg border border-[#EAEAEA] bg-white">
      <CollagePanel />
      <form
        onSubmit={submit}
        aria-label={title}
        className="flex min-w-0 flex-1 flex-col justify-center px-6 py-10 sm:px-16"
      >
        <div className="mb-8 md:hidden">
          <IdeaveLogo theme="light" />
        </div>
        <h1 className={`text-[22px] font-bold ${mode === "handle" ? "mb-1.5" : "mb-[22px]"}`}>{title}</h1>
        {mode === "handle" ? (
          <p className="mb-[22px] text-[13px] text-[#848484]">IDEAVE에서 쓸 아이디를 정해 주세요</p>
        ) : null}

        {!auth.configured ? (
          <p className="mb-4 rounded-lg bg-[#F0F0F0] px-3.5 py-3 text-[12px] text-[#555555]">
            로그인 설정이 아직 연결되지 않았어요.
          </p>
        ) : null}

        {mode === "login" ? (
          <>
            <div className="mb-3.5">
              <label htmlFor="auth-login-id" className={LABEL_CLASS}>
                아이디
              </label>
              <input
                id="auth-login-id"
                value={handle}
                onChange={(event) => setHandle(event.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="아이디 입력"
                className={INPUT_CLASS}
              />
            </div>
            <div className="mb-3.5">
              <label htmlFor="auth-login-pw" className={LABEL_CLASS}>
                비밀번호
              </label>
              <input
                id="auth-login-pw"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="비밀번호 입력"
                className={INPUT_CLASS}
              />
            </div>
          </>
        ) : (
          <HandleField value={handle} onChange={changeHandle} check={check} onCheck={() => void runCheck()} />
        )}

        {mode === "signup" ? (
          <>
            <div className="mb-3.5">
              <label htmlFor="auth-pw" className={LABEL_CLASS}>
                비밀번호
              </label>
              <input
                id="auth-pw"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                className={`${INPUT_CLASS} ${passwordProblem ? "shadow-[inset_0_0_0_1.5px_#E5484D]" : ""}`}
              />
              <Message tone={passwordProblem ? "bad" : "hint"}>{PASSWORD_RULE_MESSAGE}</Message>
            </div>
            <div className="mb-3.5">
              <label htmlFor="auth-pw2" className={LABEL_CLASS}>
                비밀번호 확인
              </label>
              <input
                id="auth-pw2"
                type="password"
                value={passwordAgain}
                onChange={(event) => setPasswordAgain(event.target.value)}
                autoComplete="new-password"
                className={`${INPUT_CLASS} ${passwordMismatch ? "shadow-[inset_0_0_0_1.5px_#E5484D]" : ""}`}
              />
              {passwordMismatch ? <Message tone="bad">비밀번호가 서로 달라요</Message> : null}
            </div>
          </>
        ) : null}

        {mode !== "login" ? (
          <div className="mb-3.5">
            <label htmlFor="auth-name" className={LABEL_CLASS}>
              이름
            </label>
            <input
              id="auth-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              maxLength={40}
              placeholder="마이페이지에 보일 이름"
              className={INPUT_CLASS}
            />
          </div>
        ) : null}

        {error ? <Message tone="bad">{error}</Message> : null}

        <button
          type="submit"
          disabled={busy || (mode === "login" ? !canLogin : mode === "signup" ? !canSignUp : !canChooseHandle)}
          className={PRIMARY_CLASS}
        >
          {busy ? "잠시만요…" : mode === "login" ? "로그인" : mode === "signup" ? "가입하기" : "이 아이디로 시작하기"}
        </button>

        {mode !== "handle" ? (
          <>
            <div className="mb-4 mt-6 flex items-center gap-2.5 text-[12px] text-[#848484] before:h-px before:flex-1 before:bg-[#E5E5E5] after:h-px after:flex-1 after:bg-[#E5E5E5]">
              {mode === "login" ? "간편 로그인" : "간편 가입"}
            </div>
            <div className="flex justify-center gap-3.5">
              <button
                type="button"
                onClick={social}
                aria-label="Google로 계속하기"
                title="Google"
                className={`${SOCIAL_BASE} border border-[#DADCE0] bg-white`}
              >
                <GoogleMark />
              </button>
              <button
                type="button"
                onClick={social}
                aria-label="카카오로 계속하기"
                title="카카오"
                className={`${SOCIAL_BASE} bg-[#FEE500]`}
              >
                <KakaoMark />
              </button>
              <button
                type="button"
                onClick={social}
                aria-label="네이버로 계속하기"
                title="네이버"
                className={`${SOCIAL_BASE} bg-[#03C75A]`}
              >
                <NaverMark />
              </button>
            </div>
            {socialNotice ? (
              <p className="mt-3 text-center text-[12px] text-[#848484]">간편 로그인은 준비 중이에요. 아이디로 {mode === "login" ? "로그인" : "가입"}해 주세요.</p>
            ) : null}
            <p className="mt-[22px] text-center text-[13px] text-[#848484]">
              {mode === "login" ? "아직 계정이 없나요? " : "이미 계정이 있나요? "}
              <button
                type="button"
                onClick={() => switchMode(mode === "login" ? "signup" : "login")}
                className="font-semibold text-[#222222] underline underline-offset-[3px]"
              >
                {mode === "login" ? "IDEAVE 가입하기" : "로그인"}
              </button>
            </p>
          </>
        ) : null}
      </form>
      </div>
      </main>
    </div>
  );
}
