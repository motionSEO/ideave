"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { handleToAuthEmail, normalizeHandle } from "@/shared/lib/ideaveHandle";
import { getSupabaseBrowser } from "@/shared/lib/supabaseBrowser";

export type IdeaveAccount = {
  userId: string;
  handle: string | null;
  name: string | null;
};

export type SocialProvider = "google" | "kakao";

type AuthResult = { ok: true } | { ok: false; message: string };

function displayNameFromSession(session: Session): string | null {
  const meta = session.user.user_metadata ?? {};
  const name = meta.name ?? meta.full_name ?? meta.nickname ?? meta.preferred_username;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

/** IDEAVE 로그인 상태(Supabase Auth)와 아이디·이름(profiles). */
export function useIdeaveAuth() {
  const supabase = getSupabaseBrowser();
  const [session, setSession] = useState<Session | null>(null);
  const [account, setAccount] = useState<IdeaveAccount | null>(null);
  const [ready, setReady] = useState(false);

  const loadAccount = useCallback(
    async (next: Session | null) => {
      if (!supabase || !next) {
        setAccount(null);
        return;
      }
      const { data } = await supabase.from("profiles").select("handle, name").eq("id", next.user.id).maybeSingle();
      setAccount({
        userId: next.user.id,
        handle: typeof data?.handle === "string" ? data.handle : null,
        name: (typeof data?.name === "string" && data.name) || displayNameFromSession(next),
      });
    },
    [supabase],
  );

  useEffect(() => {
    if (!supabase) {
      return;
    }
    let alive = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) {
        return;
      }
      setSession(data.session);
      await loadAccount(data.session);
      if (alive) {
        setReady(true);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      // 콜백 안에서 Supabase를 바로 다시 부르면 잠금이 걸릴 수 있어 한 틱 뒤에 읽는다.
      window.setTimeout(() => {
        if (alive) {
          void loadAccount(next);
        }
      }, 0);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, loadAccount]);

  const signIn = useCallback(
    async (rawHandle: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        return { ok: false, message: "로그인 설정이 아직 연결되지 않았어요" };
      }
      const handle = normalizeHandle(rawHandle);
      const { error } = await supabase.auth.signInWithPassword({ email: handleToAuthEmail(handle), password });
      if (error) {
        return { ok: false, message: "아이디 또는 비밀번호가 맞지 않아요" };
      }
      return { ok: true };
    },
    [supabase],
  );

  const signUp = useCallback(
    async (rawHandle: string, password: string, name: string): Promise<AuthResult> => {
      const handle = normalizeHandle(rawHandle);
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle, password, name }),
      }).catch(() => null);
      if (!response) {
        return { ok: false, message: "연결이 끊겼어요. 다시 시도해 주세요" };
      }
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { message?: string };
        return { ok: false, message: data.message ?? "가입하지 못했어요" };
      }
      return signIn(handle, password);
    },
    [signIn],
  );

  const signInWithProvider = useCallback(
    async (provider: SocialProvider): Promise<AuthResult> => {
      if (!supabase) {
        return { ok: false, message: "로그인 설정이 아직 연결되지 않았어요" };
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/login` },
      });
      return error ? { ok: false, message: "소셜 로그인을 시작하지 못했어요" } : { ok: true };
    },
    [supabase],
  );

  /** 소셜로 처음 들어온 사람이 IDEAVE 아이디를 정한다. */
  const chooseHandle = useCallback(
    async (rawHandle: string, name: string): Promise<AuthResult> => {
      if (!supabase || !session) {
        return { ok: false, message: "로그인이 필요해요" };
      }
      const response = await fetch("/api/auth/handle", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ handle: normalizeHandle(rawHandle), name }),
      }).catch(() => null);
      if (!response) {
        return { ok: false, message: "연결이 끊겼어요. 다시 시도해 주세요" };
      }
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { message?: string };
        return { ok: false, message: data.message ?? "저장하지 못했어요" };
      }
      await loadAccount(session);
      return { ok: true };
    },
    [supabase, session, loadAccount],
  );

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    setAccount(null);
  }, [supabase]);

  return {
    configured: Boolean(supabase),
    ready,
    signedIn: Boolean(session),
    account,
    /** 소셜 로그인 후 아직 아이디를 정하지 않음 */
    needsHandle: Boolean(session && account && !account.handle),
    signIn,
    signUp,
    signInWithProvider,
    chooseHandle,
    signOut,
  };
}

export type IdeaveAuth = ReturnType<typeof useIdeaveAuth>;

/** 아이디 중복 확인(서버). */
export async function checkHandleAvailability(
  rawHandle: string,
): Promise<{ available: boolean; message: string }> {
  const response = await fetch(`/api/auth/check-handle?handle=${encodeURIComponent(normalizeHandle(rawHandle))}`).catch(
    () => null,
  );
  if (!response) {
    return { available: false, message: "연결이 끊겼어요. 다시 확인해 주세요" };
  }
  const data = (await response.json().catch(() => null)) as { available?: boolean; message?: string } | null;
  return { available: Boolean(data?.available), message: data?.message ?? "잠시 후 다시 확인해 주세요" };
}
