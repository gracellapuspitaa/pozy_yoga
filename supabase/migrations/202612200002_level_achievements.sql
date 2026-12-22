begin;

alter table public.user_achievements drop constraint user_achievements_milestone_check;

delete from public.user_achievements
where milestone = 9;

alter table public.user_achievements add constraint user_achievements_milestone_check
  check (milestone in (3, 6, 10));

insert into public.user_achievements (user_id, milestone)
select user_id, 10 from public.pose_completions
group by user_id having count(*) >= 10
on conflict do nothing;

create or replace function public.complete_pose(p_pose_id text)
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
    select account_id, threshold from pg_catalog.unnest(array[3, 6, 10]::smallint[]) as m(threshold)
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

commit;
