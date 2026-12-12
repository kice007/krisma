-- Migration 27 : correctif « UPDATE requires a WHERE clause ».
-- Supabase active pg-safeupdate : toute modification sans WHERE est refusée en production
-- (les tests PGlite ne l'ont pas). Depuis la migration 24, la validation de l'inscription
-- (fin du questionnaire) échouait donc avec « Une erreur est survenue ».
-- campaign_settings n'a qu'une ligne (id = true) : on cible cette ligne explicitement.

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
  update public.campaign_settings set last_number = v_number where id;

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
    update public.campaign_settings set status = 'closed', closed_at = now() where id;
  end if;

  return true;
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
  delete from public.campaign_results where true;
  insert into public.campaign_results (user_id, signup_number, rank, points, referrals,
                                       ranking_months, referral_months, total_months)
  select user_id, signup_number, rank, points, referrals, ranking_months, referral_months, total_months
    from public.campaign_rewards_live();
  get diagnostics v_n = row_count;
  update public.campaign_settings set status = 'final', finalized_at = now() where id;
  perform public.log_admin_action('finalize_campaign', 'campaign_results', '', jsonb_build_object('members', v_n));
  return v_n;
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
  update public.campaign_settings set announce_sent_at = now(), announce_sent_by = auth.uid() where id;
  perform public.log_admin_action('send_campaign_announce', 'email_outbox', '', jsonb_build_object('members', v_n));
  return v_n;
end;
$$;
