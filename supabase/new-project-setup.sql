-- 새 Supabase 프로젝트 한 번에 준비하기 (2026-12-04)
-- SQL Editor에 이 파일 전체를 붙여 넣고 Run 한 번. 여러 번 실행해도 안전해요(이미 있으면 건너뜀).
-- 순서: 이미지 표·저장소(setup) → 비슷한 이미지 검색(embedding-vector) → 공개 쓰기 막기(harden) → 회원 프로필(auth-profiles) → 프로젝트 캔버스(project-canvases)


-- ================= setup.sql =================
-- Run this in Supabase SQL editor once.
--
-- 임베딩·pgvector(RPC) 검색은 embedding-vector.sql 도 같은 방식으로 실행하세요.

create extension if not exists "pgcrypto";

create table if not exists public.images (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  tags jsonb not null default '[]'::jsonb,
  file_hash text,
  created_at timestamptz not null default now()
);

create unique index if not exists images_file_hash_unique
  on public.images (file_hash)
  where file_hash is not null;

alter table public.images enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'images' and policyname = 'Allow anon select images'
  ) then
    create policy "Allow anon select images"
      on public.images
      for select
      to anon
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'images' and policyname = 'Allow anon insert images'
  ) then
    create policy "Allow anon insert images"
      on public.images
      for insert
      to anon
      with check (true);
  end if;
end $$;

insert into storage.buckets (id, name, public)
values ('images', 'images', true)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Allow anon upload images bucket'
  ) then
    create policy "Allow anon upload images bucket"
      on storage.objects
      for insert
      to anon
      with check (bucket_id = 'images');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Allow anon read images bucket'
  ) then
    create policy "Allow anon read images bucket"
      on storage.objects
      for select
      to anon
      using (bucket_id = 'images');
  end if;
end $$;


-- ================= embedding-vector.sql =================
-- pgvector + images.embedding + 코사인 유사도 검색 RPC
-- 기존 프로젝트에 setup.sql 실행 후, Supabase SQL Editor에서 이 파일도 실행하세요.
--
-- 42883 operator does not exist (vector <=> vector) 는 보통
-- SECURITY DEFINER 함수의 search_path 에서 extensions 가 빠져서 pgvector 연산자를 못 찾을 때 발생합니다.
-- Supabase는 vector 확장을 보통 schema "extensions" 에 둡니다.

create extension if not exists vector with schema extensions;

alter table public.images
  add column if not exists embedding vector(1536);

comment on column public.images.embedding is 'OpenAI text-embedding-3-small (1536 dims), 태그 등 텍스트 요약 임베딩';

-- 행이 쌓인 뒤 인덱스 권장
-- create index concurrently if not exists images_embedding_ivfflat_idx
--   on public.images using ivfflat (embedding vector_cosine_ops)
--   with (lists = 50);
-- create index concurrently if not exists images_embedding_hnsw_idx
--   on public.images using hnsw (embedding vector_cosine_ops);

create or replace function public.match_images_by_embedding (
  query_embedding vector(1536),
  match_count int default 30
)
returns table (
  id uuid,
  image_url text,
  tags jsonb,
  created_at timestamptz,
  similarity double precision
)
language sql
stable
security definer
set search_path = public, extensions, pg_catalog
as $$
  select
    i.id,
    i.image_url,
    i.tags,
    i.created_at,
    (1 - (i.embedding <=> query_embedding))::double precision as similarity
  from public.images i
  where i.embedding is not null
  order by i.embedding <=> query_embedding
  limit greatest(1, least(match_count, 200));
$$;

grant execute on function public.match_images_by_embedding(vector, int) to anon, authenticated;
grant execute on function public.match_images_by_embedding(vector, int) to service_role;

-- 선택한 행의 embedding 기준 최근접 코사인 이웃 (자기 자신 제외).
-- 참조 행에 embedding 이 없거나 없는 id 면 결과 0건.
create or replace function public.match_images_similar_to_reference (
  reference_id uuid,
  match_count int default 20
)
returns table (
  id uuid,
  image_url text,
  tags jsonb,
  created_at timestamptz,
  similarity double precision
)
language sql
stable
security definer
set search_path = public, extensions, pg_catalog
as $$
  with ref as (
    select i.embedding as emb
    from public.images i
    where i.id = reference_id
      and i.embedding is not null
  )
  select
    i.id,
    i.image_url,
    i.tags,
    i.created_at,
    (1 - (i.embedding <=> ref.emb))::double precision as similarity
  from public.images i
  cross join ref
  where i.id <> reference_id
    and i.embedding is not null
  order by i.embedding <=> ref.emb
  limit greatest(1, least(match_count, 100));
$$;

grant execute on function public.match_images_similar_to_reference(uuid, int) to anon, authenticated;
grant execute on function public.match_images_similar_to_reference(uuid, int) to service_role;


-- ================= harden-public-write.sql =================
-- ⚠️ 아직 실행하지 않은 제안 스크립트입니다. 검토 후 Supabase SQL Editor 에서 직접 실행하세요.
--
-- 목적: anon 키(공개 키)만 있으면 누구나 images 테이블에 행을 넣고
--       images 버킷에 파일을 올릴 수 있는 상태를 막는다.
--
-- 전제: 서버(.env.local)에 SUPABASE_SERVICE_ROLE_KEY 가 설정되어 있어야 한다.
--       /api/upload, /api/sync-storage, /api/backfill-* 는 service-role 키로 쓰므로
--       RLS 정책과 무관하게 계속 동작한다.
--
-- 유지되는 것: anon SELECT(목록·검색), 공개 버킷 읽기(이미지 URL 표시) — 화면 기능 영향 없음.
-- 데이터 삭제 없음.

begin;

-- 1) images 테이블: anon INSERT 제거 (SELECT 정책은 유지)
drop policy if exists "Allow anon insert images" on public.images;

-- 2) storage: anon 업로드 제거 (공개 읽기 정책은 유지)
drop policy if exists "Allow anon upload images bucket" on storage.objects;

-- 3) 버킷 자체 제한: 10MB, 래스터 이미지 형식만 (SVG 차단)
update storage.buckets
set
  file_size_limit = 10485760,
  allowed_mime_types = array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'image/avif', 'image/bmp', 'image/heic', 'image/heif'
  ]
where id = 'images';

commit;

-- (선택) 혹시 수동으로 추가한 anon UPDATE / DELETE 정책이 있다면 확인 후 제거:
-- select policyname, cmd, roles from pg_policies
--   where (schemaname = 'public' and tablename = 'images')
--      or (schemaname = 'storage' and tablename = 'objects');
-- drop policy if exists "Allow anon update images embeddings" on public.images;

-- 되돌리기(롤백)가 필요하면 supabase/setup.sql 의 해당 create policy 블록을 다시 실행하면 된다.


-- ================= auth-profiles.sql =================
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

-- ================= project-canvases.sql =================
-- IDEAVE 프로젝트 캔버스(계정 저장). Supabase SQL editor에서 한 번 실행하세요.
--
-- 등록한 프로젝트의 이름·목표와 그때 만든 캔버스(카드·펜 선)를 로그인 계정에 보관한다.
-- 다른 기기·브라우저에서 로그인해도 마이페이지 '프로젝트'에서 같은 캔버스를 다시 열 수 있다.
-- 로그인한 사람은 자기 행만 읽고·쓰고·지울 수 있다(row level security).

create table if not exists public.project_canvases (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  goal text not null default '',
  board jsonb not null default '[]'::jsonb,
  strokes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint project_canvases_id_length check (char_length(id) between 1 and 64),
  constraint project_canvases_name_length check (char_length(name) between 1 and 200),
  constraint project_canvases_goal_length check (char_length(goal) <= 1000),
  -- 캔버스 하나가 지나치게 커지지 않게(이미지는 주소만 담으므로 넉넉하다)
  constraint project_canvases_board_size check (pg_column_size(board) <= 2000000),
  constraint project_canvases_strokes_size check (pg_column_size(strokes) <= 2000000)
);

create index if not exists project_canvases_user_updated
  on public.project_canvases (user_id, updated_at desc);

alter table public.project_canvases enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'project_canvases' and policyname = 'Read own project canvases'
  ) then
    create policy "Read own project canvases"
      on public.project_canvases for select to authenticated
      using (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'project_canvases' and policyname = 'Insert own project canvases'
  ) then
    create policy "Insert own project canvases"
      on public.project_canvases for insert to authenticated
      with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'project_canvases' and policyname = 'Update own project canvases'
  ) then
    create policy "Update own project canvases"
      on public.project_canvases for update to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'project_canvases' and policyname = 'Delete own project canvases'
  ) then
    create policy "Delete own project canvases"
      on public.project_canvases for delete to authenticated
      using (auth.uid() = user_id);
  end if;
end $$;
