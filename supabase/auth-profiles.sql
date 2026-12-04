-- IDEAVE 로그인: 회원 프로필(아이디·이름). Supabase SQL editor에서 한 번 실행하세요.
--
-- 계정 자체(비밀번호·소셜 연결)는 Supabase Auth(auth.users)가 보관한다.
-- 여기 profiles는 IDEAVE 아이디(@handle)와 이름만 담고, 아이디는 겹칠 수 없다(unique).
-- 쓰기는 서버 라우트(service-role)만 하고, 로그인한 사람은 자기 행만 읽을 수 있다.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique,
  name text,
  created_at timestamptz not null default now(),
  constraint profiles_handle_format check (handle is null or handle ~ '^[a-z0-9._]{4,20}$')
);

alter table public.profiles enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'Read own profile'
  ) then
    create policy "Read own profile"
      on public.profiles
      for select
      to authenticated
      using (auth.uid() = id);
  end if;
end $$;
