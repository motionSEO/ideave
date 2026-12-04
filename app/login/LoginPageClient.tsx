"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AuthScreen } from "@/components/reference-prototype/AuthScreen";
import { useIdeaveAuth } from "@/components/reference-prototype/useIdeaveAuth";

export function LoginPageClient() {
  const router = useRouter();
  const auth = useIdeaveAuth();
  const alreadyDone = auth.signedIn && Boolean(auth.account?.handle);

  // 이미 로그인했고 아이디도 있으면 이 화면에 있을 이유가 없다 → 홈으로
  useEffect(() => {
    if (alreadyDone) {
      router.replace("/");
    }
  }, [alreadyDone, router]);

  return <AuthScreen auth={auth} onDone={() => router.replace("/")} />;
}
