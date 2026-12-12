-- =============================================================================
-- KRISMA · Waitlist — 26 : campagne V3.0 (KRISMA_Spec_Dev_Waitlist_V3.pdf, détails
-- dans _V2.pdf, 12/12/2026). Remplace les règles de groupes de la migration 24.
--
-- 1. Plus de groupes. Tout membre validé (numéroté) gagne des points et est classé.
--    Le numéro d'inscription reste en base (compteur des 20 000, identifiant
--    technique), mais il ne donne plus aucun avantage et n'est plus affiché.
--    Le compte témoin et les données de test (sans numéro) restent hors classement.
-- 2. Récompenses au rang FINAL, sans cumul :
--    - 3 mois pour chaque membre validé non disqualifié ;
--    - rang ≤ 2 000 et au moins 500 pts : mois du palier (24 à 6) ;
--    - sinon, rang ≤ 10 000 (bonus_size) : 1 mois par tranche de 3 parrainages
--      validés, 3 mois au plus ;
--    - sinon : rien de plus.
--    Tous les rangs bougent jusqu'à la clôture : on peut entrer dans le Top 10 000
--    ou en sortir, gagner ou perdre un palier.
-- 3. Égalité de points (jamais par ancienneté) : parrainages validés, puis
--    commerces validés, puis votes valides, puis tirage au sort reproductible
--    (md5 de la graine campaign_settings.tiebreak_seed et de l'identifiant).
--    Un tirage public pourra remplacer la graine à la clôture.
-- 4. campaign_settings.priority_size devient bonus_size (10 000 membres
--    au plus peuvent recevoir un bonus). Plus d'état 2 sur la page publique.
-- =============================================================================

alter table public.campaign_settings rename column priority_size to bonus_size;
alter table public.campaign_settings rename constraint priority_within_capacity to bonus_within_capacity;
alter table public.campaign_settings
  add column if not exists tiebreak_seed text not null default md5(random()::text || clock_timestamp()::text);

-- Taille du Top 2 000 (bornée par la grille des paliers)
create or replace function public.campaign_top_size()
returns int
language sql
immutable
set search_path = ''
as $$ select 2000 $$;

-- -----------------------------------------------------------------------------
-- Points : tout membre numéroté, tant que la campagne est ouverte
-- -----------------------------------------------------------------------------
create or replace function public.point_events_apply_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pts int;
begin
  if (select status from public.campaign_settings) <> 'open' then
    return null;
  end if;
  if (select signup_number from public.profiles where id = new.user_id) is null then
    return null;
  end if;
  select points into v_pts from public.points_config where kind = new.kind;
  if found then
    new.points := v_pts;
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Validation d'une inscription : numéro (technique), points, e-mails
-- -----------------------------------------------------------------------------
create or replace function public.finalize_registration(p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile    public.profiles;
  v_confirmed  timestamptz;
  v_camp       public.campaign_settings;
  v_number     int;
  v_signup_pts int;
  v_referrer   public.profiles;
  v_status     public.point_status;
  v_ref_pts    int;
  v_ref_status public.point_status;
begin
  select * into v_profile from public.profiles where id = p_user for update;
  if not found or v_profile.status <> 'questionnaire_done' then
    return false;
  end if;

  select email_confirmed_at into v_confirmed from auth.users where id = p_user;
  if v_confirmed is null then
    return false;
  end if;

  -- Verrou : une seule place attribuée à la fois (jamais plus de capacity)
  select * into v_camp from public.campaign_settings for update;
  if v_camp.status <> 'open' or v_camp.last_number >= v_camp.capacity then
    return false;
  end if;
  v_number := v_camp.last_number + 1;
  update public.campaign_settings set last_number = v_number;

  update public.profiles
     set status = 'verified', verified_at = now(), signup_number = v_number
   where id = p_user;

  insert into public.point_events (user_id, kind, source_id, points, status, awarded_at)
  values (p_user, 'signup', p_user, 0, 'awarded', now())
  on conflict (kind, source_id) do nothing
  returning points into v_signup_pts;

  insert into public.email_outbox (user_id, template, payload)
  values (p_user, 'welcome', jsonb_build_object(
    'points', coalesce(v_signup_pts, 0), 'pseudo', v_profile.pseudo::text));

  if v_profile.referred_by is not null then
    select * into v_referrer from public.profiles where id = v_profile.referred_by;
    if found and v_referrer.status = 'verified' then
      v_status := case
        when public.referral_is_suspicious(v_referrer.id, p_user) then 'suspended'
        else 'awarded'
      end;

      insert into public.point_events (user_id, kind, source_id, points, status, awarded_at, reason)
      values (
        v_referrer.id, 'referral', p_user, 0, v_status,
        case when v_status = 'awarded' then now() end,
        case when v_status = 'suspended' then 'Contrôle anti-fraude automatique' end
      )
      on conflict (kind, source_id) do nothing
      returning points, status into v_ref_pts, v_ref_status;

      if v_ref_status = 'awarded' then
        insert into public.email_outbox (user_id, template, payload)
        values (v_referrer.id, 'referral_awarded',
                jsonb_build_object('points', v_ref_pts, 'referee', v_profile.pseudo::text));
      end if;
    end if;
  end if;

  -- 20 000e inscription validée : la campagne se ferme
  if v_number >= v_camp.capacity then
    update public.campaign_settings set status = 'closed', closed_at = now();
  end if;

  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- Totaux et classement de tous les membres numérotés, nouvelle règle d'égalité
-- (colonnes ajoutées à la fin pour garder les vues compatibles)
-- -----------------------------------------------------------------------------
create or replace view public.member_totals as
select
  p.id,
  p.pseudo::text as pseudo,
  p.city_id,
  p.verified_at,
  coalesce(sum(e.points) filter (where e.status = 'awarded'), 0)::int        as points,
  coalesce(sum(e.points) filter (where e.status = 'pending'), 0)::int        as pending_points,
  count(*) filter (where e.kind = 'referral' and e.status = 'awarded')::int as referrals,
  count(*) filter (where e.kind = 'shop' and e.status = 'awarded')::int     as shops,
  coalesce(max(e.awarded_at) filter (where e.status = 'awarded'), p.verified_at) as last_point_at,
  p.signup_number,
  count(*) filter (where e.kind = 'vote' and e.status = 'awarded')::int     as votes,
  md5(s.tiebreak_seed || p.id::text)                                        as tiebreak
from public.profiles p
cross join public.campaign_settings s
left join public.point_events e on e.user_id = p.id
where p.status = 'verified'
  and p.signup_number is not null
group by p.id, s.tiebreak_seed;

create or replace view public.member_ranking as
select t.id, t.pseudo, t.city_id, t.verified_at, t.points, t.pending_points, t.referrals, t.shops,
       row_number() over (order by t.points desc, t.referrals desc, t.shops desc, t.votes desc, t.tiebreak, t.id) as rank,
       t.last_point_at, t.signup_number, t.votes
from public.member_totals t;
revoke all on public.member_totals, public.member_ranking from anon, authenticated;

-- Rang à une date passée (flèche « depuis 7 jours » du tableau de bord)
create or replace function public.rank_at(p_user uuid, p_at timestamptz)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  with past as (
    select p.id,
           coalesce(sum(e.points) filter (where e.status = 'awarded' and e.created_at <= p_at), 0) as pts,
           count(*) filter (where e.kind = 'referral' and e.status = 'awarded' and e.created_at <= p_at) as refs,
           count(*) filter (where e.kind = 'shop' and e.status = 'awarded' and e.created_at <= p_at) as shops,
           count(*) filter (where e.kind = 'vote' and e.status = 'awarded' and e.created_at <= p_at) as votes,
           md5(s.tiebreak_seed || p.id::text) as tb
    from public.profiles p
    cross join public.campaign_settings s
    left join public.point_events e on e.user_id = p.id
    where p.status = 'verified' and p.verified_at <= p_at and p.signup_number is not null
    group by p.id, s.tiebreak_seed
  )
  select r::int from (
    select id, row_number() over (order by pts desc, refs desc, shops desc, votes desc, tb, id) as r from past
  ) x where id = p_user;
$$;

create or replace function public.get_leaderboard(
  p_city_id uuid default null,
  p_limit   int default 50,
  p_offset  int default 0
)
returns table (
  rank       bigint,
  pseudo     text,
  city       text,
  points     int,
  referrals  int,
  shops      int,
  is_me      boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    row_number() over (order by t.points desc, t.referrals desc, t.shops desc, t.votes desc, t.tiebreak, t.id) as rank,
    t.pseudo,
    c.name,
    t.points,
    t.referrals,
    t.shops,
    t.id = auth.uid()
  from public.member_totals t
  left join public.cities c on c.id = t.city_id
  where p_city_id is null or t.city_id = p_city_id
  order by t.points desc, t.referrals desc, t.shops desc, t.votes desc, t.tiebreak, t.id
  limit least(greatest(p_limit, 1), 200)
  offset greatest(p_offset, 0);
$$;

-- -----------------------------------------------------------------------------
-- Récompenses provisoires (au rang actuel) de chaque membre validé et numéroté
-- -----------------------------------------------------------------------------
-- Calcul pur des mois de bonus pour un rang, des points et des parrainages
-- (V3 §5). Aucun bonus hors du Top bonus_size, même au classement.
create or replace function public.campaign_bonus(
  p_rank bigint, p_points int, p_referrals int, p_bonus_size int,
  out ranking_months int, out referral_months int)
language sql
immutable
set search_path = ''
as $$
  select a.rm,
         case when a.rm = 0 and p_rank <= p_bonus_size
              then public.referral_months(p_referrals) else 0 end
  from (
    select case when p_rank <= least(p_bonus_size, public.campaign_top_size())
                 and p_points >= public.reward_min_points()
                then public.reward_tier_months(p_rank) else 0 end as rm
  ) a;
$$;

drop function if exists public.campaign_rewards_live();
create function public.campaign_rewards_live()
returns table (
  user_id         uuid,
  signup_number   int,
  rank            bigint,
  points          int,
  referrals       int,
  ranking_months  int,
  referral_months int,
  total_months    int
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.signup_number, r.rank, coalesce(r.points, 0), coalesce(r.referrals, 0),
         b.ranking_months, b.referral_months, 3 + b.ranking_months + b.referral_months
  from public.profiles p
  cross join public.campaign_settings s
  left join public.member_ranking r on r.id = p.id
  cross join lateral public.campaign_bonus(r.rank, coalesce(r.points, 0), coalesce(r.referrals, 0), s.bonus_size) b
  where p.status = 'verified' and p.signup_number is not null;
$$;
revoke execute on function public.campaign_rewards_live() from public, anon, authenticated;

alter table public.campaign_results drop column if exists member_group;

-- -----------------------------------------------------------------------------
-- Règles publiques
-- -----------------------------------------------------------------------------
create or replace function public.get_campaign_rules()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'capacity',        s.capacity,
    'bonus_size',      s.bonus_size,
    'initial_months',  3,
    'min_points',      public.reward_min_points(),
    'top_size',        public.campaign_top_size(),
    'referral_step',   3,
    'referral_cap',    3,
    'tiers',           (select jsonb_agg(jsonb_build_object('from', rank_from, 'to', rank_to, 'months', months) order by rank_from)
                          from public.campaign_reward_tiers()),
    'points',          (select jsonb_object_agg(kind, points) from public.points_config),
    'status',          s.status
  )
  from public.campaign_settings s;
$$;

-- -----------------------------------------------------------------------------
-- Espace membre : rang, zone, récompense provisoire, objectifs
--   zone : top2000 (rang ≤ 2 000), top10000 (rang ≤ 10 000), out (au-delà)
--   points_to_* : points à gagner pour passer devant le membre à la limite
--   (score à atteindre = son score + 1, l'égalité ne garantit pas la place)
-- -----------------------------------------------------------------------------
create or replace function public.get_my_rewards()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_camp   public.campaign_settings;
  v_num    int;
  v_r      record;
  v_min    int := public.reward_min_points();
  v_top    int := public.campaign_top_size();
  v_open   boolean;
  v_ranked int;
  v_cut10  int;
  v_cut2   int;
  v_zone   text;
  v_tier   record;
  v_next   record;
  v_need   int;
  v_bound  int;
  v_has_r  boolean := false;
  v_has_t  boolean := false;
  v_has_n  boolean := false;
  v_refpot int;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select * into v_camp from public.campaign_settings;
  select signup_number into v_num from public.profiles where id = v_uid and status = 'verified';

  if v_num is null then
    return jsonb_build_object('zone', null, 'members_total', v_camp.last_number, 'campaign_status', v_camp.status);
  end if;

  if v_camp.status = 'final' then
    select user_id, rank::bigint, points, referrals, ranking_months, referral_months, total_months
      into v_r from public.campaign_results where user_id = v_uid;
    v_has_r := found;
  end if;
  if not v_has_r then
    select * into v_r from public.campaign_rewards_live() where user_id = v_uid;
  end if;

  v_open   := v_camp.status = 'open';
  v_ranked := (select count(*) from public.member_ranking);
  v_cut10  := (select points from public.member_ranking where rank = v_camp.bonus_size);
  v_cut2   := (select points from public.member_ranking where rank = v_top);
  v_zone   := case when v_r.rank is null or v_r.rank > v_camp.bonus_size then 'out'
                   when v_r.rank <= v_top then 'top2000'
                   else 'top10000' end;
  v_refpot := public.referral_months(v_r.referrals);

  -- Palier actuel (acquis seulement avec 500 pts) et palier suivant
  select * into v_tier from public.campaign_reward_tiers()
   where v_r.rank between rank_from and rank_to and v_r.points >= v_min;
  v_has_t := found;
  if not v_has_t then
    -- dans le Top 2 000 sans 500 pts : on vise d'abord son propre palier
    select * into v_next from public.campaign_reward_tiers()
     where v_r.rank between rank_from and rank_to;
    v_has_n := found;
    if not v_has_n then
      select * into v_next from public.campaign_reward_tiers()
       where rank_to < coalesce(v_r.rank, 2147483647) order by rank_from desc limit 1;
      v_has_n := found;
    end if;
  elsif v_tier.rank_from > 1 then
    select * into v_next from public.campaign_reward_tiers()
     where rank_to < v_tier.rank_from order by rank_from desc limit 1;
    v_has_n := found;
  end if;
  if v_has_n then
    v_bound := (select points from public.member_ranking where rank = v_next.rank_to);
    v_need  := greatest(
      v_min - v_r.points,
      case when v_bound is not null and v_r.rank > v_next.rank_to then v_bound - v_r.points + 1 else 0 end,
      0);
  end if;

  return jsonb_build_object(
    'zone',               v_zone,
    'members_total',      v_camp.last_number,
    'ranked',             v_ranked,
    'bonus_size',         v_camp.bonus_size,
    'top_size',           v_top,
    'rank',               v_r.rank,
    'points',             v_r.points,
    'min_points',         v_min,
    'min_points_left',    greatest(v_min - v_r.points, 0),
    'initial_months',     3,
    'ranking_months',     v_r.ranking_months,
    'referrals',          v_r.referrals,
    'referral_months',    v_r.referral_months,
    'referral_months_potential', v_refpot,
    'referrals_to_next',  case when v_refpot < 3 then 3 - v_r.referrals % 3 end,
    'applied',            case when v_r.ranking_months > 0 then 'ranking'
                               when v_r.referral_months > 0 then 'referral' else 'none' end,
    'total_months',       v_r.total_months,
    'cutoff_top10000',    case when v_open then v_cut10 end,
    'points_to_top10000', case when v_open and v_zone = 'out' then greatest(v_cut10 - v_r.points + 1, 0) end,
    'cutoff_top2000',     case when v_open then v_cut2 end,
    'points_to_top2000',  case when v_open and v_zone <> 'top2000'
                               then greatest(coalesce(v_cut2 - v_r.points + 1, 0), v_min - v_r.points, 0) end,
    'tier',               case when v_has_t then jsonb_build_object('from', v_tier.rank_from, 'to', v_tier.rank_to, 'months', v_tier.months) end,
    'next_tier',          case when v_has_n and v_open then jsonb_build_object('from', v_next.rank_from, 'to', v_next.rank_to,
                                 'months', v_next.months, 'points_needed', v_need, 'score_needed', v_r.points + v_need) end,
    'campaign_status',    v_camp.status,
    'provisional',        v_camp.status <> 'final'
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Compteurs publics : 20 000 places, places restantes, pourcentage, état 1 ou 3
-- -----------------------------------------------------------------------------
create or replace function public.get_public_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'members',   (select count(*) from public.profiles where status = 'verified' and signup_number is not null),
    'today',     (select count(*) from public.profiles where status = 'verified' and signup_number is not null
                    and verified_at >= date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'),
    'countries', (select count(distinct c.country_code) from public.profiles p
                    join public.cities c on c.id = p.city_id where p.status = 'verified' and p.signup_number is not null),
    'latest',    (select coalesce(jsonb_agg(jsonb_build_object('name', x.pseudo, 'at', x.verified_at) order by x.verified_at desc), '[]')
                    from (select pseudo::text as pseudo, verified_at from public.profiles
                          where status = 'verified' and signup_number is not null
                          order by verified_at desc limit 5) x),
    'capacity',        s.capacity,
    'bonus_size',      s.bonus_size,
    'places_taken',    s.last_number,
    'places_left',     greatest(s.capacity - s.last_number, 0),
    'percent',         round(least(s.last_number, s.capacity) * 100.0 / s.capacity, 1),
    'campaign_status', s.status,
    'state',           case when s.status <> 'open' or s.last_number >= s.capacity then 3 else 1 end
  )
  from public.campaign_settings s;
$$;

-- -----------------------------------------------------------------------------
-- Admin : campagne (Top 2 000, Top 10 000, gagnants, mois), clôture, export
-- -----------------------------------------------------------------------------
create or replace function public.admin_get_campaign()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_camp public.campaign_settings;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  select * into v_camp from public.campaign_settings;
  return jsonb_build_object(
    'status',           v_camp.status,
    'capacity',         v_camp.capacity,
    'bonus_size',       v_camp.bonus_size,
    'top_size',         public.campaign_top_size(),
    'min_points',       public.reward_min_points(),
    'places_taken',     v_camp.last_number,
    'closed_at',        v_camp.closed_at,
    'closed_by',        public.actor_label(v_camp.closed_by),
    'finalized_at',     v_camp.finalized_at,
    'announce_sent_at', v_camp.announce_sent_at,
    'announce_sent_by', public.actor_label(v_camp.announce_sent_by),
    'members',          (select count(*) from public.profiles where status = 'verified' and signup_number is not null),
    'points',           (select jsonb_agg(jsonb_build_object('kind', kind, 'points', points, 'updated_at', updated_at,
                                                             'updated_by', public.actor_label(updated_by)) order by kind)
                           from public.points_config),
    'rewards',          (select jsonb_build_object(
                           'in_top2000',        count(*) filter (where rank <= public.campaign_top_size()),
                           'in_top10000',       count(*) filter (where rank <= v_camp.bonus_size),
                           'top2000_under_min', count(*) filter (where rank <= public.campaign_top_size() and points < public.reward_min_points()),
                           'ranking_winners',   count(*) filter (where ranking_months > 0),
                           'referral_winners',  count(*) filter (where referral_months > 0),
                           'bonus_winners',     count(*) filter (where total_months > 3),
                           'total_months',      coalesce(sum(total_months), 0),
                           'extra_months',      coalesce(sum(total_months - 3), 0))
                         from (
                           select rank::bigint as rank, points, ranking_months, referral_months, total_months
                             from public.campaign_results where v_camp.status = 'final'
                           union all
                           select rank, points, ranking_months, referral_months, total_months
                             from public.campaign_rewards_live() where v_camp.status <> 'final'
                         ) x),
    'emails',           (select coalesce(jsonb_object_agg(template, counts), '{}')
                           from (
                             select template, jsonb_build_object(
                                      'queued',  count(*) filter (where status = 'queued'),
                                      'sent',    count(*) filter (where status = 'sent'),
                                      'skipped', count(*) filter (where status = 'skipped'),
                                      'failed',  count(*) filter (where status = 'failed')) as counts
                               from public.email_outbox
                              where template in ('welcome', 'month_unlocked', 'campaign_closed', 'campaign_announce')
                              group by template
                           ) e)
  );
end;
$$;

create or replace function public.admin_finalize_campaign()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;
  perform 1 from public.campaign_settings where status = 'closed' for update;
  if not found then
    raise exception 'campaign_not_closed';
  end if;
  delete from public.campaign_results;
  insert into public.campaign_results (user_id, signup_number, rank, points, referrals,
                                       ranking_months, referral_months, total_months)
  select user_id, signup_number, rank, points, referrals, ranking_months, referral_months, total_months
    from public.campaign_rewards_live();
  get diagnostics v_n = row_count;
  update public.campaign_settings set status = 'final', finalized_at = now();
  perform public.log_admin_action('finalize_campaign', 'campaign_results', '', jsonb_build_object('members', v_n));
  return v_n;
end;
$$;

-- Export (V2 §19) : identifiant technique, coordonnées, points, rang, parrainages,
-- bonus de classement, bonus de parrainage, mois garantis, total, statut
drop function if exists public.admin_export_rewards();
create function public.admin_export_rewards()
returns table (member_id int, rank bigint, pseudo text, email text, points int, referrals int,
               guaranteed_months int, ranking_months int, referral_months int, total_months int, final boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_final boolean := (select status = 'final' from public.campaign_settings);
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  perform public.log_admin_action('export_rewards', 'campaign_results', '', jsonb_build_object('final', v_final));
  if v_final then
    return query
    select r.signup_number, r.rank::bigint, p.pseudo::text, u.email::text, r.points, r.referrals,
           3, r.ranking_months, r.referral_months, r.total_months, true
      from public.campaign_results r
      join public.profiles p on p.id = r.user_id
      join auth.users u on u.id = r.user_id
     order by r.rank nulls last, r.signup_number;
  else
    return query
    select r.signup_number, r.rank, p.pseudo::text, u.email::text, r.points, r.referrals,
           3, r.ranking_months, r.referral_months, r.total_months, false
      from public.campaign_rewards_live() r
      join public.profiles p on p.id = r.user_id
      join auth.users u on u.id = r.user_id
     order by r.rank nulls last, r.signup_number;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- E-mails : clôture et annonce sans numéro ni groupe
-- -----------------------------------------------------------------------------
create or replace function public.campaign_settings_closed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'open' and new.status = 'closed' then
    insert into public.email_outbox (user_id, template, payload)
    select r.user_id, 'campaign_closed', jsonb_build_object(
             'rank', r.rank, 'points', r.points, 'ranking_months', r.ranking_months,
             'referral_months', r.referral_months, 'total_months', r.total_months)
      from public.campaign_rewards_live() r
     where not exists (select 1 from public.email_outbox o
                        where o.user_id = r.user_id and o.template = 'campaign_closed');
  end if;
  return null;
end;
$$;

create or replace function public.admin_send_campaign_announce()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_camp public.campaign_settings;
  v_n    int;
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;
  select * into v_camp from public.campaign_settings for update;
  if v_camp.announce_sent_at is not null then
    raise exception 'already_sent';
  end if;
  if v_camp.status <> 'open' then
    raise exception 'campaign_not_open';
  end if;
  insert into public.email_outbox (user_id, template, payload)
  select r.user_id, 'campaign_announce', jsonb_build_object(
           'rank', r.rank, 'points', r.points, 'total_months', r.total_months)
    from public.campaign_rewards_live() r;
  get diagnostics v_n = row_count;
  update public.campaign_settings set announce_sent_at = now(), announce_sent_by = auth.uid();
  perform public.log_admin_action('send_campaign_announce', 'email_outbox', '', jsonb_build_object('members', v_n));
  return v_n;
end;
$$;

-- -----------------------------------------------------------------------------
-- Droits (règle du README : révoquer avant d'accorder)
-- -----------------------------------------------------------------------------
revoke execute on function public.campaign_top_size() from public, anon, authenticated;
revoke execute on function public.campaign_bonus(bigint, int, int, int) from public, anon, authenticated;
revoke execute on function public.admin_export_rewards() from public, anon;
grant execute on function public.admin_export_rewards() to authenticated;
