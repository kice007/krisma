-- =============================================================================
-- Migration 23 — l'e-mail est vérifié AVANT le questionnaire (11/12/2026)
--
-- Le parcours devient : inscription → lien de vérification → questionnaire.
-- Tant que l'adresse n'est pas confirmée, la base refuse la ville (Q1), les
-- réponses et la fin du questionnaire (erreur « email_not_verified »).
--
-- Les trois fonctions existantes sont renommées en *_core (plus appelables
-- depuis le site) et remplacées par des fonctions du même nom qui vérifient
-- l'adresse, puis appellent la version d'origine. Rien d'autre ne change :
-- finalize_registration valide toujours l'inscription quel que soit l'ordre,
-- donc les inscrits « questionnaire terminé » d'avant cette migration sont
-- validés dès qu'ils cliquent leur lien (déclencheur on_auth_user_email_confirmed).
--
-- Attention : une future migration qui ferait « create or replace » de
-- save_questionnaire, set_my_city ou complete_questionnaire doit modifier la
-- version *_core, sinon elle retirerait la vérification.
-- =============================================================================

create or replace function public.my_email_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select email_confirmed_at is not null from auth.users where id = auth.uid()), false);
$$;
revoke all on function public.my_email_verified() from public, anon;
grant execute on function public.my_email_verified() to authenticated;

-- --- Questionnaire : réponses ----------------------------------------------------
alter function public.save_questionnaire(jsonb) rename to save_questionnaire_core;
revoke all on function public.save_questionnaire_core(jsonb) from public, anon, authenticated;

create function public.save_questionnaire(p_answers jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.my_email_verified() then
    raise exception 'email_not_verified';
  end if;
  perform public.save_questionnaire_core(p_answers);
end;
$$;
revoke all on function public.save_questionnaire(jsonb) from public, anon;
grant execute on function public.save_questionnaire(jsonb) to authenticated;

-- --- Questionnaire : ville (Q1) --------------------------------------------------
alter function public.set_my_city(text, text, text, text, float8, float8, text) rename to set_my_city_core;
revoke all on function public.set_my_city_core(text, text, text, text, float8, float8, text) from public, anon, authenticated;

create function public.set_my_city(
  p_source_ref    text,
  p_name          text,
  p_country_code  text,
  p_country_name  text,
  p_lat           float8,
  p_lng           float8,
  p_admin_area    text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.my_email_verified() then
    raise exception 'email_not_verified';
  end if;
  return public.set_my_city_core(p_source_ref, p_name, p_country_code, p_country_name, p_lat, p_lng, p_admin_area);
end;
$$;
revoke all on function public.set_my_city(text, text, text, text, float8, float8, text) from public, anon;
grant execute on function public.set_my_city(text, text, text, text, float8, float8, text) to authenticated;

-- --- Questionnaire : fin ---------------------------------------------------------
alter function public.complete_questionnaire() rename to complete_questionnaire_core;
revoke all on function public.complete_questionnaire_core() from public, anon, authenticated;

create function public.complete_questionnaire()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.my_email_verified() then
    raise exception 'email_not_verified';
  end if;
  return public.complete_questionnaire_core();
end;
$$;
revoke all on function public.complete_questionnaire() from public, anon;
grant execute on function public.complete_questionnaire() to authenticated;

-- --- Rappel unique aux inscrits de l'ancien parcours ----------------------------
-- Fonction Edge « verify-reminder » : un seul e-mail par personne, daté ici.
alter table public.profiles add column if not exists verify_reminder_sent_at timestamptz;

-- --- Une adresse confirmée n'est plus « anonyme » -------------------------------
-- Le lien du rappel est un lien de connexion (magic link). Supabase Auth confirme
-- l'adresse, mais ne retire le statut « anonyme » que pour un changement d'e-mail.
-- Sans cette règle, la personne resterait « anonyme » et ne pourrait pas choisir
-- son mot de passe. S'exécute avant l'écriture : le jeton de session émis juste
-- après le clic voit déjà is_anonymous = false.
create or replace function public.auth_user_confirmed_not_anonymous()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_anonymous and new.email is not null and new.email_confirmed_at is not null then
    new.is_anonymous := false;
  end if;
  return new;
end;
$$;

drop trigger if exists before_auth_user_confirmed on auth.users;
create trigger before_auth_user_confirmed
  before update of email_confirmed_at on auth.users
  for each row execute function public.auth_user_confirmed_not_anonymous();
