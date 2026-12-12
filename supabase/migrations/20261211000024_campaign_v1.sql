-- =============================================================================
-- KRISMA · Waitlist — 24 : campagne v1.0 (KRISMA_Spec_Doc_Campagne.pdf, 11/12/2026)
--
-- 1. Liste limitée à 20 000 inscriptions validées, en deux groupes :
--    n° 1 à 10 000 = prioritaire, n° 10 001 à 20 000 = standard.
--    Le numéro d'inscription est attribué par le serveur, à la validation
--    (e-mail vérifié + questionnaire fini), sans trou ni doublon (verrou sur
--    campaign_settings). Un numéro n'est jamais réutilisé.
-- 2. Seul le groupe prioritaire gagne des points et figure au classement.
--    Le groupe standard peut proposer des commerces et voter, sans points.
--    Les comptes sans numéro (compte témoin, données de test) ne sont pas classés.
-- 3. Barème des points dans points_config (modifiable par un super-admin).
--    Chaque gain garde la valeur du barème au moment où il est attribué.
-- 4. Statut de la campagne : open → closed (plus aucun point ni inscription ;
--    l'équipe vérifie les actions suspectes) → final (récompenses figées dans
--    campaign_results). Fermeture automatique au 20 000e numéro.
-- 5. Récompenses (§4 et §5 du document), sans cumul :
--    - classement : top 2 000 avec au moins 500 pts, 7 paliers de 24 à 6 mois ;
--    - parrainage : 1 mois par tranche de 3 parrainages validés, 3 mois au plus ;
--    - total = 3 mois offerts + le classement s'il y en a un, sinon le parrainage.
--    Le groupe standard a 3 mois.
-- 6. Égalité de points : passe devant celui qui a atteint son score en premier
--    (date de son dernier point encore valable), puis le premier validé.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Réglages de la campagne (une seule ligne)
-- -----------------------------------------------------------------------------
create table public.campaign_settings (
  id             boolean primary key default true check (id),
  capacity       int not null default 20000 check (capacity > 0),
  priority_size  int not null default 10000 check (priority_size > 0),
  status         text not null default 'open' check (status in ('open', 'closed', 'final')),
  last_number    int not null default 0 check (last_number >= 0),
  closed_at      timestamptz,
  closed_by      uuid,
  finalized_at   timestamptz,
  constraint priority_within_capacity check (priority_size <= capacity)
);
insert into public.campaign_settings default values;
alter table public.campaign_settings enable row level security;
revoke all on public.campaign_settings from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Barème des points
-- -----------------------------------------------------------------------------
create table public.points_config (
  kind        public.point_kind primary key,
  points      int not null check (points between 0 and 1000),
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
insert into public.points_config (kind, points) values
  ('signup', 170), ('referral', 50), ('shop', 20), ('vote', 5);
alter table public.points_config enable row level security;
revoke all on public.points_config from anon, authenticated;

alter table public.point_events drop constraint if exists fixed_points;
alter table public.point_events add constraint points_range check (points between 0 and 1000);

-- -----------------------------------------------------------------------------
-- Numéro d'inscription (membres déjà validés : ordre de validation ; les
-- comptes @test.krisma.io, dont le compte témoin, ne sont pas numérotés)
-- -----------------------------------------------------------------------------
alter table public.profiles add column if not exists signup_number int unique;

with n as (
  select p.id, row_number() over (order by p.verified_at, p.id) as rn
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.status in ('verified', 'suspended')
    and p.verified_at is not null
    and coalesce(u.email, '') not ilike '%@test.krisma.io'
)
update public.profiles p set signup_number = n.rn from n where n.id = p.id;

update public.campaign_settings
   set last_number = (select coalesce(max(signup_number), 0) from public.profiles);

-- -----------------------------------------------------------------------------
-- Grille des récompenses
-- -----------------------------------------------------------------------------
create or replace function public.campaign_reward_tiers()
returns table (rank_from int, rank_to int, months int)
language sql
immutable
set search_path = ''
as $$
  values (1, 10, 24), (11, 50, 18), (51, 100, 15), (101, 250, 12),
         (251, 500, 9), (501, 1000, 7), (1001, 2000, 6);
$$;

create or replace function public.reward_tier_months(p_rank bigint)
returns int
language sql
immutable
set search_path = ''
as $$
  select coalesce((select months from public.campaign_reward_tiers()
                    where p_rank between rank_from and rank_to), 0);
$$;

create or replace function public.referral_months(p_referrals int)
returns int
language sql
immutable
set search_path = ''
as $$
  select least(greatest(coalesce(p_referrals, 0), 0) / 3, 3);
$$;

-- Règles publiques, pour l'affichage (accueil, tableau de bord, classement)
create or replace function public.get_campaign_rules()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'capacity',        s.capacity,
    'priority_size',   s.priority_size,
    'initial_months',  3,
    'min_points',      public.reward_min_points(),
    'top_size',        2000,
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
-- Règles d'attribution des points (avant chaque nouvelle ligne du registre)
-- Campagne fermée, groupe standard ou membre sans numéro → aucune ligne.
-- Sinon la valeur vient du barème.
-- -----------------------------------------------------------------------------
create or replace function public.point_events_apply_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_camp public.campaign_settings;
  v_num  int;
  v_pts  int;
begin
  select * into v_camp from public.campaign_settings;
  if v_camp.status <> 'open' then
    return null;
  end if;
  select signup_number into v_num from public.profiles where id = new.user_id;
  if v_num is null or v_num > v_camp.priority_size then
    return null;
  end if;
  select points into v_pts from public.points_config where kind = new.kind;
  if found then
    new.points := v_pts;
  end if;
  return new;
end;
$$;
revoke execute on function public.point_events_apply_rules() from public, anon, authenticated;

create trigger point_events_apply_rules
  before insert on public.point_events
  for each row execute function public.point_events_apply_rules();

-- -----------------------------------------------------------------------------
-- Plus de nouvelle inscription quand la campagne est fermée ou pleine
-- -----------------------------------------------------------------------------
create or replace function public.profiles_campaign_open()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.campaign_settings
              where status <> 'open' or last_number >= capacity) then
    raise exception 'campaign_closed';
  end if;
  return new;
end;
$$;
revoke execute on function public.profiles_campaign_open() from public, anon, authenticated;

create trigger profiles_campaign_open
  before insert on public.profiles
  for each row execute function public.profiles_campaign_open();

-- -----------------------------------------------------------------------------
-- Validation d'une inscription : numéro, points, e-mails (reprend la version 2)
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
  v_group      text;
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

  -- Verrou : un seul numéro attribué à la fois
  select * into v_camp from public.campaign_settings for update;
  if v_camp.status <> 'open' or v_camp.last_number >= v_camp.capacity then
    return false;
  end if;
  v_number := v_camp.last_number + 1;
  v_group  := case when v_number <= v_camp.priority_size then 'priority' else 'standard' end;
  update public.campaign_settings set last_number = v_number;

  update public.profiles
     set status = 'verified', verified_at = now(), signup_number = v_number
   where id = p_user;

  -- Points d'inscription (groupe prioritaire seulement, voir point_events_apply_rules)
  insert into public.point_events (user_id, kind, source_id, points, status, awarded_at)
  values (p_user, 'signup', p_user, 0, 'awarded', now())
  on conflict (kind, source_id) do nothing
  returning points into v_signup_pts;

  insert into public.email_outbox (user_id, template, payload)
  values (p_user, 'welcome', jsonb_build_object(
    'points', coalesce(v_signup_pts, 0), 'pseudo', v_profile.pseudo::text,
    'signup_number', v_number, 'group', v_group));

  -- Points du parrain, s'il est validé (et prioritaire, voir le déclencheur)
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

  -- 20 000e numéro : la campagne se ferme
  if v_number >= v_camp.capacity then
    update public.campaign_settings set status = 'closed', closed_at = now();
  end if;

  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- Totaux et classement : groupe prioritaire seulement, nouvelle règle d'égalité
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
  p.signup_number
from public.profiles p
left join public.point_events e on e.user_id = p.id
where p.status = 'verified'
  and p.signup_number <= (select priority_size from public.campaign_settings)
group by p.id;

create or replace view public.member_ranking as
select t.id, t.pseudo, t.city_id, t.verified_at, t.points, t.pending_points, t.referrals, t.shops,
       row_number() over (order by t.points desc, t.last_point_at asc, t.verified_at asc, t.id) as rank,
       t.last_point_at, t.signup_number
from public.member_totals t;
revoke all on public.member_totals, public.member_ranking from anon, authenticated;

create or replace function public.rank_at(p_user uuid, p_at timestamptz)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  with past as (
    select p.id, p.verified_at,
           coalesce(sum(e.points) filter (where e.status = 'awarded' and e.created_at <= p_at), 0) as pts,
           coalesce(max(e.awarded_at) filter (where e.status = 'awarded' and e.created_at <= p_at), p.verified_at) as last_at
    from public.profiles p
    left join public.point_events e on e.user_id = p.id
    where p.status = 'verified' and p.verified_at <= p_at
      and p.signup_number <= (select priority_size from public.campaign_settings)
    group by p.id
  )
  select r::int from (
    select id, row_number() over (order by pts desc, last_at asc, verified_at asc, id) as r from past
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
    row_number() over (order by t.points desc, t.last_point_at asc, t.verified_at asc, t.id) as rank,
    t.pseudo,
    c.name,
    t.points,
    t.referrals,
    t.shops,
    t.id = auth.uid()
  from public.member_totals t
  left join public.cities c on c.id = t.city_id
  where p_city_id is null or t.city_id = p_city_id
  order by t.points desc, t.last_point_at asc, t.verified_at asc, t.id
  limit least(greatest(p_limit, 1), 200)
  offset greatest(p_offset, 0);
$$;

-- -----------------------------------------------------------------------------
-- Récompenses provisoires de chaque membre validé et numéroté
-- -----------------------------------------------------------------------------
create or replace function public.campaign_rewards_live()
returns table (
  user_id         uuid,
  signup_number   int,
  member_group    text,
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
  select p.id, p.signup_number, x.grp, r.rank, coalesce(r.points, 0), coalesce(r.referrals, 0),
         x.rm, x.fm, 3 + case when x.rm > 0 then x.rm else x.fm end
  from public.profiles p
  cross join public.campaign_settings s
  left join public.member_ranking r on r.id = p.id
  cross join lateral (
    select case when p.signup_number <= s.priority_size then 'priority' else 'standard' end as grp,
           case when r.rank is not null and r.points >= public.reward_min_points()
                then public.reward_tier_months(r.rank) else 0 end as rm,
           case when r.rank is not null then public.referral_months(r.referrals) else 0 end as fm
  ) x
  where p.status = 'verified' and p.signup_number is not null;
$$;
revoke execute on function public.campaign_rewards_live() from public, anon, authenticated;

-- Récompenses figées à la fin de la campagne
create table public.campaign_results (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  signup_number    int not null,
  member_group     text not null check (member_group in ('priority', 'standard')),
  rank             int,
  points           int not null,
  referrals        int not null,
  ranking_months   int not null,
  referral_months  int not null,
  total_months     int not null,
  computed_at      timestamptz not null default now()
);
alter table public.campaign_results enable row level security;
revoke all on public.campaign_results from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Espace membre : statut, récompenses, palier, parrainage
-- -----------------------------------------------------------------------------
create or replace function public.get_my_rewards()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_camp    public.campaign_settings;
  v_num     int;
  v_r       record;
  v_min     int := public.reward_min_points();
  v_tier    record;
  v_next    record;
  v_need    int;
  v_bound   int;
  v_has_r   boolean := false;
  v_has_t   boolean := false;
  v_has_n   boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select * into v_camp from public.campaign_settings;
  select signup_number into v_num from public.profiles where id = v_uid and status = 'verified';

  if v_num is null then
    return jsonb_build_object('group', null, 'members_total', v_camp.last_number, 'campaign_status', v_camp.status);
  end if;

  if v_camp.status = 'final' then
    select user_id, signup_number, member_group, rank::bigint, points, referrals, ranking_months, referral_months, total_months
      into v_r from public.campaign_results where user_id = v_uid;
    v_has_r := found;
  end if;
  if not v_has_r then
    select * into v_r from public.campaign_rewards_live() where user_id = v_uid;
  end if;

  if v_r.member_group = 'standard' then
    return jsonb_build_object(
      'group', 'standard', 'signup_number', v_num, 'members_total', v_camp.last_number,
      'initial_months', 3, 'total_months', 3,
      'campaign_status', v_camp.status, 'provisional', v_camp.status <> 'final');
  end if;

  -- Palier actuel (seulement s'il est acquis : top 2 000 et 500 pts) et palier suivant
  select * into v_tier from public.campaign_reward_tiers()
   where v_r.rank between rank_from and rank_to and v_r.points >= v_min;
  v_has_t := found;
  if not v_has_t then
    select * into v_next from public.campaign_reward_tiers() order by rank_from desc limit 1;
    v_has_n := found;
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
    'group',             'priority',
    'signup_number',     v_num,
    'members_total',     v_camp.last_number,
    'rank',              v_r.rank,
    'points',            v_r.points,
    'min_points',        v_min,
    'min_points_left',   greatest(v_min - v_r.points, 0),
    'initial_months',    3,
    'ranking_months',    v_r.ranking_months,
    'referrals',         v_r.referrals,
    'referral_months',   v_r.referral_months,
    'referrals_to_next', case when v_r.referral_months < 3 then 3 - v_r.referrals % 3 end,
    'applied',           case when v_r.ranking_months > 0 then 'ranking'
                              when v_r.referral_months > 0 then 'referral' else 'none' end,
    'total_months',      v_r.total_months,
    'tier',              case when v_has_t then jsonb_build_object('from', v_tier.rank_from, 'to', v_tier.rank_to, 'months', v_tier.months) end,
    'next_tier',         case when v_has_n then jsonb_build_object('from', v_next.rank_from, 'to', v_next.rank_to, 'months', v_next.months, 'points_needed', v_need) end,
    'campaign_status',   v_camp.status,
    'provisional',       v_camp.status <> 'final'
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Compteurs publics : places prioritaires et totales restantes, état 1/2/3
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
    'capacity',       s.capacity,
    'priority_size',  s.priority_size,
    'places_taken',   s.last_number,
    'priority_left',  greatest(s.priority_size - s.last_number, 0),
    'places_left',    greatest(s.capacity - s.last_number, 0),
    'campaign_status', s.status,
    'state',          case when s.status <> 'open' or s.last_number >= s.capacity then 3
                           when s.last_number >= s.priority_size then 2 else 1 end
  )
  from public.campaign_settings s;
$$;

-- -----------------------------------------------------------------------------
-- Admin : campagne, barème, clôture, résultats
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
    'status',        v_camp.status,
    'capacity',      v_camp.capacity,
    'priority_size', v_camp.priority_size,
    'places_taken',  v_camp.last_number,
    'closed_at',     v_camp.closed_at,
    'finalized_at',  v_camp.finalized_at,
    'points',        (select jsonb_agg(jsonb_build_object('kind', kind, 'points', points, 'updated_at', updated_at,
                                                          'updated_by', public.actor_label(updated_by)) order by kind)
                        from public.points_config),
    'rewards',       (select jsonb_build_object(
                        'priority',          count(*) filter (where member_group = 'priority'),
                        'standard',          count(*) filter (where member_group = 'standard'),
                        'ranking_winners',   count(*) filter (where ranking_months > 0),
                        'referral_winners',  count(*) filter (where ranking_months = 0 and referral_months > 0),
                        'total_months',      coalesce(sum(total_months), 0),
                        'extra_months',      coalesce(sum(total_months - 3), 0))
                      from (
                        select member_group, ranking_months, referral_months, total_months from public.campaign_results
                         where v_camp.status = 'final'
                        union all
                        select member_group, ranking_months, referral_months, total_months from public.campaign_rewards_live()
                         where v_camp.status <> 'final'
                      ) x)
  );
end;
$$;

create or replace function public.admin_set_points(p_kind public.point_kind, p_points int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old int;
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;
  if p_points is null or p_points < 0 or p_points > 1000 then
    raise exception 'invalid_points';
  end if;
  select points into v_old from public.points_config where kind = p_kind for update;
  if not found then
    raise exception 'unknown_kind';
  end if;
  update public.points_config set points = p_points, updated_at = now(), updated_by = auth.uid()
   where kind = p_kind;
  perform public.log_admin_action('set_points', 'points_config', p_kind::text,
    jsonb_build_object('old', v_old, 'new', p_points));
end;
$$;

create or replace function public.admin_close_campaign()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;
  update public.campaign_settings set status = 'closed', closed_at = now(), closed_by = auth.uid()
   where status = 'open';
  if not found then
    raise exception 'campaign_not_open';
  end if;
  perform public.log_admin_action('close_campaign', 'campaign_settings', '', '{}');
end;
$$;

create or replace function public.admin_reopen_campaign()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;
  update public.campaign_settings set status = 'open', closed_at = null, closed_by = null
   where status = 'closed' and last_number < capacity;
  if not found then
    raise exception 'campaign_cannot_reopen';
  end if;
  perform public.log_admin_action('reopen_campaign', 'campaign_settings', '', '{}');
end;
$$;

-- Fige les récompenses définitives (après vérification des actions suspectes)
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
  insert into public.campaign_results (user_id, signup_number, member_group, rank, points, referrals,
                                       ranking_months, referral_months, total_months)
  select user_id, signup_number, member_group, rank, points, referrals, ranking_months, referral_months, total_months
    from public.campaign_rewards_live();
  get diagnostics v_n = row_count;
  update public.campaign_settings set status = 'final', finalized_at = now();
  perform public.log_admin_action('finalize_campaign', 'campaign_results', '', jsonb_build_object('members', v_n));
  return v_n;
end;
$$;

-- Export des récompenses (provisoires tant que la campagne n'est pas figée)
create or replace function public.admin_export_rewards()
returns table (signup_number int, member_group text, rank bigint, pseudo text, email text, points int,
               referrals int, ranking_months int, referral_months int, total_months int, final boolean)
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
    select r.signup_number, r.member_group, r.rank::bigint, p.pseudo::text, u.email::text, r.points, r.referrals,
           r.ranking_months, r.referral_months, r.total_months, true
      from public.campaign_results r
      join public.profiles p on p.id = r.user_id
      join auth.users u on u.id = r.user_id
     order by r.signup_number;
  else
    return query
    select r.signup_number, r.member_group, r.rank, p.pseudo::text, u.email::text, r.points, r.referrals,
           r.ranking_months, r.referral_months, r.total_months, false
      from public.campaign_rewards_live() r
      join public.profiles p on p.id = r.user_id
      join auth.users u on u.id = r.user_id
     order by r.signup_number;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Droits (règle du README : révoquer avant d'accorder)
-- -----------------------------------------------------------------------------
revoke execute on function public.campaign_reward_tiers() from public, anon, authenticated;
revoke execute on function public.reward_tier_months(bigint) from public, anon, authenticated;
revoke execute on function public.referral_months(int) from public, anon, authenticated;

revoke execute on function public.get_campaign_rules() from public;
grant execute on function public.get_campaign_rules() to anon, authenticated;

revoke execute on function public.get_my_rewards() from public, anon;
grant execute on function public.get_my_rewards() to authenticated;

revoke execute on function public.admin_get_campaign() from public, anon;
revoke execute on function public.admin_set_points(public.point_kind, int) from public, anon;
revoke execute on function public.admin_close_campaign() from public, anon;
revoke execute on function public.admin_reopen_campaign() from public, anon;
revoke execute on function public.admin_finalize_campaign() from public, anon;
revoke execute on function public.admin_export_rewards() from public, anon;
grant execute on function public.admin_get_campaign() to authenticated;
grant execute on function public.admin_set_points(public.point_kind, int) to authenticated;
grant execute on function public.admin_close_campaign() to authenticated;
grant execute on function public.admin_reopen_campaign() to authenticated;
grant execute on function public.admin_finalize_campaign() to authenticated;
grant execute on function public.admin_export_rewards() to authenticated;
