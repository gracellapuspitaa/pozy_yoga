create table public.pose_catalog (
  id text primary key,
  position smallint not null unique check (position > 0)
);

insert into public.pose_catalog (id, position) values
  ('tadasana', 1), ('vajrasana', 2), ('bhujangasana', 3),
  ('marjariasana', 4), ('ardhakati-chakrasana', 5), ('kati-chakrasana', 6),
  ('parvatasana', 7), ('anantasana', 8), ('viparita-karani', 9), ('sarvangasana', 10);

create table public.pose_completions (
  user_id uuid not null references auth.users (id) on delete cascade,
  pose_id text not null references public.pose_catalog (id),
  completed_at timestamptz not null default now(),
  primary key (user_id, pose_id)
);

create table public.user_achievements (
  user_id uuid not null references auth.users (id) on delete cascade,
  milestone smallint not null check (milestone in (3, 6, 9)),
  earned_at timestamptz not null default now(),
  primary key (user_id, milestone)
);

alter table public.pose_catalog enable row level security;
alter table public.pose_completions enable row level security;
alter table public.user_achievements enable row level security;
revoke all on public.pose_catalog, public.pose_completions, public.user_achievements from anon, authenticated;
grant select on public.pose_completions, public.user_achievements to authenticated;
create policy read_own_completions on public.pose_completions for select to authenticated using ((select auth.uid()) = user_id);
create policy read_own_achievements on public.user_achievements for select to authenticated using ((select auth.uid()) = user_id);

create function public.complete_pose(p_pose_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
  target_position smallint;
  total integer;
  awarded smallint[];
begin
  if account_id is null then
    raise exception 'Sesi login diperlukan.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));
  select pose.position into target_position from public.pose_catalog pose where pose.id = p_pose_id;
  if not found then
    raise exception 'Pose belum tersedia.';
  end if;
  if exists (
    select 1 from public.pose_catalog pose
    where pose.position < target_position and not exists (
      select 1 from public.pose_completions completion
      where completion.user_id = account_id and completion.pose_id = pose.id
    )
  ) then
    raise exception 'Selesaikan pose sebelumnya terlebih dahulu.';
  end if;
  insert into public.pose_completions (user_id, pose_id)
    values (account_id, p_pose_id) on conflict do nothing;
  select count(*) into total from public.pose_completions where user_id = account_id;
  with inserted as (
    insert into public.user_achievements (user_id, milestone)
    select account_id, threshold from pg_catalog.unnest(array[3, 6, 9]::smallint[]) as m(threshold)
    where threshold <= total on conflict do nothing
    returning milestone
  )
  select coalesce(array_agg(milestone order by milestone), '{}'::smallint[]) into awarded from inserted;
  return pg_catalog.jsonb_build_object(
    'completed', coalesce((select jsonb_agg(c.pose_id order by p.position)
      from public.pose_completions c join public.pose_catalog p on p.id = c.pose_id
      where c.user_id = account_id), '[]'::jsonb),
    'earned', coalesce((select jsonb_agg(a.milestone order by a.milestone)
      from public.user_achievements a where a.user_id = account_id), '[]'::jsonb),
    'newlyEarned', pg_catalog.to_jsonb(awarded)
  );
end;
$$;
revoke all on function public.complete_pose(text) from public, anon, authenticated;
grant execute on function public.complete_pose(text) to authenticated;
