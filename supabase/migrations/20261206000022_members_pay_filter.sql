-- 22 · Admin > Utilisateurs : filtre sur la réponse à « Prêt à payer 4,99 €/mois ? »
-- (questionnaire_responses.willing_to_pay) et colonne correspondante dans la liste.
-- p_pay : 'yes' | 'maybe' | 'no' | 'none' (pas de réponse) | null (tous).

drop function if exists public.admin_list_members(text, public.profile_status, uuid, text, boolean, int, int);

create or replace function public.admin_list_members(
  p_search  text default null,
  p_status  public.profile_status default null,
  p_city_id uuid default null,
  p_country text default null,
  p_flagged boolean default false,
  p_limit   int default 50,
  p_offset  int default 0,
  p_pay     text default null
)
returns table (
  id               uuid,
  pseudo           text,
  email            text,
  city             text,
  country_code     text,
  status           public.profile_status,
  points           int,
  referrals        int,
  suspended_points int,
  created_at       timestamptz,
  flags            text[],
  willing_to_pay   text,
  total            bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden';
  end if;
  return query
  with base as (
    select p.id, coalesce(nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''), p.pseudo::text) as pseudo, u.email::text as email, c.name as city, c.country_code::text as country_code,
           p.status, p.created_at,
           coalesce((select sum(e.points) from public.point_events e where e.user_id = p.id and e.status = 'awarded'), 0)::int as points,
           (select count(*) from public.point_events e where e.user_id = p.id and e.kind = 'referral' and e.status = 'awarded')::int as referrals,
           coalesce((select sum(e.points) from public.point_events e where e.user_id = p.id and e.status = 'suspended'), 0)::int as suspended_points,
           public.member_flags(p.id) as flags,
           qr.willing_to_pay
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.cities c on c.id = p.city_id
      left join public.questionnaire_responses qr on qr.user_id = p.id
     where (p_search is null or p.pseudo::text ilike '%' || p_search || '%' or btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%')
       and (p_status is null or p.status = p_status)
       and (p_city_id is null or p.city_id = p_city_id)
       and (p_country is null or c.country_code = upper(p_country))
       and (p_pay is null or (p_pay = 'none' and qr.willing_to_pay is null) or qr.willing_to_pay = p_pay)
  )
  select b.id, b.pseudo, b.email, b.city, b.country_code, b.status, b.points, b.referrals, b.suspended_points,
         b.created_at, b.flags, b.willing_to_pay, count(*) over ()
    from base b
   where not coalesce(p_flagged, false) or b.status = 'suspended' or cardinality(b.flags) > 0
   order by b.created_at desc
   limit least(greatest(p_limit, 1), 200)
  offset greatest(p_offset, 0);
end;
$$;

revoke execute on function public.admin_list_members(text, public.profile_status, uuid, text, boolean, int, int, text) from public, anon;
grant execute on function public.admin_list_members(text, public.profile_status, uuid, text, boolean, int, int, text) to authenticated;
