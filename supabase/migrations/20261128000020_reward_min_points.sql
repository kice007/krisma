-- =============================================================================
-- KRISMA · Waitlist — 20 : minimum de 500 points pour être récompensé (28/11/2026)
--
-- La liste accepte autant de membres que voulu. À la clôture, sont récompensés
-- les membres qui remplissent les deux conditions :
--   1. être dans le top 2 000 du classement (points, puis date de validation) ;
--   2. avoir au moins 500 points.
-- L'ordre d'inscription ne sert qu'à départager les ex æquo : un membre inscrit
-- après le 2 000e peut entrer dans le top 2 000 grâce à ses points.
-- Si moins de 2 000 membres du top ont 500 points, il y a moins de 2 000 récompensés.
-- =============================================================================

create or replace function public.reward_min_points()
returns int
language sql
immutable
set search_path = ''
as $$ select 500 $$;

-- Seuil affiché et compteurs.
--   cutoff    : points du dernier membre du top (0 tant que le top n'est pas plein)
--   threshold : points à avoir pour être récompensé aujourd'hui = max(500, cutoff)
--   eligible  : membres récompensés si la campagne fermait maintenant
--   in_top    : membres dans le top, avec ou sans 500 points
create or replace function public.get_top_threshold(p_size int default 2000)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with top as (
    select points from public.member_ranking where rank <= p_size
  ), agg as (
    select count(*) as in_top,
           case when count(*) >= p_size then coalesce(min(points), 0) else 0 end as cutoff,
           count(*) filter (where points >= public.reward_min_points()) as eligible
    from top
  )
  select jsonb_build_object(
    'threshold',  greatest(public.reward_min_points(), a.cutoff),
    'cutoff',     a.cutoff,
    'min_points', public.reward_min_points(),
    'size',       p_size,
    'eligible',   a.eligible,
    'in_top',     a.in_top,
    'members',    (select count(*) from public.member_totals)
  )
  from agg a;
$$;

-- Export final : uniquement les récompensés (top 2 000 ET au moins 500 points)
create or replace function public.admin_export_ranking(p_size int default 2000)
returns table (rank bigint, pseudo text, email text, city text, country text, points int, referrals int, shops int, verified_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  perform public.log_admin_action('export_ranking', 'profiles', '',
    jsonb_build_object('size', p_size, 'min_points', public.reward_min_points()));
  return query
  select r.rank, r.pseudo, u.email::text, c.name, c.country_name, r.points, r.referrals, r.shops, r.verified_at
    from public.member_ranking r
    join auth.users u on u.id = r.id
    left join public.cities c on c.id = r.city_id
   where r.rank <= p_size
     and r.points >= public.reward_min_points()
   order by r.rank;
end;
$$;

-- Droits (règle du README : révoquer avant d'accorder)
revoke execute on function public.reward_min_points() from public, anon, authenticated;
revoke execute on function public.get_top_threshold(int) from public;
grant execute on function public.get_top_threshold(int) to anon, authenticated;
revoke execute on function public.admin_export_ranking(int) from public, anon;
grant execute on function public.admin_export_ranking(int) to authenticated;
