// Tests de la base waitlist sans Docker : applique les migrations dans PGlite
// (Postgres en WebAssembly) avec une imitation minimale de Supabase Auth,
// puis rejoue les parcours clés. Lancer : npm run test:db
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const here = dirname(fileURLToPath(import.meta.url));
const db = new PGlite({ extensions: { citext, pg_trgm } });

// --- Imitation de Supabase : schémas, rôles, auth.users, auth.uid() ---------
await db.exec(`
  create schema extensions;
  create schema auth;
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
  grant usage on schema public, extensions, auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    email_confirmed_at timestamptz,
    is_anonymous boolean not null default true,
    last_sign_in_at timestamptz,
    created_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant execute on function auth.uid() to anon, authenticated;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  grant execute on function auth.jwt() to anon, authenticated;
`);

const dir = join(here, "..", "migrations");
for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  await db.exec(readFileSync(join(dir, f), "utf8"));
  console.log("✓ migration", f);
}

// --- Outils ------------------------------------------------------------------
let passed = 0;
let failed = 0;
const ok = (cond, label) => {
  if (cond) { passed++; console.log("  ✓", label); }
  else { failed++; console.log("  ✗", label); }
};

/** Exécute une requête en tant qu'utilisateur (rôle authenticated) ou anonyme (uid null). */
// Niveau de session simulé : aal2 (code d'authentification validé) par défaut.
let AAL = "aal2";
async function as(uid, sql, params = []) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? ""]);
  await db.query("select set_config('request.jwt.claims', $1, false)", [uid ? JSON.stringify({ sub: uid, aal: AAL }) : ""]);
  await db.exec(uid ? "set role authenticated" : "set role anon");
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}
async function expectError(promise, code, label) {
  try { await promise; ok(false, `${label} (aucune erreur)`); }
  catch (e) { ok(String(e.message).includes(code), `${label} → ${code}${String(e.message).includes(code) ? "" : " (reçu : " + e.message + ")"}`); }
}
const one = async (uid, sql, params) => (await as(uid, sql, params))[0];
const rpc = async (uid, fn, args = {}) => {
  const keys = Object.keys(args);
  const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
  return (await one(uid, sql, Object.values(args))).r;
};
async function newAnonUser() {
  return (await db.query("insert into auth.users default values returning id")).rows[0].id;
}
async function confirmEmail(uid, email) {
  await db.query("update auth.users set email = $2, email_confirmed_at = now(), is_anonymous = false where id = $1", [uid, email]);
}
const PARIS = { p_source_ref: "relation/7444", p_name: "Paris", p_country_code: "fr", p_country_name: "France", p_lat: 48.8566, p_lng: 2.3522 };
const FULL = {
  situation: "employee", receive_frequency: "monthly", receive_countries: ["ci", "SN"],
  send_frequency: "never", send_countries: ["CI"], interest_transfers: "very",
  local_shop_frequency: "weekly", local_shop_spend: "100_249", interest_cashback: "fairly",
  services: ["account_card", "cashback"], willing_to_pay: "maybe", usage_intent: "primary",
};
async function register(uid, fullName, { code = null, email, confirmFirst = true } = {}) {
  const [first, ...rest] = fullName.split(" ");
  await rpc(uid, "start_registration", { p_first_name: first, p_last_name: rest.join(" "), p_accept_rules: true, p_consent_marketing: false, p_locale: "fr", p_referral_code: code });
  // Migration 23 : l'e-mail est vérifié avant le questionnaire.
  if (confirmFirst && email) await confirmEmail(uid, email);
  await rpc(uid, "set_my_city", PARIS);
  await rpc(uid, "save_questionnaire", { p_answers: JSON.stringify(FULL) });
  const res = await rpc(uid, "complete_questionnaire");
  if (!confirmFirst && email) await confirmEmail(uid, email);
  return res;
}
const total = async (uid) => (await db.query("select points from public.member_totals where id = $1", [uid])).rows[0]?.points ?? 0;

// --- Scénarios -----------------------------------------------------------------
console.log("\n1. Inscription standard (e-mail vérifié, puis questionnaire)");
const A = await newAnonUser();
const resA = await register(A, "Amina Kouassi", { email: "amina@gmail.com" });
ok(resA.status === "verified", "questionnaire terminé avec e-mail vérifié → inscription validée");
ok((await total(A)) === 170, "+170 points attribués");
await db.query("select public.finalize_registration($1)", [A]);
ok((await db.query("select count(*)::int n from public.point_events where user_id=$1 and kind='signup'", [A])).rows[0].n === 1, "pas de double attribution des 170 points");
const qA = (await db.query("select receive_countries, send_countries from public.questionnaire_responses where user_id=$1", [A])).rows[0];
ok(JSON.stringify(qA.receive_countries) === '["CI","SN"]', "pays normalisés en majuscules");
ok(qA.send_countries.length === 0, "« Jamais » efface les pays de la sous-question");
const codeA = (await db.query("select referral_code from public.profiles where id=$1", [A])).rows[0].referral_code;

console.log("\n2. Prénom et nom (migration 15)");
ok((await db.query("select pseudo, first_name, last_name from public.profiles where id=$1", [A])).rows[0].pseudo === "Amina K.", "nom public calculé « Amina K. »");
const B = await newAnonUser();
await expectError(rpc(B, "start_registration", { p_first_name: "A1", p_last_name: "Koné", p_accept_rules: true }), "first_name_invalid", "prénom avec chiffre refusé");
await expectError(rpc(B, "start_registration", { p_first_name: "Awa", p_last_name: "  ", p_accept_rules: true }), "last_name_invalid", "nom vide refusé");
await expectError(rpc(B, "start_registration", { p_first_name: "Awa", p_last_name: "Koné", p_accept_rules: false }), "rules_not_accepted", "règlement non accepté");

console.log("\n3. Parrainage (e-mail vérifié AVANT la fin du questionnaire)");
ok((await rpc(null, "get_referrer", { p_code: codeA.toLowerCase() })).pseudo === "Amina K.", "le code de parrainage affiche le pseudo du parrain");
const resB = await register(B, "Awa Koné", { code: codeA, email: "awa@gmail.com", confirmFirst: true });
ok(resB.status === "verified", "inscription validée directement à la fin du questionnaire");
ok((await total(B)) === 170, "filleul : +170");
ok((await total(A)) === 220, "parrain : +50");

console.log("\n4. Questionnaire incomplet");
const C = await newAnonUser();
await rpc(C, "start_registration", { p_first_name: "Kevin", p_last_name: "Coulibaly", p_accept_rules: true });
await confirmEmail(C, "kevin@gmail.com");
await rpc(C, "save_questionnaire", { p_answers: JSON.stringify({ situation: "student", receive_frequency: "rarely" }) });
const resC = await rpc(C, "complete_questionnaire");
ok(resC.status === "incomplete" && resC.missing.includes("q1") && resC.missing.includes("q3"), `questions manquantes : ${resC.missing.join(", ")}`);
await expectError(rpc(C, "save_questionnaire", { p_answers: JSON.stringify({ situation: "astronaut" }) }), "invalid_answer", "réponse hors liste refusée");

console.log("\n5. Anti-fraude du parrainage");
const E = await newAnonUser();
await register(E, "Promo Test", { code: codeA, email: "x7k2@tempmail.io" });
const evE = (await db.query("select status from public.point_events where kind='referral' and source_id=$1", [E])).rows[0];
ok(evE.status === "suspended", "e-mail jetable → points de parrainage suspendus");
ok((await total(A)) === 220, "les points suspendus ne comptent pas");

console.log("\n6. Commerces : proposition, doublon, validation");
const shop = { p_name: "Épicerie Chez Awa", p_category: "grocery", p_address: "14 rue Myrha, Paris", p_city_id: null, p_lat: 48.8867, p_lng: 2.3541 };
shop.p_city_id = (await db.query("select id from public.cities limit 1")).rows[0].id;
await expectError(rpc(C, "propose_shop", shop), "not_verified", "membre non vérifié");
const s1 = await rpc(B, "propose_shop", shop);
const F0 = A;
ok(s1.result === "created", "commerce créé");
ok((await db.query("select status from public.point_events where kind='shop' and source_id=$1", [s1.shop_id])).rows[0].status === "pending", "+20 en attente de vérification");
const pub=await as(null, "select * from public.get_map_shops($1)", [shop.p_city_id]);
ok(pub.length === 1 && pub[0].public_status === "proposed", "commerce proposé visible par tous en « Proposé »");
ok((await rpc(F0, "toggle_shop_vote", { p_shop_id: s1.shop_id })).voted === true, "un autre membre peut soutenir un commerce proposé");
await rpc(F0, "toggle_shop_vote", { p_shop_id: s1.shop_id });
const dup = await rpc(A, "propose_shop", { ...shop, p_name: "Epicerie chez awa", p_lat: 48.88675 });
ok(dup.result === "duplicate_candidate" && dup.shop.id === s1.shop_id, "nom proche à moins de 80 m → doublon proposé");
ok(dup.shop.blocked === true, "même adresse et nom proche → doublon bloqué");
const s2try = await rpc(A, "propose_shop", { ...shop, p_name: "Alimentation Myrha", p_lat: 48.88675 });
ok(s2try.result === "duplicate_candidate" && s2try.shop.blocked === false && s2try.shop.same_address === true, "même adresse, autre nom → « Est-ce le même ? »");
const s2 = await rpc(A, "propose_shop", { ...shop, p_name: "Alimentation Myrha", p_lat: 48.88675, p_force: true });
ok(s2.result === "created" && s2.flagged === true, "« Ce n'est pas le même commerce » → création, signalée à l'équipe");

const D = await newAnonUser();
await confirmEmail(D, "ivan@krisma.com");
await db.query("insert into public.user_roles (user_id, role) values ($1, 'super_admin')", [D]);
await expectError(rpc(B, "admin_review_shop", { p_shop_id: s1.shop_id, p_decision: "validate" }), "forbidden", "un membre ne peut pas valider");
await rpc(D, "admin_review_shop", { p_shop_id: s1.shop_id, p_decision: "validate" });
ok((await total(B)) === 190, "validation → +20 attribués à l'auteur");
ok((await db.query("select count(*)::int n from public.email_outbox where template='shop_validated'")).rows[0].n === 1, "e-mail « commerce validé » mis en file");
await rpc(D, "admin_review_shop", { p_shop_id: s2.shop_id, p_decision: "duplicate", p_duplicate_of: s1.shop_id });
ok((await db.query("select status from public.point_events where kind='shop' and source_id=$1", [s2.shop_id])).rows[0].status === "revoked", "doublon → points annulés");
ok((await db.query("select count(*)::int n from public.shop_votes where shop_id=$1", [s1.shop_id])).rows[0].n === 2, "soutiens du doublon reportés sur la fiche d'origine");

console.log("\n7. Carte publique et votes");
await rpc(D, "admin_set_shop_status", { p_shop_id: s1.shop_id, p_status: "cashback_active", p_cashback_rate: 5 });
let map = await as(null, "select * from public.get_map_shops($1)", [shop.p_city_id]);
ok(map.length === 1 && map[0].public_status === "validated", "partenariat non affiché sans l'accord du commerçant");
await rpc(D, "admin_set_shop_status", { p_shop_id: s1.shop_id, p_status: "cashback_active", p_partner_public: true });
map = await as(null, "select * from public.get_map_shops($1)", [shop.p_city_id]);
ok(map[0].public_status === "cashback_active" && Number(map[0].cashback_rate) === 5, "avec accord : « Cashback actif · 5 % »");
const v1 = await rpc(E, "toggle_shop_vote", { p_shop_id: s1.shop_id });
const v2 = await rpc(E, "toggle_shop_vote", { p_shop_id: s1.shop_id });
ok(v1.voted === true && v2.voted === false, "un vote, puis retrait du vote");
ok((await total(E)) === 170, "vote retiré → les 5 points du vote sont retirés");
const cities = await as(null, "select * from public.get_map_cities(null)");
ok(cities[0].name === "Paris" && cities[0].partners === 1, "liste des villes avec compteurs");

console.log("\n8. Classement et égalités");
const F = await newAnonUser(); await register(F, "Fatou Sow", { email: "fatou@gmail.com" });
const G = await newAnonUser(); await register(G, "Zaneb Elidrissi", { email: "zaneb@gmail.com" });
const board = await as(null, "select * from public.get_leaderboard(null, 50, 0)");
ok(board[0].pseudo === "Amina K." && board[0].rank === 1n || board[0].rank === 1, "1er : Amina K.");
const tied = board.filter((r) => r.points === 170);
ok(tied.length === 3 && new Set(tied.map((r) => Number(r.rank))).size === 3, "ex æquo : chacun a son propre rang");
const seed8 = (await db.query("select tiebreak_seed s from public.campaign_settings")).rows[0].s;
const hash8 = (await db.query("select pseudo::text p from public.profiles where pseudo::text = any($1) order by md5($2 || id::text)", [tied.map((r) => r.pseudo), seed8])).rows.map((r) => r.p);
ok(tied.map((r) => r.pseudo).join(",") === hash8.join(","), "à points égaux et sans autre critère : tirage au sort reproductible, jamais la date de validation");
const top = await rpc(null, "get_top_threshold", { p_size: 3 });
ok(top.in_top === 3, `top 3 strict → ${top.in_top} membres dans le top`);
const rich = board.slice(0, 3).filter((r) => r.points >= 500).length;
ok(top.eligible === rich && top.min_points === 500, `récompensés = top 3 avec 500 pts ou plus → ${top.eligible}`);
ok(top.threshold === Math.max(500, top.cutoff), `seuil affiché = max(500, ${top.cutoff}) → ${top.threshold}`);
const full = await rpc(null, "get_top_threshold", { p_size: 1000 });
ok(full.cutoff === 0 && full.threshold === 500, "top pas encore plein : seuil = 500 pts");
ok(!("email" in board[0]), "le classement public n'expose pas d'e-mail");

console.log("\n9. Sécurité (RLS et droits)");
const rows = await as(B, "select pseudo from public.profiles");
ok(rows.length === 1 && rows[0].pseudo === "Awa K.", "un membre ne lit que son propre profil");
await expectError(as(B, "insert into public.point_events (user_id, kind, source_id, points, status) values ($1,'signup',$1,170,'awarded')", [B]), "permission denied", "écriture directe dans les points refusée");
await expectError(as(B, "select public.finalize_registration($1)", [B]), "permission denied", "fonction interne non appelable");
await expectError(as(null, "select * from public.member_ranking"), "permission denied", "vues internes non exposées");
await expectError(rpc(B, "admin_overview"), "forbidden", "statistiques réservées à l'équipe");
const ov = await rpc(D, "admin_overview");
ok(ov.verified === 5 && ov.shops_to_review === 0, "vue d'ensemble admin");
const users = await as(D, "select * from public.admin_list_users(null, null, null, true, 50, 0)");
ok(users.length === 1 && users[0].pseudo === "Amina K.", "filtre « suspects » : le parrain dont un filleul est suspendu");

console.log("\n10. Corrections par l'équipe");
const evId = (await db.query("select id from public.point_events where kind='referral' and source_id=$1", [E])).rows[0].id;
await expectError(rpc(D, "admin_set_point_status", { p_event_id: evId, p_status: "awarded", p_reason: "" }), "reason_required", "motif obligatoire");
await rpc(D, "admin_set_point_status", { p_event_id: evId, p_status: "revoked", p_reason: "Fraude confirmée" });
ok((await db.query("select count(*)::int n from public.point_event_history where event_id=$1", [evId])).rows[0].n === 2, "historique conservé (suspendu → annulé)");
await rpc(D, "admin_set_user_suspended", { p_user_id: E, p_suspended: true, p_reason: "Fraude" });
ok((await as(null, "select * from public.get_leaderboard(null, 50, 0)")).every((r) => r.pseudo !== "Promo T."), "membre suspendu retiré du classement");
const flagged = await as(D, "select * from public.admin_list_users(null, null, null, true, 50, 0)");
ok(flagged.length === 1 && flagged[0].email === "x7k2@tempmail.io", "suspects : le membre suspendu (le parrain sort de la liste une fois la fraude tranchée)");
ok((await db.query("select count(*)::int n from public.admin_audit_log")).rows[0].n >= 5, "opérations sensibles journalisées");

console.log("\n11. Tableau de bord");
const dash = await rpc(A, "get_my_dashboard");
ok(dash.points === 220 && Number(dash.rank) === 1, "points et rang");
ok(dash.referral_code === codeA, "lien de parrainage disponible une fois vérifié");
ok(dash.referees.length === 2, "liste des filleuls");
ok(dash.history.length === 5, "historique des points (inscription, 2 parrainages, commerce annulé, vote retiré)");
const dashC = await rpc(C, "get_my_dashboard");
ok(dashC.referral_code === null, "pas de lien de parrainage avant validation");

const stats = await rpc(D, "admin_questionnaire_stats");
ok(stats.situation.employee === 4 && stats.services.cashback === 4, "statistiques du questionnaire");

console.log("\n12. Espace membre (migration 5)");
const dash2 = await rpc(A, "get_my_dashboard");
ok(dash2.email === "amina@gmail.com" && dash2.notify_points === true && dash2.city.country_name === "France", "tableau de bord : e-mail, préférences, ville complète");
ok(dash2.rank_week_ago === null, "pas de rang d'il y a 7 jours pour un membre validé aujourd'hui");
await db.query("update public.profiles set verified_at = now() - interval '10 days' where id = $1", [G]);
await db.query("update public.point_events set created_at = now() - interval '10 days' where user_id = $1", [G]);
ok(Number((await rpc(G, "get_my_dashboard")).rank_week_ago) === 1, "rang d'il y a 7 jours (seul membre validé à cette date)");
ok((await rpc(null, "get_leaderboard_meta", {})).members === 4, "nombre de membres classés");
await expectError(rpc(B, "update_my_name", { p_first_name: "Awa", p_last_name: "K0né" }), "last_name_invalid", "nom invalide");
ok((await rpc(B, "update_my_name", { p_first_name: " awa  ", p_last_name: "N'Guessan" })) === "awa N.", "nom modifié (espaces nettoyés)");
await rpc(B, "update_my_name", { p_first_name: "Awa", p_last_name: "Koné" });
await rpc(B, "update_my_settings", { p_locale: "en", p_notify_points: false });
const prefsB = (await db.query("select locale, notify_points, consent_marketing from public.profiles where id = $1", [B])).rows[0];
ok(prefsB.locale === "en" && prefsB.notify_points === false && prefsB.consent_marketing === false, "réglages enregistrés, le reste inchangé");
const before = await total(A);
await rpc(B, "delete_my_account");
ok((await db.query("select count(*)::int n from auth.users where id = $1", [B])).rows[0].n === 0, "compte supprimé");
ok((await total(A)) === before - 50, "le parrain perd les 50 points du filleul supprimé");
ok((await db.query("select proposed_by from public.shops where id = $1", [s1.shop_id])).rows[0].proposed_by === null, "les commerces proposés restent, sans auteur");
await expectError(as(B, "select public.rank_at($1, now())", [B]), "permission denied", "fonction interne de rang non appelable");

console.log("\n13. KRISMA Map et export (migration 7)");
const mapRows = await as(null, "select * from public.get_map_shops($1)", [shop.p_city_id]);
ok(mapRows.length === 1 && mapRows[0].proposer === null && mapRows[0].address.includes("Myrha"), "fiche publique : adresse, auteur supprimé masqué");
const lyon = await rpc(A, "ensure_city", { p_source_ref: "relation/120965", p_name: "Lyon", p_country_code: "fr", p_country_name: "France", p_lat: 45.764, p_lng: 4.8357 });
ok(typeof lyon === "string" && (await rpc(A, "get_my_dashboard")).city.name === "Paris", "ville d'un commerce créée sans changer la ville du membre");
await expectError(rpc(C, "ensure_city", { p_source_ref: "relation/1", p_name: "X", p_country_code: "fr", p_country_name: "France", p_lat: 0, p_lng: 0 }), "not_verified", "ville réservée aux membres vérifiés");
await expectError(rpc(A, "propose_shop", { p_name: "Boulangerie Teranga", p_category: "bakery", p_address: "3 rue de la République, Lyon", p_city_id: lyon, p_lat: 45.7601, p_lng: 4.8357 }), "not_my_city", "proposition hors de sa ville refusée");
const paris = shop.p_city_id;
await db.query("update public.profiles set city_id = $1 where id in ($2, $3)", [lyon, A, F]);
const created = await rpc(A, "propose_shop", { p_name: "Boulangerie Teranga", p_category: "bakery", p_address: "3 rue de la République, Lyon", p_city_id: lyon, p_lat: 45.7601, p_lng: 4.8357 });
ok(created.result === "created", "commerce proposé dans une autre ville");
await db.query("update public.shops set status = 'partner', partner_public = false where id = $1", [created.shop_id]);
const dupL = await rpc(F, "propose_shop", { p_name: "Boulangerie Teranga", p_category: "bakery", p_address: "3 rue de la République", p_city_id: lyon, p_lat: 45.76012, p_lng: 4.8357 });
ok(dupL.result === "duplicate_candidate" && dupL.shop.public_status === "validated" && dupL.shop.category === "bakery" && dupL.shop.voted === false, "doublon : partenariat non public masqué, catégorie et vote");
ok((await as(A, "select * from public.get_map_shops($1)", [lyon]))[0].proposer === "Amina K.", "auteur affiché sur la carte");
await db.query("update public.profiles set city_id = $1 where id in ($2, $3)", [paris, A, F]);
const exp = await rpc(A, "export_my_data");
ok(exp.profile.city_name === "Paris" && exp.votes.some((v) => v.shop === "Boulangerie Teranga") && exp.points.some((e) => e.label === "Boulangerie Teranga"), "export lisible : ville, commerces soutenus, libellés des points");
await expectError(as(null, "select public.ensure_city('a','b','fr','c',0,0)"), "permission denied", "ensure_city non appelable par un visiteur");

console.log("\n14. Doublons élargis (migration 8)");
const bmk = { p_name: "BMK Paris-Bamako", p_category: "restaurant", p_address: "14 Rue de la Fidélité, 75010 Paris, France", p_city_id: shop.p_city_id, p_lat: 48.8537739, p_lng: 2.3460102 };
ok((await rpc(A, "propose_shop", bmk)).result === "created", "premier BMK créé");
const bmk2 = await rpc(G, "propose_shop", { ...bmk, p_lat: 48.8536405, p_lng: 2.3486066 });
ok(bmk2.result === "duplicate_candidate" && bmk2.shop.name === "BMK Paris-Bamako", "même nom et même adresse à ~190 m → doublon (cas réel)");
const bmk3 = await rpc(G, "propose_shop", { ...bmk, p_address: "40 rue inconnue", p_lat: 48.8575, p_lng: 2.3460102 });
ok(bmk3.result === "duplicate_candidate" && bmk3.shop.blocked === false, "même nom à ~420 m, adresse différente → « Est-ce le même ? »");
const far = await rpc(G, "propose_shop", { ...bmk, p_address: "12 avenue de Clichy", p_lat: 48.8880, p_lng: 2.3200 });
ok(far.result === "created", "même nom à plusieurs km, autre adresse → nouvelle fiche (autre établissement)");
const other = await rpc(G, "propose_shop", { ...bmk, p_name: "Chez Fatou Traiteur", p_lat: 48.8537, p_lng: 2.3461 });
ok(other.result === "duplicate_candidate" && other.shop.blocked === false && other.shop.same_address === true, "autre nom à la même adresse → « Est-ce le même ? » (migration 21)");

console.log("\n15. Doublon exact non contournable (migration 9)");
const exact = await rpc(G, "propose_shop", { ...bmk, p_lat: 48.8700, p_lng: 2.3700, p_force: true });
ok(exact.result === "duplicate_candidate" && exact.shop.blocked === true, "même nom + même adresse, repère déplacé à ~2 km et « forcer » → toujours refusé");
const nBmk = (await db.query("select count(*)::int n from public.shops where name = 'BMK Paris-Bamako' and status not in ('rejected','duplicate')")).rows[0].n;
ok(nBmk === 2, "aucune fiche BMK supplémentaire enregistrée (la 2e est l'autre établissement, à plusieurs km)");
const near = await rpc(G, "propose_shop", { ...bmk, p_name: "BMK Paris Bamako Traiteur", p_address: "20 rue du Faubourg Saint-Denis", p_lat: 48.8540, p_lng: 2.3462 });
ok(near.result === "duplicate_candidate" && near.shop.blocked === false, "nom proche, autre adresse → doublon possible, mais contournable");
const forced = await rpc(G, "propose_shop", { ...bmk, p_name: "BMK Paris Bamako Traiteur", p_address: "20 rue du Faubourg Saint-Denis", p_lat: 48.8540, p_lng: 2.3462, p_force: true });
ok(forced.result === "created", "cas ambigu : « ce n'est pas le même commerce » crée la fiche");

console.log("\n16. Administration (migration 10)");
ok((await rpc(D, "my_staff_role")) === "super_admin", "rôle du membre connecté");
ok((await rpc(A, "my_staff_role")) === null, "un membre sans rôle n'a pas de rôle d'équipe");
const ov2 = await rpc(D, "admin_overview", { p_days: 30 });
ok(ov2.daily.length === 30 && Array.isArray(ov2.cities) && ov2.answers.total >= 1, "vue d'ensemble : 30 jours, villes, réponses");
const mem = await as(D, "select * from public.admin_list_members(null, null, null, null, true, 50, 0)");
const e = mem.find((m) => m.pseudo === "Promo Test");
ok(e && e.flags.includes("disposable_email") && Number(e.total) === mem.length, "membres suspects : e-mail jetable signalé, total renvoyé");
const det = await rpc(D, "admin_member_detail", { p_user: A });
ok(det.email === "amina@gmail.com" && det.events.length >= 3 && det.questionnaire.situation === "employee", "fiche membre complète");
const dups = await as(D, "select * from public.admin_list_shops('duplicates', null, 50, 0)");
ok(dups.some((x) => x.name === "BMK Paris Bamako Traiteur" && x.dup_name === "BMK Paris-Bamako"), "onglet doublons : doublon probable et fiche d'origine");
const counts = await rpc(D, "admin_shop_counts");
ok(counts.review >= 1 && counts.duplicates >= 1, "compteurs des onglets commerces");
const pts = await as(D, "select * from public.admin_list_points('revoked', null, 50, 0)");
ok(pts.some((x) => x.actor === "ivan"), "historique des points : auteur de l'annulation");
ok((await rpc(D, "admin_points_summary")).revoked_month >= 1, "résumé des points");
const audit = await as(D, "select * from public.admin_list_audit(50)");
ok(audit.length >= 5 && audit.some((x) => x.action === "user_suspend" && x.target === "Promo T."), "journal lisible (cible nommée)");

// Équipe : invitation d'une personne sans compte, appliquée à la confirmation de l'adresse
ok((await rpc(D, "admin_invite_member", { p_email: "Yao@Krisma.io", p_role: "moderator" })) === "invited", "invitation enregistrée");
const yao = (await db.query("insert into auth.users (email) values ('yao@krisma.io') returning id")).rows[0].id;
await db.query("update auth.users set email_confirmed_at = now(), is_anonymous = false where id = $1", [yao]);
ok((await rpc(yao, "my_staff_role")) === "moderator", "rôle appliqué à la première connexion");
ok((await rpc(D, "admin_invite_member", { p_email: "fatou@gmail.com", p_role: "admin" })) === "granted", "membre existant : rôle donné immédiatement");
await expectError(rpc(yao, "admin_invite_member", { p_email: "x@krisma.io", p_role: "admin" }), "forbidden", "un modérateur ne gère pas l'équipe");
await expectError(rpc(D, "admin_set_member_role", { p_user: D, p_role: "moderator" }), "cannot_change_self", "on ne change pas son propre rôle");
await expectError(rpc(yao, "admin_set_point_status", { p_event_id: evId, p_status: "awarded", p_reason: "test" }), "forbidden", "un modérateur ne corrige pas les points");
await expectError(rpc(yao, "admin_set_user_suspended", { p_user_id: A, p_suspended: true }), "forbidden", "un modérateur ne suspend pas");
const team = await rpc(D, "admin_list_team");
ok(team.members.length === 3 && team.members[0].role === "super_admin" && team.invites.length === 0, "liste de l'équipe");
await rpc(D, "admin_remove_member", { p_user: yao });
ok((await rpc(yao, "my_staff_role")) === null, "retrait d'un membre de l'équipe");

// Exports réservés aux admins
await expectError(as(A, "select * from public.admin_export_members()"), "forbidden", "export des membres refusé hors équipe");
const exportRows = await as(D, "select * from public.admin_export_members()");
ok(exportRows.length >= 4 && exportRows.some((x) => x.situation === "employee"), "export des membres avec réponses");
// Un membre passe à 500 pts ou plus (7 parrainages fictifs) pour tester le minimum
await db.exec(`insert into public.point_events (user_id, kind, source_id, points, status, awarded_at)
  select '${A}', 'referral', gen_random_uuid(), 50, 'awarded', now() from generate_series(1, 7)`);
const rankAll = await as(D, "select * from public.admin_export_ranking(1000)");
const allRanks = (await db.query("select rank, points from public.member_ranking order by rank")).rows;
const expected = allRanks.filter((r) => r.points >= 500).length;
ok(expected >= 1 && rankAll.length === expected && rankAll.every((r) => r.points >= 500), `export final : seulement les membres à 500 pts ou plus (${rankAll.length} sur ${allRanks.length})`);
const rankRows = await as(D, "select * from public.admin_export_ranking(2)");
ok(rankRows.length <= 2 && rankRows.every((r) => Number(r.rank) <= 2 && r.points >= 500), "export final : top 2 ET 500 pts, sans ex æquo en plus");await expectError(as(null, "select public.admin_list_team()"), "permission denied", "fonctions admin fermées aux visiteurs");

console.log("\n17. File d'e-mails (migration 11)");
const svc = async (sql, params = []) => {
  await db.exec("set role service_role");
  try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
};
const queued = (await db.query("select count(*)::int n from public.email_outbox where status = 'queued'")).rows[0].n;
const batch = await svc("select * from public.claim_email_batch(100)");
ok(batch.length === queued && batch.length >= 3, `lot réservé : ${batch.length} e-mail(s) en attente`);
ok(batch.every((b) => b.email && b.locale && b.pseudo), "chaque e-mail a son destinataire, sa langue et son pseudo");
ok((await svc("select * from public.claim_email_batch(100)")).length === 0, "un e-mail réservé n'est pas repris tout de suite");
const w = batch.find((b) => b.template === "welcome");
await svc("select public.finish_email($1, 'sent')", [w.id]);
const f = batch.find((b) => b.id !== w.id);
await svc("select public.finish_email($1, 'failed', 'timeout')", [f.id]);
const st = (await db.query("select id, status, sent_at, last_error from public.email_outbox where id in ($1, $2) order by id", [w.id, f.id])).rows;
ok(st.find((x) => x.id === w.id).status === "sent" && st.find((x) => x.id === w.id).sent_at, "e-mail envoyé marqué « sent »");
ok(st.find((x) => x.id === f.id).status === "queued" && st.find((x) => x.id === f.id).last_error === "timeout", "échec : remis en file pour un nouvel essai");
await expectError(as(D, "select * from public.claim_email_batch(10)"), "permission denied", "la file n'est pas accessible depuis le navigateur");
// Parrainage suspendu puis attribué par l'équipe → e-mail au parrain
const susp = (await db.query("insert into public.point_events (user_id, kind, source_id, points, status) values ($1, 'referral', $2, 50, 'suspended') returning id", [G, F])).rows[0].id;
const before11 = (await db.query("select count(*)::int n from public.email_outbox where template = 'referral_awarded' and user_id = $1", [G])).rows[0].n;
await rpc(D, "admin_set_point_status", { p_event_id: susp, p_status: "awarded", p_reason: "Vérifié manuellement" });
const after11 = (await db.query("select count(*)::int n from public.email_outbox where template = 'referral_awarded' and user_id = $1", [G])).rows[0].n;
ok(after11 === before11 + 1, "parrainage débloqué par l'équipe : e-mail « parrainage validé » mis en file");

console.log("\n18. Axe des inscriptions (migration 12)");
const ov12 = await rpc(D, "admin_overview", { p_days: 30 });
const today = new Date().toISOString().slice(0, 10);
ok(ov12.daily.length === 30 && ov12.daily[0].day === today && ov12.daily[0].total > 0, "campagne d'un jour : la première barre (à gauche) est aujourd'hui");
ok(ov12.daily[1].future === true && ov12.daily[29].total === 0, "les jours suivants sont vides et marqués « à venir »");
await db.query("update public.profiles set created_at = now() - interval '45 days' where id = $1", [A]);
const ov12b = await rpc(D, "admin_overview", { p_days: 30 });
ok(ov12b.daily[29].day === today && ov12b.daily.every((d) => !d.future), "campagne plus longue que la période : les 30 derniers jours, aujourd'hui à droite");

console.log("\n19. Votes à 5 points, ville du membre, classement strict (migration 14)");
const H = await newAnonUser(); await register(H, "Hawa Diallo", { email: "hawa@gmail.com" });
const shopP = (await rpc(G, "propose_shop", { p_name: "Salon Nappy Queen", p_category: "hair_salon", p_address: "8 rue Polonceau, Paris", p_city_id: paris, p_lat: 48.8862, p_lng: 2.3532 })).shop_id;
ok((await db.query("select count(*)::int n from public.point_events where kind='vote' and user_id=$1", [G])).rows[0].n === 0, "le soutien automatique de l'auteur ne rapporte pas de points de vote");
await rpc(H, "toggle_shop_vote", { p_shop_id: shopP });
ok((await total(H)) === 175, "vote → +5 points immédiatement");
await rpc(H, "toggle_shop_vote", { p_shop_id: shopP });
ok((await total(H)) === 170, "vote retiré → −5");
await rpc(H, "toggle_shop_vote", { p_shop_id: shopP });
ok((await total(H)) === 175 && (await db.query("select count(*)::int n from public.point_events where kind='vote' and user_id=$1", [H])).rows[0].n === 1, "revote → points rendus, sans doublon dans le registre");
await expectError(rpc(H, "toggle_shop_vote", { p_shop_id: created.shop_id }), "not_my_city", "vote hors de sa ville refusé");
await rpc(D, "admin_review_shop", { p_shop_id: shopP, p_decision: "reject" });
ok((await total(H)) === 170, "commerce refusé → points des votes retirés");
await db.query("update public.shops set status = 'validated' where id = $1", [shopP]);
ok((await total(H)) === 175, "refus annulé par l'équipe → points rendus");
const hist = (await rpc(H, "get_my_dashboard")).history.find((x) => x.kind === "vote");
ok(hist && hist.label === "Salon Nappy Queen" && hist.points === 5, "historique : vote · Salon Nappy Queen · +5");
await expectError(as(H, "select public.vote_source_id($1, $1)", [H]), "permission denied", "fonction interne non appelable");
await db.query("update public.profiles set verified_at = now() - interval '1 hour' where id = $1", [H]);
const I = await newAnonUser(); await register(I, "Issa Traoré", { email: "issa@gmail.com" });
await rpc(I, "toggle_shop_vote", { p_shop_id: shopP });
const lb = await as(null, "select * from public.get_leaderboard(null, 50, 0)");
const rH = Number(lb.find((r) => r.pseudo === "Hawa D.").rank), rI = Number(lb.find((r) => r.pseudo === "Issa T.").rank);
const hFirst = (await db.query("select md5(s.tiebreak_seed || $1::text) < md5(s.tiebreak_seed || $2::text) as f from public.campaign_settings s", [H, I])).rows[0].f;
ok(Math.abs(rH - rI) === 1 && (rH < rI) === hFirst, "175 points et 1 vote chacun : côte à côte, départagés par tirage (pas par la date de validation)");
ok(new Set(lb.map((r) => Number(r.rank))).size === lb.length, "aucun rang partagé dans tout le classement");

console.log("\n20. Chiffres publics (migration 15)");
const pub15 = await rpc(null, "get_public_stats");
ok(Number(pub15.members) >= 5 && Number(pub15.countries) === 1 && pub15.latest.length === 5, `compteur public : ${pub15.members} inscrits, ${pub15.countries} pays`);
ok(pub15.latest.every((x) => /^\S+ \S\.$/.test(x.name) && !("city" in x)), "derniers inscrits : « Prénom N. », sans ville");
ok(Number(pub15.today) >= 1, "inscrits validés aujourd'hui");
const nm = await rpc(B ? A : A, "get_my_name");
ok(nm.first_name === "Amina" && nm.last_name === "Kouassi", "le membre lit son prénom et son nom");
const det15 = await rpc(D, "admin_member_detail", { p_user: A });
ok(det15.first_name === "Amina" && det15.last_name === "Kouassi", "fiche admin : nom complet");
const found15 = await as(D, "select * from public.admin_list_members('Kouassi', null, null, null, false, 50, 0)");
ok(found15.length === 1 && found15[0].pseudo === "Amina Kouassi", "recherche admin par nom de famille");

await expectError(rpc(A, "set_my_city", PARIS), "city_locked", "ville verrouillée après la validation");
await rpc(A, "mark_password_set");
ok((await rpc(A, "get_my_name")).password_set === true, "mot de passe marqué comme choisi");
await expectError(as(null, "select public.mark_password_set()"), "permission denied", "mark_password_set fermé aux visiteurs");

console.log("\n21. Pays d'origine (migration 16)");
const J = await newAnonUser(); await register(J, "Jamila Benali", { email: "jamila@gmail.com" });
ok((await rpc(J, "get_my_origin_country")) === null, "inscrite sans pays d'origine : non renseigné");
await expectError(rpc(J, "save_questionnaire", { p_answers: JSON.stringify({ origin_country: "ma" }) }), "questionnaire_locked", "questionnaire verrouillé après validation");
await rpc(J, "set_my_origin_country", { p_country: "ma" });
ok((await rpc(J, "get_my_origin_country")) === "MA", "pays d'origine renseigné depuis l'espace (majuscules)");
await expectError(rpc(J, "set_my_origin_country", { p_country: "Maroc" }), "invalid_answer", "code pays invalide refusé");
const L = await newAnonUser();
await rpc(L, "start_registration", { p_first_name: "Lamine", p_last_name: "Diop", p_accept_rules: true, p_consent_marketing: false, p_locale: "fr", p_referral_code: null });
await confirmEmail(L, "lamine@gmail.com");
await rpc(L, "save_questionnaire", { p_answers: JSON.stringify({ origin_country: "sn" }) });
ok((await rpc(L, "get_my_origin_country")) === "SN", "pays d'origine enregistré par le questionnaire");
await expectError(rpc(L, "save_questionnaire", { p_answers: JSON.stringify({ origin_country: "SEN" }) }), "invalid_answer", "code à 3 lettres refusé");
const qs16 = await rpc(D, "admin_questionnaire_stats");
ok(Number(qs16.origin_country.MA) === 1 && !qs16.origin_country.SN, "statistique admin par pays d'origine (membres validés seulement)");
ok(Number(qs16.origin_missing) >= 1, `membres validés sans pays d'origine : ${qs16.origin_missing}`);
await expectError(as(null, "select public.set_my_origin_country('CI')"), "permission denied", "set_my_origin_country fermé aux visiteurs");
await expectError(rpc(A, "admin_questionnaire_stats"), "forbidden", "statistiques réservées à l'équipe");

console.log("\n22. Chat visiteurs → équipe (migration 17)");
const tokV = "v".repeat(20) + "-visiteur-anonyme-0001";
const tokM = "m".repeat(20) + "-membre-amina-0000001";
await expectError(rpc(null, "chat_send", { p_token: "court", p_body: "Bonjour" }), "invalid_token", "jeton trop court refusé");
await expectError(rpc(null, "chat_send", { p_token: tokV, p_body: "   " }), "invalid_message", "message vide refusé");
await expectError(rpc(null, "chat_send", { p_token: tokV, p_body: "Salut", p_email: "pas-un-mail" }), "invalid_email", "e-mail invalide refusé");
const c1 = await rpc(null, "chat_send", { p_token: tokV, p_body: "Combien coûtera KRISMA par mois ?", p_email: "Visiteur@Mail.com", p_page: "/", p_locale: "fr" });
ok(c1.status === "open" && c1.messages.length === 1 && c1.messages[0].from === "visitor", "visiteur anonyme : question envoyée");
const thV = (await db.query("select * from public.chat_threads where token_hash = public.chat_token_hash($1)", [tokV])).rows[0];
ok(thV.user_id === null && thV.email === "visiteur@mail.com" && thV.topic === "pricing", `anonyme, e-mail facultatif gardé, sujet deviné : ${thV.topic}`);
ok(!(await db.query("select count(*)::int n from public.chat_threads where token_hash = $1", [tokV])).rows[0].n, "le jeton n'est pas stocké en clair");
await rpc(A, "chat_send", { p_token: tokM, p_body: "Mon parrainage n'apparaît pas dans mes points", p_page: "/espace" });
const thM = (await db.query("select * from public.chat_threads where token_hash = public.chat_token_hash($1)", [tokM])).rows[0];
ok(thM.user_id === A && thM.email === null && thM.topic === "waitlist_points", "inscrit : profil joint, pas d'e-mail stocké, sujet « points »");
await expectError(as(null, "select * from public.chat_threads"), "permission denied", "table des conversations fermée au public");
await expectError(as(A, "select * from public.chat_messages"), "permission denied", "messages fermés aux membres");
await expectError(rpc(A, "admin_chat_threads", {}), "forbidden", "liste des conversations réservée à l'équipe");

const list22 = await rpc(D, "admin_chat_threads", {});
ok(list22.total === 2 && list22.rows.every((r) => r.unread), "équipe : 2 conversations non lues");
const rowM = list22.rows.find((r) => r.id === thM.id);
ok(rowM.name === "Amina Kouassi" && rowM.kind === "member" && rowM.email, "nom et prénom de l'inscrit affichés");
ok(list22.rows.find((r) => r.id === thV.id).name === null && list22.rows.find((r) => r.id === thV.id).kind === "visitor", "visiteur affiché en anonyme");
ok((await rpc(D, "admin_chat_unread")) === 2, "badge : 2 non lues");
const opened22 = await rpc(D, "admin_chat_thread", { p_thread: thV.id });
ok(opened22.messages.length === 1 && (await rpc(D, "admin_chat_unread")) === 1, "ouvrir une conversation la marque comme lue");

// Le visiteur a la fenêtre ouverte : pas d'e-mail.
const before22 = (await db.query("select count(*)::int n from public.email_outbox where template = 'chat_reply'")).rows[0].n;
const rep22 = await rpc(D, "admin_chat_reply", { p_thread: thV.id, p_body: "L'offre envisagée est de 4,99 € par mois." });
ok(rep22.status === "answered" && rep22.messages.at(-1).from === "staff", "réponse de l'équipe enregistrée");
const seen22 = await rpc(null, "chat_poll", { p_token: tokV });
ok(seen22.messages.length === 2 && seen22.messages[1].body.startsWith("L'offre"), "la réponse s'affiche dans la fenêtre du visiteur");
ok((await db.query("select count(*)::int n from public.email_outbox where template = 'chat_reply'")).rows[0].n === before22, "fenêtre ouverte : pas d'e-mail");
ok((await rpc(null, "chat_poll", { p_token: "x".repeat(40) })).messages.length === 0, "un autre jeton ne voit rien");

// Fenêtre fermée depuis plus de 2 minutes : e-mail.
await db.query("update public.chat_threads set visitor_seen_at = now() - interval '10 minutes' where id in ($1, $2)", [thV.id, thM.id]);
await rpc(D, "admin_chat_reply", { p_thread: thV.id, p_body: "Et les 3 premiers mois sont offerts." });
await rpc(D, "admin_chat_reply", { p_thread: thM.id, p_body: "Ton filleul doit d'abord vérifier son e-mail." });
const mails22 = (await db.query("select user_id, to_email, payload from public.email_outbox where template = 'chat_reply' order by id")).rows;
ok(mails22.length === before22 + 2 && mails22.some((m) => m.to_email === "visiteur@mail.com" && m.user_id === null) && mails22.some((m) => m.user_id === A && m.to_email === null), "fenêtre fermée : réponse envoyée par e-mail (visiteur et inscrit)");
const claimed22 = await as(null, "select * from public.claim_email_batch(100)").catch(() => null);
ok(claimed22 === null, "claim_email_batch fermé aux visiteurs");
const batch22 = (await db.query("select * from public.claim_email_batch(100)")).rows.filter((r) => r.template === "chat_reply");
ok(batch22.length === 2 && batch22.some((r) => r.email === "visiteur@mail.com" && r.locale === "fr"), "la file d'e-mails sait envoyer à une adresse sans compte");

await rpc(D, "admin_chat_update", { p_thread: thV.id, p_topic: "security", p_status: "closed" });
await expectError(rpc(D, "admin_chat_update", { p_thread: thV.id, p_topic: "n_importe" }), "invalid_answer", "sujet hors liste refusé");
const again22 = await rpc(null, "chat_send", { p_token: tokV, p_body: "Merci ! Et c'est sécurisé ?" });
ok(again22.status === "open", "nouveau message : la conversation fermée se rouvre");
for (let i = 0; i < 3; i++) await rpc(null, "chat_send", { p_token: tokV, p_body: `Message ${i}` });
await expectError(rpc(null, "chat_send", { p_token: tokV, p_body: "Encore" }), "rate_limited", "plus de 5 messages par minute refusés");

const st22 = await rpc(D, "admin_chat_stats", { p_days: 30 });
ok(st22.threads === 2 && st22.questions === 6 && st22.answered === 2 && st22.by_topic.security === 1 && st22.by_kind.member === 1 && st22.by_kind.visitor === 1, `statistiques : ${st22.threads} conversations, ${st22.questions} questions`);
const exp22 = await as(D, "select * from public.admin_chat_export()");
ok(exp22.length === 6 && exp22.some((r) => r.reply && r.question.startsWith("Combien")), "export : une ligne par question, avec la réponse");

console.log("\n23. Double authentification de l'équipe (migration 18)");
AAL = "aal1";
await expectError(rpc(D, "admin_overview", {}), "forbidden", "équipe sans code (lien magique seul) : vue d'ensemble refusée");
await expectError(rpc(D, "admin_export_members", {}).then(() => as(D, "select * from public.admin_export_members()")), "forbidden", "équipe sans code : export des membres refusé");
ok((await rpc(D, "admin_chat_unread")) === 0, "équipe sans code : aucun message visible");
ok((await as(D, "select count(*)::int n from public.profiles"))[0].n === (await as(D, "select count(*)::int n from public.profiles where id = auth.uid()"))[0].n, "équipe sans code : ne lit que son propre profil");
ok((await rpc(D, "my_staff_role")) !== null, "le rôle reste connu, pour demander le code");
AAL = "aal2";
ok((await rpc(D, "admin_overview", {})) !== null, "équipe avec code validé : accès rétabli");
await expectError(as(D, "select public.session_aal2()"), "permission denied", "session_aal2 non appelable directement");

console.log("\n24. Plafonds globaux du chat (migration 19)");
const anon19 = (await db.query("select count(*)::int n from public.chat_threads where user_id is null and created_at > now() - interval '10 minutes'")).rows[0].n;
await db.query("insert into public.chat_threads (token_hash, created_at) select 'flood-' || g, now() from generate_series(1, $1::int) g", [60 - anon19]);
await expectError(rpc(null, "chat_send", { p_token: "f".repeat(40), p_body: "Spam" }), "rate_limited", "61e conversation anonyme en 10 min refusée");
const thF = (await db.query("select id from public.chat_threads where token_hash = 'flood-1'")).rows[0].id;
await db.query("delete from public.chat_threads where token_hash like 'flood-%' and token_hash <> 'flood-1'");
await db.query("update public.chat_threads set created_at = now() - interval '1 hour' where token_hash = 'flood-1'");
const vis19 = (await db.query("select count(*)::int n from public.chat_messages where sender = 'visitor' and created_at > now() - interval '10 minutes'")).rows[0].n;
await db.query("insert into public.chat_messages (thread_id, sender, body) select $1, 'visitor', 'x' from generate_series(1, $2::int)", [thF, 300 - vis19]);
await expectError(rpc(null, "chat_send", { p_token: "g".repeat(40), p_body: "Spam" }), "rate_limited", "301e message de visiteur en 10 min refusé");
const repF = await rpc(D, "admin_chat_reply", { p_thread: thF, p_body: "Réponse" });
ok(repF.status === "answered", "les réponses de l'équipe ne sont jamais bloquées");
await db.query("delete from public.chat_threads where token_hash = 'flood-1'");
ok((await rpc(null, "chat_send", { p_token: "h".repeat(40), p_body: "Bonjour" })).messages.length === 1, "trafic normal : message accepté");
await expectError(as(null, "select public.chat_flood_guard()"), "permission denied", "chat_flood_guard non appelable");

console.log("\n25. La ville vient de l'adresse, doublons sur l'adresse (migration 21)");
const nrm = async (a) => (await db.query("select public.norm_address($1) n", [a])).rows[0].n;
ok((await nrm("14 Av. Voltaire, 95230 Soisy")) === (await nrm("14 avenue voltaire")), "adresse nettoyée : « Av. » = « avenue », sans ville");
ok((await nrm("8 Rue de l'Église 75018 Paris")) === (await nrm("8 rue de l eglise")), "adresse nettoyée : accents, apostrophe, code postal");
ok((await nrm("12 bis Bd Barbès")) === (await nrm("12bis boulevard barbes")), "adresse nettoyée : « bis » et « Bd »");
const soisy = await rpc(A, "ensure_city", { p_source_ref: "relation/76374", p_name: "Soisy-sous-Montmorency", p_country_code: "fr", p_country_name: "France", p_lat: 48.9881, p_lng: 2.3004 });
await db.query("update public.profiles set city_id = $1 where id in ($2, $3)", [soisy, A, G]);
const epi = { p_name: "Épicerie Exotique", p_category: "grocery", p_address: "8 Avenue Voltaire, 95230 Soisy-sous-Montmorency", p_city_id: soisy, p_lat: 48.98166, p_lng: 2.29443, p_address_city: "Soisy-sous-Montmorency" };
const epi1 = await rpc(A, "propose_shop", epi);
ok(epi1.result === "created" && epi1.flagged === false, "première épicerie enregistrée");
ok((await db.query("select address_city from public.shops where id = $1", [epi1.shop_id])).rows[0].address_city === "Soisy-sous-Montmorency", "ville de l'adresse enregistrée");
const kev = { ...epi, p_name: "6 avenue voltaire 95230 Soisy", p_address: "8 Av. Voltaire", p_lat: 48.98167 };
const kev1 = await rpc(G, "propose_shop", kev);
ok(kev1.result === "duplicate_candidate" && kev1.shop.id === epi1.shop_id && kev1.shop.same_address === true && kev1.shop.blocked === false, "cas du 04/12 : même adresse, nom différent → « Est-ce le même ? »");
const kev2 = await rpc(G, "propose_shop", { ...kev, p_force: true });
ok(kev2.result === "created" && kev2.flagged === true, "« pas le même » → enregistré et signalé");
ok((await db.query("select possible_duplicate_of from public.shops where id = $1", [kev2.shop_id])).rows[0].possible_duplicate_of === epi1.shop_id, "doublon possible relié à la première fiche");
const same = await rpc(G, "propose_shop", { ...epi, p_name: "Epicerie exotique", p_lng: 2.29444, p_force: true });
ok(same.result === "duplicate_candidate" && same.shop.blocked === true, "même adresse et même nom → refusé, même en forçant");
const sameFar = await rpc(G, "propose_shop", { ...epi, p_name: "Epicerie Exotique Voltaire", p_lat: 48.9830, p_force: true });
ok(sameFar.result === "duplicate_candidate" && sameFar.shop.blocked === true, "même adresse écrite pareil, repère déplacé → toujours refusé");
const salon = await rpc(G, "propose_shop", { ...epi, p_name: "Salon Voltaire", p_category: "hair_salon", p_lat: 48.98168 });
ok(salon.result === "duplicate_candidate" && salon.shop.blocked === false, "autre catégorie à la même adresse → « Est-ce le même ? », sans refus");
await expectError(rpc(G, "propose_shop", { ...epi, p_name: "Boucherie Sans Numéro", p_category: "butcher", p_address: "Avenue Voltaire", p_lat: 48.9850, p_lng: 2.3050 }), "address_number_required", "adresse sans numéro refusée");
const man = await rpc(G, "propose_shop", { ...epi, p_name: "Marché de Soisy", p_category: "other", p_address: "Marché couvert, allée 3", p_lat: 48.9900, p_lng: 2.3100, p_manual: true });
ok(man.result === "created" && (await db.query("select address_manual from public.shops where id = $1", [man.shop_id])).rows[0].address_manual === true, "adresse introuvable placée à la main → enregistrée, marquée « à vérifier »");
await expectError(rpc(G, "propose_shop", { ...epi, p_name: "Boulangerie de Paris", p_category: "bakery", p_address: "10 rue de Rivoli", p_lat: 48.5, p_lng: 2.9 }), "not_my_city", "repère à plus de 30 km de sa ville → refusé");
const adm = await as(D, "select * from public.admin_list_shops('review', 'Voltaire', 50, 0)");
const kevRow = adm.find((x) => x.id === kev2.shop_id);
ok(kevRow && kevRow.dup_flagged === true && kevRow.dup_same_address === true && kevRow.dup_id === epi1.shop_id, "admin : « doublon possible » signalé, même adresse");
const manRow = (await as(D, "select * from public.admin_list_shops('review', 'Marché', 50, 0)")).find((x) => x.id === man.shop_id);
ok(manRow && manRow.address_manual === true, "admin : adresse placée à la main visible");
await expectError(as(A, "select public.norm_address('x')"), "permission denied", "norm_address non appelable directement");
await db.query("update public.profiles set city_id = $1 where id in ($2, $3)", [paris, A, G]);

console.log("\n26. E-mail vérifié avant le questionnaire (migration 23)");
const V = await newAnonUser();
await rpc(V, "start_registration", { p_first_name: "Valérie", p_last_name: "Tano", p_accept_rules: true, p_consent_marketing: false, p_locale: "fr", p_referral_code: codeA });
ok((await db.query("select status from public.profiles where id=$1", [V])).rows[0].status === "draft", "inscription commencée sans e-mail vérifié");
await expectError(rpc(V, "set_my_city", PARIS), "email_not_verified", "ville (Q1) refusée sans e-mail vérifié");
await expectError(rpc(V, "save_questionnaire", { p_answers: JSON.stringify(FULL) }), "email_not_verified", "réponses refusées sans e-mail vérifié");
await expectError(rpc(V, "complete_questionnaire"), "email_not_verified", "fin du questionnaire refusée sans e-mail vérifié");
ok((await rpc(V, "my_email_verified")) === false, "my_email_verified : faux avant le clic");
await confirmEmail(V, "valerie@gmail.com");
ok((await db.query("select status from public.profiles where id=$1", [V])).rows[0].status === "draft", "clic sur le lien avant le questionnaire : rien n'est validé, aucun point");
ok((await total(V)) === 0, "pas de points tant que le questionnaire n'est pas fini");
ok((await rpc(V, "my_email_verified")) === true, "my_email_verified : vrai après le clic");
const beforeV = await total(A);
await rpc(V, "set_my_city", PARIS);
await rpc(V, "save_questionnaire", { p_answers: JSON.stringify(FULL) });
const resV = await rpc(V, "complete_questionnaire");
ok(resV.status === "verified" && (await total(V)) === 170, "questionnaire fini → inscription validée, +170");
ok((await total(A)) === beforeV + 50, "parrain : +50 à la validation du filleul");
await expectError(as(V, "select public.save_questionnaire_core('{}'::jsonb)"), "permission denied", "save_questionnaire_core non appelable directement");
await expectError(as(V, "select public.complete_questionnaire_core()"), "permission denied", "complete_questionnaire_core non appelable directement");
await expectError(rpc(null, "my_email_verified"), "permission denied", "my_email_verified refusé aux visiteurs");

// Inscrit de l'ancien parcours : questionnaire terminé, e-mail jamais vérifié.
const W = await newAnonUser();
await rpc(W, "start_registration", { p_first_name: "Wassim", p_last_name: "Ouattara", p_accept_rules: true, p_consent_marketing: false, p_locale: "fr", p_referral_code: null });
await db.query("update public.profiles set status = 'questionnaire_done', questionnaire_completed_at = now() - interval '10 days' where id = $1", [W]);
ok((await total(W)) === 0, "ancien parcours, e-mail non vérifié : aucun point");
await confirmEmail(W, "wassim@gmail.com");
const wRow = (await db.query("select status, verified_at from public.profiles where id=$1", [W])).rows[0];
ok(wRow.status === "verified" && (await total(W)) === 170, "clic tardif sur le lien → inscription validée, +170");
ok(Date.now() - new Date(wRow.verified_at).getTime() < 60000, "classé à la date de vérification (pas de la fin du questionnaire)");

// Lien de connexion du rappel : l'adresse est posée sans confirmation, puis confirmée au clic.
const X = await newAnonUser();
await rpc(X, "start_registration", { p_first_name: "Xavier", p_last_name: "Gnamien", p_accept_rules: true, p_consent_marketing: false, p_locale: "fr", p_referral_code: null });
await db.query("update public.profiles set status = 'questionnaire_done' where id = $1", [X]);
await db.query("update auth.users set email = 'xavier@gmail.com' where id = $1", [X]);
ok((await db.query("select is_anonymous from auth.users where id=$1", [X])).rows[0].is_anonymous === true, "adresse posée sans confirmation : toujours anonyme, aucun point");
await db.query("update auth.users set email_confirmed_at = now() where id = $1", [X]);
const xRow = (await db.query("select u.is_anonymous, p.status from auth.users u join public.profiles p on p.id = u.id where u.id=$1", [X])).rows[0];
ok(xRow.is_anonymous === false && xRow.status === "verified", "clic sur le lien du rappel → plus anonyme, inscription validée");
await expectError(as(X, "update public.profiles set verify_reminder_sent_at = now() where id = auth.uid()"), "permission denied", "un membre ne peut pas modifier la date du rappel");

console.log("\n27. Campagne v1.0 : numéros, groupes, récompenses, clôture (migration 24)");
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const camp = async () => (await q("select * from public.campaign_settings"))[0];
const numOf = async (uid) => (await q("select signup_number from public.profiles where id=$1", [uid]))[0].signup_number;
const nums = await q("select signup_number n from public.profiles where signup_number is not null order by 1");
const noNum = await q("select count(*)::int n from public.profiles where status in ('verified','suspended') and signup_number is null");
ok(nums.length > 0 && noNum[0].n === 0 && new Set(nums.map((r) => r.n)).size === nums.length, `chaque inscription validée a un numéro unique (${nums.length} numéros)`);
ok((await camp()).last_number === nums[nums.length - 1].n, "compteur de la campagne = dernier numéro attribué (jamais réutilisé)");
await expectError(as(A, "update public.profiles set signup_number = 1 where id = auth.uid()"), "permission denied", "un membre ne peut pas changer son numéro");
await expectError(rpc(null, "get_my_rewards"), "permission denied", "récompenses refusées aux visiteurs");
const rules = await rpc(null, "get_campaign_rules");
ok(rules.capacity === 20000 && rules.bonus_size === 10000 && rules.top_size === 2000 && rules.priority_size === undefined && rules.tiers.length === 7 && rules.tiers[0].months === 24 && rules.tiers[6].months === 6, "règles publiques : 20 000 places, bonus pour le Top 10 000, 7 paliers de 24 à 6 mois, plus de places prioritaires");
ok(rules.points.signup === 170 && rules.points.referral === 50 && rules.points.shop === 20 && rules.points.vote === 5, "barème par défaut : 170 / 50 / 20 / 5");

const fx = async (fn, arg) => (await q(`select public.${fn}($1) v`, [arg]))[0].v;
ok((await fx("reward_tier_months", 1)) === 24 && (await fx("reward_tier_months", 10)) === 24 && (await fx("reward_tier_months", 11)) === 18
  && (await fx("reward_tier_months", 100)) === 15 && (await fx("reward_tier_months", 101)) === 12 && (await fx("reward_tier_months", 500)) === 9
  && (await fx("reward_tier_months", 1000)) === 7 && (await fx("reward_tier_months", 2000)) === 6 && (await fx("reward_tier_months", 2001)) === 0, "sept paliers du classement calculés aux bornes");
ok((await fx("referral_months", 2)) === 0 && (await fx("referral_months", 3)) === 1 && (await fx("referral_months", 5)) === 1
  && (await fx("referral_months", 8)) === 2 && (await fx("referral_months", 9)) === 3 && (await fx("referral_months", 15)) === 3, "1 mois par tranche de 3 parrainages, plafonné à 3");

// Membres neufs pour des calculs nets
const P1 = await newAnonUser(); await register(P1, "Paule Aka", { email: "paule@gmail.com" });
const P2 = await newAnonUser(); await register(P2, "Pierre Bamba", { email: "pierre@gmail.com" });
ok((await numOf(P2)) === (await numOf(P1)) + 1, "numéros consécutifs pour deux validations successives");
const w1 = (await q("select payload from public.email_outbox where user_id=$1 and template='welcome'", [P1]))[0].payload;
ok(w1.points === 170 && !("group" in w1) && !("signup_number" in w1), "e-mail de bienvenue : 170 points, ni numéro ni groupe");
const r0 = await rpc(P1, "get_my_rewards");
ok(r0.zone === "top2000" && !("group" in r0) && !("signup_number" in r0) && r0.total_months === 3 && r0.applied === "none" && r0.tier === null && r0.min_points_left === 330, "170 pts dans le Top 2 000 : 3 mois, rien de plus, 330 pts avant le minimum, ni numéro ni groupe");
ok(r0.next_tier.from <= r0.rank && r0.next_tier.to >= r0.rank && r0.next_tier.points_needed === 330 && r0.next_tier.score_needed === 500, "objectif : son propre palier, score à atteindre 500 (il manque 330 pts)");

const giveRefs = async (uid, n, at = null) => {
  for (let i = 0; i < n; i++) await q("insert into public.point_events (user_id, kind, source_id, points, status, awarded_at) values ($1, 'referral', gen_random_uuid(), 0, 'awarded', coalesce($2::timestamptz, now()))", [uid, at]);
};
await giveRefs(P1, 3);
const r1 = await rpc(P1, "get_my_rewards");
ok(r1.points === 320 && r1.referrals === 3 && r1.ranking_months === 0 && r1.referral_months === 1 && r1.total_months === 4 && r1.applied === "referral", "3 parrainages, moins de 500 pts : 3 + 1 mois de parrainage");
ok(r1.referrals_to_next === 3, "encore 3 parrainages pour le mois suivant");
await giveRefs(P1, 4);
const r2 = await rpc(P1, "get_my_rewards");
ok(r2.points === 520 && r2.referral_months === 0 && r2.referral_months_potential === 2 && r2.ranking_months === 24 && r2.total_months === 27 && r2.applied === "ranking", "520 pts dans le top 10 : 24 mois du classement, les 2 mois de parrainage ne s'ajoutent pas (27 au total)");
ok(r2.tier.from === 1 && r2.tier.months === 24 && r2.next_tier === null, "palier actuel 1 à 10, pas de palier au-dessus");
ok(r2.referrals_to_next === 2, "7 parrainages : encore 2 pour le 3e mois");

// Égalité parfaite (points, parrainages, commerces, votes) : la date n'entre pas en compte
await giveRefs(P2, 7, "2020-01-01");
const rk = async (uid) => Number((await q("select rank from public.member_ranking where id=$1", [uid]))[0].rank);
const tb27 = (await q("select (select md5(tiebreak_seed || $1::text) from public.campaign_settings) < (select md5(tiebreak_seed || $2::text) from public.campaign_settings) as p2first", [P2, P1]))[0].p2first;
ok(((await rk(P2)) < (await rk(P1))) === tb27, "égalité parfaite : départage par tirage, pas par la date du dernier point");
const lb27 = await as(P1, "select rank, is_me from public.get_leaderboard(null, 200, 0)");
ok(Number(lb27.find((x) => x.is_me).rank) === (await rk(P1)), "le classement public suit la même règle");

// Barème modifiable par le super-admin, sans toucher aux points déjà gagnés
await expectError(rpc(P1, "admin_set_points", { p_kind: "referral", p_points: 60 }), "forbidden", "un membre ne peut pas changer le barème");
await expectError(rpc(D, "admin_set_points", { p_kind: "referral", p_points: -1 }), "invalid_points", "barème négatif refusé");
await rpc(D, "admin_set_points", { p_kind: "referral", p_points: 60 });
const P3 = await newAnonUser(); await register(P3, "Prisca Yao", { email: "prisca@gmail.com", code: (await q("select referral_code c from public.profiles where id=$1", [P2]))[0].c });
ok((await q("select points from public.point_events where kind='referral' and source_id=$1", [P3]))[0].points === 60, "nouveau barème appliqué au parrainage suivant (60)");
ok((await q("select count(*)::int n from public.point_events where user_id=$1 and kind='referral' and points=50", [P2]))[0].n === 7, "anciens parrainages gardent leurs 50 pts");
ok((await q("select count(*)::int n from public.admin_audit_log where action='set_points'"))[0].n === 1, "changement de barème inscrit dans l'historique");
await rpc(D, "admin_set_points", { p_kind: "referral", p_points: 50 });

// Clôture manuelle puis réouverture
await expectError(rpc(P1, "admin_close_campaign"), "forbidden", "un membre ne peut pas clôturer");
await rpc(D, "admin_close_campaign");
ok((await camp()).status === "closed", "clôture manuelle par le super-admin");
const Z = await newAnonUser();
await expectError(rpc(Z, "start_registration", { p_first_name: "Zoé", p_last_name: "Kra", p_accept_rules: true }), "campaign_closed", "campagne fermée : plus d'inscription");
const beforeClosed = await total(P1);
await giveRefs(P1, 1);
ok((await total(P1)) === beforeClosed, "campagne fermée : plus aucun point");
await rpc(D, "admin_reopen_campaign");
ok((await camp()).status === "open", "réouverture possible tant que la liste n'est pas pleine");

// Inscriptions au-delà du Top bonus : on réduit les places pour tester les bornes
const L27 = (await camp()).last_number;
await q("update public.campaign_settings set bonus_size = $1, capacity = $2", [L27, L27 + 2]);
const ps27 = await rpc(null, "get_public_stats");
ok(ps27.state === 1 && !("priority_left" in ps27) && ps27.places_left === 2, "inscrits = taille du Top bonus : aucun état intermédiaire, la campagne reste ouverte (état 1)");
const beforeP1 = await total(P1);
const S1 = await newAnonUser(); await register(S1, "Sita Konan", { email: "sita@gmail.com", code: (await q("select referral_code c from public.profiles where id=$1", [P1]))[0].c });
ok((await numOf(S1)) === L27 + 1, "le suivant reçoit le numéro " + (L27 + 1));
ok((await total(S1)) === 170, "inscrit tardif : +170 points comme tout le monde");
ok((await q("select count(*)::int n from public.member_totals where id=$1", [S1]))[0].n === 1, "inscrit tardif : classé");
ok((await total(P1)) === beforeP1 + 50, "le parrain gagne le parrainage d'un inscrit tardif");
const rs = await rpc(S1, "get_my_rewards");
ok(rs.total_months >= 3 && rs.rank > 0 && !("group" in rs), "inscrit tardif : rang et récompense provisoire, sans groupe");
const wS = (await q("select payload from public.email_outbox where user_id=$1 and template='welcome'", [S1]))[0].payload;
ok(wS.points === 170 && !("group" in wS), "e-mail de bienvenue identique pour tous");
const S2 = await newAnonUser(); await register(S2, "Serge Tia", { email: "serge@gmail.com", code: (await q("select referral_code c from public.profiles where id=$1", [S1]))[0].c });
ok((await q("select points from public.point_events where kind='referral' and source_id=$1", [S2]))[0]?.points === 50, "un parrain inscrit tardivement gagne aussi ses parrainages");
ok((await numOf(S2)) === L27 + 2 && (await camp()).status === "closed", "dernière place prise : la campagne se ferme toute seule");
const ps = await rpc(null, "get_public_stats");
ok(ps.state === 3 && ps.places_left === 0 && ps.places_taken === L27 + 2, "compteurs publics : état 3, plus aucune place");
await expectError(rpc(D, "admin_reopen_campaign"), "campaign_cannot_reopen", "liste pleine : pas de réouverture");
const Y = await newAnonUser();
await expectError(rpc(Y, "start_registration", { p_first_name: "Yao", p_last_name: "Kra", p_accept_rules: true }), "campaign_closed", "liste pleine : plus d'inscription");

// Récompenses définitives
const live = await rpc(D, "admin_get_campaign");
ok(live.rewards.in_top10000 === L27 && live.bonus_size === L27 && !("standard" in live.rewards) && live.rewards.ranking_winners >= 2 && live.rewards.total_months > 0, "admin : Top bonus, gagnants et total de mois provisoires, sans groupes");
await expectError(rpc(P1, "admin_finalize_campaign"), "forbidden", "un membre ne peut pas figer les récompenses");
const nFinal = await rpc(D, "admin_finalize_campaign");
ok(nFinal === (await q("select count(*)::int n from public.profiles where status='verified' and signup_number is not null"))[0].n, "récompenses figées pour chaque membre validé");
const rF = await rpc(P1, "get_my_rewards");
ok(rF.provisional === false && rF.total_months === 27 && rF.campaign_status === "final", "après validation : récompense définitive (27 mois)");
await giveRefs(P1, 3);
ok((await rpc(P1, "get_my_rewards")).total_months === 27, "campagne figée : plus rien ne bouge");
const exp27 = await as(D, "select * from public.admin_export_rewards()");
ok(exp27.length === nFinal && exp27.every((x) => x.final === true && x.guaranteed_months === 3 && !("member_group" in x)) && Number(exp27[0].rank) === 1, "export des récompenses définitives, trié par rang, sans groupe");
await expectError(as(P1, "select * from public.admin_export_rewards()"), "forbidden", "export refusé aux membres");
await expectError(as(P1, "select * from public.campaign_rewards_live()"), "permission denied", "calcul interne non appelable directement");

console.log("\n28. E-mails de la campagne : mois débloqué, clôture, annonce (migration 25)");
const nClosed = (await q("select count(*)::int n from public.email_outbox where template='campaign_closed'"))[0].n;
ok(nClosed === nFinal, "clôture au 20 000e numéro : un e-mail de clôture par membre numéroté");
const cP1 = (await q("select payload from public.email_outbox where template='campaign_closed' and user_id=$1", [P1]))[0].payload;
ok(!("group" in cP1) && cP1.total_months === 27 && cP1.ranking_months === 24 && Number(cP1.rank) > 0, "e-mail de clôture : rang et récompense provisoire du membre (27 mois), sans groupe");

await q("delete from public.campaign_results");
await q("update public.campaign_settings set status='open', capacity=20000, bonus_size=10000, closed_at=null, closed_by=null, finalized_at=null");
const mu = async (uid) => (await q("select payload from public.email_outbox where user_id=$1 and template='month_unlocked' order by id", [uid])).map((r) => r.payload);
const R28 = await newAnonUser(); await register(R28, "Rose Yao", { email: "rose@gmail.com" });
await giveRefs(R28, 2);
ok((await mu(R28)).length === 0, "2 parrainages : pas d'e-mail");
await giveRefs(R28, 1);
let m28 = await mu(R28);
ok(m28.length === 1 && m28[0].months === 1 && m28[0].referrals === 3, "3e parrainage validé : e-mail « 1 mois débloqué »");
await giveRefs(R28, 6);
m28 = await mu(R28);
ok(m28.length === 3 && m28[1].months === 2 && m28[2].months === 3, "6e et 9e parrainages : 2 puis 3 mois");
await giveRefs(R28, 3);
ok((await mu(R28)).length === 3, "au-delà de 9 parrainages : plus d'e-mail (plafond de 3 mois)");
const M28 = await newAnonUser(); await register(M28, "Marc Ehui", { email: "marc@gmail.com" });
await giveRefs(M28, 3);
const ev28 = (await q("select id from public.point_events where user_id=$1 and kind='referral' order by id limit 1", [M28]))[0].id;
await q("update public.point_events set status='revoked' where id=$1", [ev28]);
await q("update public.point_events set status='awarded' where id=$1", [ev28]);
ok((await mu(M28)).length === 1, "parrainage annulé puis rétabli : pas de second e-mail");

await expectError(rpc(P1, "admin_send_campaign_announce"), "forbidden", "un membre ne peut pas envoyer l'annonce");
const members28 = (await q("select count(*)::int n from public.profiles where status='verified' and signup_number is not null"))[0].n;
const nAnn = await rpc(D, "admin_send_campaign_announce");
ok(nAnn === members28, `annonce : un e-mail par membre numéroté (${nAnn})`);
const a28 = (await q("select payload from public.email_outbox where template='campaign_announce' and user_id=$1", [P1]))[0].payload;
ok(!("group" in a28) && !("signup_number" in a28) && Number(a28.rank) > 0 && a28.total_months >= 3, "annonce : rang et récompense provisoire, ni numéro ni groupe");
await expectError(rpc(D, "admin_send_campaign_announce"), "already_sent", "l'annonce ne part qu'une fois");
const ag28 = await rpc(D, "admin_get_campaign");
ok(ag28.announce_sent_at && ag28.members === members28 && ag28.emails.campaign_announce.queued === nAnn && ag28.emails.month_unlocked.queued >= 4, "admin : date de l'annonce et suivi des envois");

await rpc(D, "admin_close_campaign");
const closed28 = await q("select user_id, count(*)::int n from public.email_outbox where template='campaign_closed' group by user_id");
ok(closed28.length === members28 && closed28.every((r) => r.n === 1), "clôture manuelle : les nouveaux membres reçoivent l'e-mail, personne ne le reçoit deux fois");
await expectError(rpc(D, "admin_send_campaign_announce"), "already_sent", "annonce refusée après coup");
await giveRefs(M28, 3);
ok((await mu(M28)).length === 1, "campagne close : plus d'e-mail de mois débloqué");

console.log("\n29. Recette §17 : cas restants (seuil 500, non-cumul, barème, fraude, droits)");
await q("delete from public.campaign_results");
await q("update public.campaign_settings set status='open', capacity=20000, bonus_size=10000, closed_at=null, closed_by=null, finalized_at=null");
const add29 = async (uid, kind, n = 1, status = "awarded") => {
  for (let i = 0; i < n; i++) await q("insert into public.point_events (user_id, kind, source_id, points, status, awarded_at) values ($1, $2::public.point_kind, gen_random_uuid(), 0, $3::public.point_status, case when $3::text = 'awarded' then now() end)", [uid, kind, status]);
};
const T29 = await newAnonUser(); await register(T29, "Tanoh Seri", { email: "tanoh@gmail.com" });
await add29(T29, "referral", 6); await add29(T29, "shop", 1); await add29(T29, "vote", 1);
const t495 = await rpc(T29, "get_my_rewards");
ok(t495.points === 495 && t495.ranking_months === 0 && t495.min_points_left === 5, "495 pts : sous le minimum de 500, aucun mois du classement");
ok(t495.referral_months === 2 && t495.total_months === 5 && t495.applied === "referral", "495 pts et 6 parrainages : la récompense de parrainage s'applique (3 + 2 mois)");
await add29(T29, "vote", 1);
const t500 = await rpc(T29, "get_my_rewards");
ok(t500.points === 500 && t500.ranking_months > 0 && t500.applied === "ranking" && t500.total_months === 3 + t500.ranking_months, "500 pts pile : le classement s'applique et remplace le parrainage");
const fx29 = async (fn, arg) => (await q(`select public.${fn}($1) v`, [arg]))[0].v;
ok(3 + Math.max((await fx29("reward_tier_months", 150)) || 0, 0) === 15 && (await fx29("referral_months", 15)) === 3, "exemple du document : 150e avec 15 parrainages = 3 + 12 mois, soit 15 (pas 18)");

// Barème : un changement ne vaut que pour les gains suivants
await expectError(rpc(T29, "admin_set_points", { p_kind: "referral", p_points: 60 }), "forbidden", "un membre ne peut pas changer le barème");
await expectError(rpc(D, "admin_set_points", { p_kind: "referral", p_points: 1001 }), "invalid_points", "barème plafonné à 1 000");
await rpc(D, "admin_set_points", { p_kind: "referral", p_points: 60 });
await add29(T29, "referral", 1);
const vals29 = (await q("select points from public.point_events where user_id=$1 and kind='referral' order by id", [T29])).map((r) => r.points);
ok(vals29.slice(0, 6).every((v) => v === 50) && vals29[6] === 60, "barème modifié : les anciens parrainages gardent 50, le nouveau vaut 60");
ok((await q("select count(*)::int n from public.admin_audit_log where action='set_points'"))[0].n >= 1, "changement de barème inscrit au journal");
await rpc(D, "admin_set_points", { p_kind: "referral", p_points: 50 });

// Fraude : les points suspendus ou annulés ne comptent pas
const before29 = await rpc(T29, "get_my_rewards");
await add29(T29, "referral", 3, "suspended");
const after29 = await rpc(T29, "get_my_rewards");
ok(after29.points === before29.points && after29.referrals === before29.referrals, "parrainages suspendus : ni points ni mois de parrainage");

// Droits : visiteurs et membres
for (const fn of ["admin_get_campaign", "admin_close_campaign", "admin_finalize_campaign", "admin_send_campaign_announce"]) {
  await expectError(rpc(null, fn), "permission denied", `visiteur : ${fn} refusé`);
  await expectError(rpc(T29, fn), "forbidden", `membre : ${fn} refusé`);
}
await expectError(as(T29, "insert into public.point_events (user_id, kind, source_id, points, status) values (auth.uid(), 'referral', gen_random_uuid(), 500, 'awarded')"), "permission denied", "un membre ne peut pas s'ajouter des points");
await expectError(as(T29, "update public.points_config set points = 999"), "permission denied", "un membre ne peut pas toucher au barème");
await expectError(as(T29, "update public.campaign_settings set status = 'closed'"), "permission denied", "un membre ne peut pas fermer la campagne");
await expectError(as(null, "select * from public.email_outbox"), "permission denied", "la file d'e-mails est fermée aux visiteurs");

console.log("\n30. Campagne V3 : Top 10 000 au rang final, égalités sans ancienneté (migration 26)");
await q("delete from public.campaign_results");
await q("update public.campaign_settings set status='open', capacity=20000, bonus_size=10000, closed_at=null, closed_by=null, finalized_at=null");
// V2 §23 : chaque ligne est un test indépendant du moteur (rang, points, parrainages → total)
const CASES = [
  [5, 2500, 40, 27], [35, 1500, 20, 21], [75, 1200, 15, 18], [150, 1000, 12, 15], [350, 850, 10, 12],
  [850, 700, 8, 10], [1500, 530, 6, 9], [1900, 470, 6, 5], [2500, 450, 5, 4], [5000, 470, 6, 5],
  [8500, 620, 9, 6], [9500, 270, 2, 3], [10000, 320, 3, 4], [10001, 320, 3, 3], [15000, 220, 1, 3], [20000, 170, 0, 3],
];
const bad = [];
for (const [rank, pts, refs, want] of CASES) {
  const b = (await q("select * from public.campaign_bonus($1, $2, $3, 10000)", [rank, pts, refs]))[0];
  const got = 3 + b.ranking_months + b.referral_months;
  if (got !== want || (b.ranking_months > 0 && b.referral_months > 0)) bad.push(`${rank}/${pts}/${refs} → ${got} (attendu ${want})`);
}
ok(bad.length === 0, `les 16 cas de la V2 §23 donnent le bon total, sans cumul${bad.length ? " : " + bad.join(" ; ") : ""}`);
const b9 = (await q("select * from public.campaign_bonus(10001, 900, 15, 10000)"))[0];
ok(b9.ranking_months === 0 && b9.referral_months === 0, "hors Top 10 000 : aucun bonus, même avec 15 parrainages");

// Égalités : parrainages, puis commerces, puis votes (à points égaux)
const X30 = await newAnonUser(); await register(X30, "Xavier Aka", { email: "xavier.v3@gmail.com" });
const Y30 = await newAnonUser(); await register(Y30, "Yasmine Bi", { email: "yasmine.v3@gmail.com" });
const W30 = await newAnonUser(); await register(W30, "Wilfried Dje", { email: "wilfried.v3@gmail.com" });
await add29(X30, "referral", 2);                         // 270 pts, 2 parrainages
await add29(Y30, "shop", 5);                             // 270 pts, 5 commerces
await add29(W30, "shop", 4); await add29(W30, "vote", 4); // 270 pts, 4 commerces, 4 votes
await q("update public.profiles set verified_at = '2020-01-01' where id = $1", [W30]); // ancienneté sans effet
const rk30 = async (uid) => Number((await q("select rank from public.member_ranking where id=$1", [uid]))[0].rank);
ok((await total(X30)) === 270 && (await total(Y30)) === 270 && (await total(W30)) === 270, "trois membres à 270 points");
ok((await rk30(X30)) < (await rk30(Y30)) && (await rk30(Y30)) < (await rk30(W30)), "égalité : plus de parrainages devant, puis plus de commerces, puis plus de votes (la plus ancienne inscription ne passe pas devant)");
const lb30 = await as(null, "select pseudo, rank from public.get_leaderboard(null, 200, 0)");
ok(Number(lb30.find((r) => r.pseudo === "Xavier A.").rank) === (await rk30(X30)), "classement public : même règle d'égalité");

// Régression puis progression : un rang n'est jamais acquis
const K30 = await newAnonUser(); await register(K30, "Koffi Ange", { email: "koffi.v3@gmail.com" });
await add29(K30, "referral", 6);                         // 470 pts, 6 parrainages
const rK = await rk30(K30);
await q("update public.campaign_settings set bonus_size = $1", [rK]);
const k1 = await rpc(K30, "get_my_rewards");
ok(k1.rank === rK && k1.zone !== "out" && k1.ranking_months === 0 && k1.referral_months === 2 && k1.total_months === 5, "dans le Top bonus avec 470 pts et 6 parrainages : 3 + 2 mois provisoires");
await q("update public.campaign_settings set bonus_size = $1", [rK - 1]);
const k2 = await rpc(K30, "get_my_rewards");
const cut30 = Number((await q("select points from public.member_ranking where rank = $1", [rK - 1]))[0].points);
ok(k2.zone === "out" && k2.total_months === 3 && k2.referral_months === 0 && k2.referral_months_potential === 2, "sorti du Top bonus : le bonus provisoire disparaît, 3 mois garantis");
ok(k2.cutoff_top10000 === cut30 && k2.points_to_top10000 === cut30 - 470 + 1, `hors Top : score du dernier classé (${cut30}) et points manquants (${k2.points_to_top10000})`);
await add29(K30, "referral", Math.ceil((k2.points_to_top10000 + 30) / 50));
const k3 = await rpc(K30, "get_my_rewards");
ok(k3.zone !== "out" && k3.rank < rK && k3.points >= 500 && k3.ranking_months > 0 && k3.total_months === 3 + k3.ranking_months, `inscrit le dernier, il remonte au rang ${k3.rank} : bonus du classement retrouvé (${k3.total_months} mois)`);
await q("update public.campaign_settings set bonus_size = 10000");

// Top 2 000 sous 500 points : points manquants affichés
const U30 = await newAnonUser(); await register(U30, "Ursule Gbo", { email: "ursule.v3@gmail.com" });
const u1 = await rpc(U30, "get_my_rewards");
ok(u1.zone === "top2000" && u1.min_points_left === 330 && u1.ranking_months === 0 && u1.next_tier.points_needed === 330, "Top 2 000 avec 170 pts : 330 points manquants pour débloquer son palier");
ok(u1.cutoff_top10000 === null && u1.points_to_top10000 === null, "moins de 10 000 classés : pas de seuil du Top 10 000 à afficher");

// Compteur public : pas d'état intermédiaire, pourcentage
const ps30 = await rpc(null, "get_public_stats");
ok(ps30.state === 1 && ps30.bonus_size === 10000 && ps30.places_left === 20000 - ps30.places_taken && Number(ps30.percent) === Math.round(ps30.places_taken * 1000 / 20000) / 10, `compteur : ${ps30.places_taken} / 20 000, ${ps30.percent} %, état 1`);
ok((await q("select count(*)::int n from public.member_totals t join public.profiles p on p.id = t.id where p.signup_number is null"))[0].n === 0, "membres sans numéro (compte témoin) toujours hors classement");
await expectError(as(T29, "select * from public.campaign_bonus(1, 600, 0, 10000)"), "permission denied", "calcul interne non appelable directement");

// Scénario 31 — pg-safeupdate (actif en production, absent de PGlite) :
// aucune fonction ne doit modifier ou supprimer sans WHERE, sinon « UPDATE requires a WHERE clause ».
console.log("\n31. Requêtes sans WHERE (pg-safeupdate)");
const fns31 = await q("select p.proname, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prolang = (select oid from pg_language where lanname = 'plpgsql')");
const bad31 = [];
for (const f of fns31) {
  const src = f.prosrc.replace(/--[^\n]*/g, "");
  for (const m of src.matchAll(/\b(update\s+public\.\w+\s+set|delete\s+from\s+public\.\w+)[^;]*;/gis)) {
    if (!/\bwhere\b/i.test(m[0])) bad31.push(`${f.proname} : ${m[0].replace(/\s+/g, " ").slice(0, 70)}`);
  }
}
ok(bad31.length === 0, bad31.length ? `UPDATE/DELETE sans WHERE : ${bad31.join(" | ")}` : `aucune des ${fns31.length} fonctions ne modifie sans WHERE`);

console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
