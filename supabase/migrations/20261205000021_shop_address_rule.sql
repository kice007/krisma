-- =============================================================================
-- KRISMA · Waitlist — 21 : la ville vient de l'adresse, doublons comparés sur l'adresse (05/12/2026)
--
-- Constat (04/12) : deux fiches pour la même épicerie de Soisy-sous-Montmorency.
-- La première était rangée dans Paris (ville du membre) alors que le commerce est
-- à Soisy ; la recherche de doublons ne regardait que la ville de la fiche, et
-- exigeait des noms proches.
--
-- Nouvelle règle (toujours dans la même ville) :
--   - même adresse ET nom proche                 → doublon, jamais enregistré ;
--   - même adresse, nom différent                → « Est-ce le même ? » : si non, enregistré
--                                                   avec « doublon possible » pour l'équipe ;
--   - adresse proche (< 150 m) ET nom proche     → idem ;
--   - même nom (≥ 0,8) à moins de 1 km           → idem (faute de numéro, etc.) ;
--   - sinon                                      → enregistré.
-- « Même adresse » = même numéro + rue une fois nettoyés (casse, accents, « Av. »…),
-- ou repères à moins de 25 m. « Nom proche » = similarité ≥ 0,5, ou un nom contient l'autre.
--
-- Le formulaire déduit la ville de l'adresse choisie et refuse une autre ville que
-- celle du membre. Côté base : la fiche est rangée dans la ville du membre (déjà
-- vérifié) et son repère doit être à moins de 30 km du centre de cette ville.
-- Une adresse placée à la main (« Je ne trouve pas mon adresse ») est marquée pour
-- vérification ; sinon l'adresse doit contenir un numéro.
-- =============================================================================

alter table public.shops add column if not exists address_city text;
alter table public.shops add column if not exists address_manual boolean not null default false;
alter table public.shops add column if not exists possible_duplicate_of uuid references public.shops (id) on delete set null;

-- Adresse nettoyée pour la comparaison : première partie (numéro + rue), sans code
-- postal, minuscules, sans accents ni ponctuation, abréviations développées.
create or replace function public.norm_address(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
      regexp_replace(
        regexp_replace(
          translate(lower(split_part(coalesce(p, ''), ',', 1)),
                    'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ’''.-',
                    'aaaaaaceeeeiiiinooooouuuuyyoa    '),
          '\s\d{5}(\s.*)?$', ''),                    -- code postal et ville collés à la rue
        '(\d+)\s*(bis|ter|quater)\M', '\1\2', 'g'),
      '\m(av|ave)\M', 'avenue', 'g'),
      '\m(bd|bld|blvd|boul)\M', 'boulevard', 'g'),
      '\mr\M', 'rue', 'g'),
      '\mpl\M', 'place', 'g'),
      '\mch\M', 'chemin', 'g'),
      '\mrte\M', 'route', 'g'),
      '\mimp\M', 'impasse', 'g'),
      '\mall\M', 'allee', 'g'),
      '\m(fbg|fg)\M', 'faubourg', 'g'),
      '\mst\M', 'saint', 'g'),
      '\mste\M', 'sainte', 'g'),
      '\mrd\M', 'road', 'g'),
    '\s+', ' ', 'g'));
$$;

-- Noms proches : similarité ≥ 0,5, ou l'un contient l'autre (« Auchan » / « Auchan Soisy »).
create or replace function public.names_close(a text, b text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select extensions.similarity(lower(a), lower(b)) >= 0.5
      or (least(char_length(btrim(a)), char_length(btrim(b))) >= 4
          and (strpos(lower(a), lower(btrim(b))) > 0 or strpos(lower(b), lower(btrim(a))) > 0));
$$;

-- Doublon d'une fiche (proposée ou non) parmi les fiches de sa ville.
create or replace function public.find_shop_duplicate(
  p_city_id uuid, p_name text, p_address text, p_lat float8, p_lng float8, p_exclude uuid default null, p_before timestamptz default null
)
returns table (id uuid, same_address boolean, blocked boolean, name_sim real, dist float8)
language sql
stable
set search_path = ''
as $$
  select c.id, c.same_address, c.same_address and c.close as blocked, c.name_sim, c.dist
    from (
      select s.id,
             (public.distance_m(s.lat, s.lng, p_lat, p_lng) < 25
               or (public.norm_address(s.address) = public.norm_address(p_address)
                   and public.norm_address(p_address) ~ '\d')) as same_address,
             public.names_close(s.name, p_name) as close,
             extensions.similarity(lower(s.name), lower(p_name)) as name_sim,
             public.distance_m(s.lat, s.lng, p_lat, p_lng) as dist
        from public.shops s
       where s.city_id = p_city_id
         and s.status not in ('rejected', 'duplicate')
         and (p_exclude is null or s.id <> p_exclude)
         and (p_before is null or s.created_at < p_before)
    ) c
   where c.same_address
      or (c.close and c.dist < 150)
      or (c.name_sim >= 0.8 and c.dist < 1000)
   order by (c.same_address and c.close) desc, c.same_address desc, c.name_sim desc, c.dist asc
   limit 1;
$$;

-- Ancienne signature remplacée (les deux nouveaux paramètres ont une valeur par défaut :
-- l'ancien front continue de fonctionner pendant le déploiement).
drop function if exists public.propose_shop(text, public.shop_category, text, uuid, float8, float8, text, boolean);

create or replace function public.propose_shop(
  p_name          text,
  p_category      public.shop_category,
  p_address       text,
  p_city_id       uuid,
  p_lat           float8,
  p_lng           float8,
  p_details       text default null,
  p_force         boolean default false,
  p_address_city  text default null,
  p_manual        boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_city   public.cities;
  v_dup    record;
  v_shop   uuid;
  v_recent int;
  v_flag   uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select c.* into v_city from public.profiles p join public.cities c on c.id = p.city_id
   where p.id = v_uid and p.status = 'verified';
  if not found then
    if exists (select 1 from public.profiles where id = v_uid and status = 'verified') then
      raise exception 'not_my_city';
    end if;
    raise exception 'not_verified';
  end if;
  if not exists (select 1 from public.cities where id = p_city_id) then
    raise exception 'unknown_city';
  end if;
  if p_city_id <> v_city.id then
    raise exception 'not_my_city';
  end if;
  -- Le repère doit être dans les environs de la ville du membre
  if public.distance_m(v_city.lat, v_city.lng, p_lat, p_lng) > 30000 then
    raise exception 'not_my_city';
  end if;
  -- Adresse choisie dans la liste : un numéro est obligatoire
  if not coalesce(p_manual, false) and coalesce(p_address, '') !~ '\d' then
    raise exception 'address_number_required';
  end if;
  if char_length(btrim(coalesce(p_address, ''))) < 3 then
    raise exception 'address_required';
  end if;

  -- Garde-fou contre le spam (le nombre de commerces récompensés n'est pas plafonné)
  select count(*) into v_recent from public.shops
  where proposed_by = v_uid and created_at > now() - interval '24 hours';
  if v_recent >= 30 then
    raise exception 'rate_limited';
  end if;

  select d.*, s.name, s.address, s.category,
         case
           when s.status in ('partner', 'cashback_active') and not s.partner_public then 'validated'
           else s.status::text
         end as public_status,
         case when s.status = 'cashback_active' and s.partner_public then s.cashback_rate end as cashback_rate,
         (select count(*) from public.shop_votes v where v.shop_id = s.id) as votes,
         exists (select 1 from public.shop_votes v where v.shop_id = s.id and v.user_id = v_uid) as voted
    into v_dup
    from public.find_shop_duplicate(p_city_id, p_name, p_address, p_lat, p_lng) d
    join public.shops s on s.id = d.id;

  if found then
    -- Même adresse et nom proche : jamais enregistré, même en forçant
    if v_dup.blocked or not coalesce(p_force, false) then
      return jsonb_build_object(
        'result', 'duplicate_candidate',
        'shop', jsonb_build_object('id', v_dup.id, 'name', v_dup.name, 'address', v_dup.address,
                                   'category', v_dup.category, 'public_status', v_dup.public_status,
                                   'cashback_rate', v_dup.cashback_rate, 'votes', v_dup.votes,
                                   'voted', v_dup.voted, 'blocked', v_dup.blocked,
                                   'same_address', v_dup.same_address)
      );
    end if;
    -- « Ce n'est pas le même commerce » : enregistré, signalé à l'équipe
    v_flag := v_dup.id;
  end if;

  insert into public.shops (name, category, address, city_id, lat, lng, details, proposed_by,
                            address_city, address_manual, possible_duplicate_of)
  values (btrim(p_name), p_category, btrim(p_address), p_city_id, p_lat, p_lng, nullif(btrim(p_details), ''), v_uid,
          nullif(btrim(p_address_city), ''), coalesce(p_manual, false), v_flag)
  returning id into v_shop;

  -- +20 en attente, attribués à la validation par l'équipe
  insert into public.point_events (user_id, kind, source_id, shop_id, points, status)
  values (v_uid, 'shop', v_shop, v_shop, 20, 'pending');

  -- l'auteur soutient d'office son commerce (sans points de vote)
  insert into public.shop_votes (shop_id, user_id) values (v_shop, v_uid);

  return jsonb_build_object('result', 'created', 'shop_id', v_shop, 'flagged', v_flag is not null);
end;
$$;

-- -----------------------------------------------------------------------------
-- Admin : même règle pour le « doublon probable », adresse placée à la main
-- -----------------------------------------------------------------------------
drop function if exists public.admin_list_shops(text, text, int, int);

create function public.admin_list_shops(
  p_tab    text default 'review',
  p_search text default null,
  p_limit  int default 50,
  p_offset int default 0
)
returns table (
  id               uuid,
  name             text,
  category         public.shop_category,
  address          text,
  details          text,
  lat              float8,
  lng              float8,
  status           public.shop_status,
  partner_public   boolean,
  cashback_rate    numeric,
  review_note      text,
  city_id          uuid,
  city             text,
  country_name     text,
  proposer_id      uuid,
  proposer         text,
  proposer_city    text,
  created_at       timestamptz,
  votes            int,
  dup_id           uuid,
  dup_name         text,
  dup_address      text,
  dup_distance     int,
  duplicate_of     text,
  address_city     text,
  address_manual   boolean,
  dup_flagged      boolean,
  dup_same_address boolean,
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
    select s.*, c.name as city_name, c.country_name as c_country,
           o.id as d_id, o.name as d_name, o.address as d_address,
           public.distance_m(o.lat, o.lng, s.lat, s.lng)::int as d_dist,
           d.same_address as d_same
      from public.shops s
      join public.cities c on c.id = s.city_id
      left join lateral (
        -- doublon signalé à la proposition, sinon recherché avec la même règle
        select s.possible_duplicate_of as id,
               (public.distance_m(x.lat, x.lng, s.lat, s.lng) < 25
                 or public.norm_address(x.address) = public.norm_address(s.address)) as same_address
          from public.shops x
         where s.possible_duplicate_of is not null and x.id = s.possible_duplicate_of
           and x.status not in ('rejected', 'duplicate')
        union all
        select f.id, f.same_address
          from public.find_shop_duplicate(s.city_id, s.name, s.address, s.lat, s.lng, s.id, s.created_at) f
         where s.possible_duplicate_of is null
            or not exists (select 1 from public.shops x where x.id = s.possible_duplicate_of
                             and x.status not in ('rejected', 'duplicate'))
        limit 1
      ) d on s.status = 'proposed'
      left join public.shops o on o.id = d.id
     where (p_search is null or s.name ilike '%' || p_search || '%' or s.address ilike '%' || p_search || '%')
       and case coalesce(p_tab, 'review')
             when 'review' then s.status = 'proposed'
             when 'duplicates' then s.status = 'proposed' and d.id is not null
             else true end
  )
  select b.id, b.name, b.category, b.address, b.details, b.lat, b.lng, b.status, b.partner_public, b.cashback_rate,
         b.review_note, b.city_id, b.city_name, b.c_country, b.proposed_by,
         public.actor_label(b.proposed_by),
         (select c2.name from public.profiles p2 join public.cities c2 on c2.id = p2.city_id where p2.id = b.proposed_by),
         b.created_at,
         (select count(*)::int from public.shop_votes v where v.shop_id = b.id),
         b.d_id, b.d_name, b.d_address, b.d_dist,
         (select o.name from public.shops o where o.id = b.duplicate_of),
         b.address_city, b.address_manual, b.possible_duplicate_of is not null, coalesce(b.d_same, false),
         count(*) over ()
    from base b
   order by case when b.status = 'proposed' then 0 else 1 end, b.created_at asc
   limit least(greatest(p_limit, 1), 200)
  offset greatest(p_offset, 0);
end;
$$;

-- Droits (règle du README : révoquer avant d'accorder)
revoke execute on function public.norm_address(text), public.names_close(text, text),
  public.find_shop_duplicate(uuid, text, text, float8, float8, uuid, timestamptz) from public, anon, authenticated;
revoke execute on function
  public.propose_shop(text, public.shop_category, text, uuid, float8, float8, text, boolean, text, boolean),
  public.admin_list_shops(text, text, int, int)
from public, anon;
grant execute on function
  public.propose_shop(text, public.shop_category, text, uuid, float8, float8, text, boolean, text, boolean),
  public.admin_list_shops(text, text, int, int)
to authenticated;
