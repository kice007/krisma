-- =============================================================================
-- KRISMA · Waitlist — 25 : e-mails de la campagne v1.0 (lot 4)
--
-- 1. Trois nouveaux modèles dans la file email_outbox :
--    - month_unlocked    : 3e, 6e et 9e parrainage validé (1, 2, 3 mois débloqués) ;
--    - campaign_closed   : à la clôture (manuelle ou au 20 000e numéro), à chaque
--                          membre numéroté, avec sa récompense provisoire ;
--    - campaign_announce : annonce des nouvelles récompenses aux membres déjà
--                          inscrits, envoyée une seule fois par un super-admin.
--    Le modèle welcome distingue désormais les groupes (payload.group, migration 24).
-- 2. admin_get_campaign donne aussi l'état des envois de la campagne.
-- =============================================================================

alter table public.email_outbox drop constraint if exists email_outbox_template_check;
alter table public.email_outbox add constraint email_outbox_template_check
  check (template in ('welcome', 'referral_awarded', 'shop_validated', 'chat_reply',
                      'month_unlocked', 'campaign_closed', 'campaign_announce'));

alter table public.campaign_settings add column if not exists announce_sent_at timestamptz;
alter table public.campaign_settings add column if not exists announce_sent_by uuid;

-- -----------------------------------------------------------------------------
-- Mois de parrainage débloqué (3, 6 et 9 parrainages validés)
-- Seuls les prioritaires ont des parrainages comptés (migration 24).
-- -----------------------------------------------------------------------------
create or replace function public.point_events_month_unlocked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count  int;
  v_months int;
begin
  if new.kind <> 'referral' or new.status <> 'awarded' then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'awarded' then
    return null;
  end if;
  if (select status from public.campaign_settings) <> 'open' then
    return null;
  end if;
  select count(*) into v_count
    from public.point_events
   where user_id = new.user_id and kind = 'referral' and status = 'awarded';
  if v_count not in (3, 6, 9) then
    return null;
  end if;
  v_months := v_count / 3;
  -- Un seul e-mail par mois débloqué, même si un parrainage est annulé puis rétabli
  if exists (select 1 from public.email_outbox
              where user_id = new.user_id and template = 'month_unlocked'
                and (payload ->> 'months')::int = v_months) then
    return null;
  end if;
  insert into public.email_outbox (user_id, template, payload)
  values (new.user_id, 'month_unlocked', jsonb_build_object('months', v_months, 'referrals', v_count));
  return null;
end;
$$;
revoke execute on function public.point_events_month_unlocked() from public, anon, authenticated;

drop trigger if exists point_events_month_unlocked on public.point_events;
create trigger point_events_month_unlocked
  after insert or update of status on public.point_events
  for each row execute function public.point_events_month_unlocked();

-- -----------------------------------------------------------------------------
-- Clôture : un e-mail par membre numéroté, avec sa récompense provisoire
-- (déclenché par le passage open → closed, qu'il vienne d'un super-admin ou
-- du 20 000e numéro ; jamais deux fois pour la même personne)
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
             'group', r.member_group, 'signup_number', r.signup_number, 'rank', r.rank,
             'points', r.points, 'ranking_months', r.ranking_months,
             'referral_months', r.referral_months, 'total_months', r.total_months)
      from public.campaign_rewards_live() r
     where not exists (select 1 from public.email_outbox o
                        where o.user_id = r.user_id and o.template = 'campaign_closed');
  end if;
  return null;
end;
$$;
revoke execute on function public.campaign_settings_closed() from public, anon, authenticated;

drop trigger if exists campaign_settings_closed on public.campaign_settings;
create trigger campaign_settings_closed
  after update of status on public.campaign_settings
  for each row execute function public.campaign_settings_closed();

-- -----------------------------------------------------------------------------
-- Annonce des nouvelles récompenses aux membres déjà inscrits (une seule fois)
-- -----------------------------------------------------------------------------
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
  select p.id, 'campaign_announce', jsonb_build_object(
           'signup_number', p.signup_number,
           'group', case when p.signup_number <= v_camp.priority_size then 'priority' else 'standard' end)
    from public.profiles p
   where p.status = 'verified' and p.signup_number is not null;
  get diagnostics v_n = row_count;
  update public.campaign_settings set announce_sent_at = now(), announce_sent_by = auth.uid();
  perform public.log_admin_action('send_campaign_announce', 'email_outbox', '', jsonb_build_object('members', v_n));
  return v_n;
end;
$$;

-- -----------------------------------------------------------------------------
-- Page admin « Campagne » : réglages, récompenses et envois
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
    'priority_size',    v_camp.priority_size,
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

revoke execute on function public.admin_send_campaign_announce() from public, anon;
grant execute on function public.admin_send_campaign_announce() to authenticated;
