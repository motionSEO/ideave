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
