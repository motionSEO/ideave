import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 브라우저의 로그인(Supabase Auth)에 쓰는 공개 값만 넘긴다. anon 키는 공개용 키라 브라우저에 실려도 된다.
  // service-role 키는 절대 여기에 넣지 않는다(서버 라우트에서만 쓴다).
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? "",
  },
};

export default nextConfig;
