// Exports Excel de l'administration (réservés aux admins côté base).
import { rpc, supabase } from '../lib/supabase'
import { TEXT, countryName } from '../waitlist/text'
import { MEMBER_STATUS } from './ui'

const q = TEXT.fr.q
const opt = (list, code) => (code ? (list.find(([c]) => c === code) || [null, code])[1] : '')
const day = () => new Date().toISOString().slice(0, 10)
const d = (iso) => (iso ? new Date(iso) : null)

async function save(sheets, name) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const head = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#F4F4F4' })
  const cell = (value) => (value instanceof Date ? { value, type: Date, format: 'dd/mm/yyyy hh:mm' } : { value: value ?? '', type: typeof value === 'number' ? Number : String })
  await writeXlsxFile(
    sheets.map((s) => ({
      sheet: s.sheet,
      columns: s.head.map((_, i) => ({ width: s.widths?.[i] || 18 })),
      data: [s.head.map(head), ...s.rows.map((r) => r.map(cell))],
    })),
  ).toFile(`${name}-${day()}.xlsx`)
}

export async function exportOverview(o) {
  const a = o.answers
  const stats = await rpc('admin_questionnaire_stats')
  const qRows = []
  const add = (label, list, key) => Object.entries(stats[key] || {}).forEach(([code, n]) => qRows.push([label, opt(list, code) || code, n]))
  add('Q3 Situation', q.situation.options, 'situation')
  add('Q4 Réception', q.frequency, 'receive_frequency')
  add('Q5 Envoi', q.frequency, 'send_frequency')
  add('Q6 Transferts', q.interest, 'interest_transfers')
  add('Q7 Fréquence commerces', q.shopFrequency.options, 'local_shop_frequency')
  add('Q8 Dépense', q.shopSpend.options, 'local_shop_spend')
  add('Q9 Cashback', q.interest, 'interest_cashback')
  add('Q10 Services', q.services.options, 'services')
  add('Q11 4,99 €/mois', q.pay.options, 'willing_to_pay')
  add('Q12 Usage', q.usage.options, 'usage_intent')
  Object.entries(stats.origin_country || {}).forEach(([c, n]) => qRows.push(['Q2 Pays d’origine', countryName(c, 'fr'), n]))
  if (stats.origin_missing) qRows.push(['Q2 Pays d’origine', 'Non renseigné', Number(stats.origin_missing)])
  Object.entries(stats.receive_countries || {}).forEach(([c, n]) => qRows.push(['Q4 Pays (réception)', countryName(c, 'fr'), n]))
  Object.entries(stats.send_countries || {}).forEach(([c, n]) => qRows.push(['Q5 Pays (envoi)', countryName(c, 'fr'), n]))
  await save(
    [
      {
        sheet: 'Indicateurs',
        head: ['Indicateur', 'Valeur'],
        widths: [36, 14],
        rows: [
          ['Inscriptions', o.registrations],
          ['Inscriptions (7 derniers jours)', o.registrations_week],
          ['E-mails vérifiés', o.verified],
          ['Questionnaires terminés', o.questionnaire_done],
          ['Parrainages validés', o.referrals_validated],
          ['Commerces proposés', o.shops_proposed],
          ['Commerces à vérifier', o.shops_to_review],
          ['Points suspendus', o.points_suspended],
          ['Seuil pour être récompensé (pts, minimum 500)', o.top?.threshold ?? 0],
          ['Membres récompensés (top 2 000 et 500 pts ou plus)', o.top?.eligible ?? 0],
          ['Réponses au questionnaire', a.total],
        ],
      },
      { sheet: 'Inscriptions par jour', head: ['Jour', 'Inscrits', 'Via parrainage'], widths: [14, 12, 16], rows: o.daily.map((x) => [x.day, x.total, x.referred]) },
      { sheet: 'Villes', head: ['Ville', 'Membres vérifiés'], widths: [24, 18], rows: o.cities.map((c) => [c.name, c.members]) },
      { sheet: 'Questionnaire', head: ['Question', 'Réponse', 'Membres'], widths: [24, 40, 12], rows: qRows },
    ],
    'krisma-vue-ensemble',
  )
}

export async function exportMembers() {
  const { data, error } = await supabase.rpc('admin_export_members')
  if (error) throw error
  const list = (arr, options) => (arr || []).map((c) => (options ? opt(options, c) : countryName(c, 'fr'))).join(', ')
  await save(
    [
      {
        sheet: 'Membres',
        head: ['Nom', 'E-mail', 'Statut', 'Ville', 'Pays', 'Points', 'Filleuls', 'Inscrit le', 'Validé le', 'Actualités', 'Parrain', 'Situation', 'Reçoit', 'Pays (réception)', 'Envoie', 'Pays (envoi)', 'Transferts', 'Fréquence commerces', 'Dépense', 'Cashback', 'Services', '4,99 €/mois', 'Usage'],
        widths: [16, 28, 16, 16, 14, 8, 8, 16, 16, 10, 14, 22, 22, 22, 22, 22, 22, 22, 18, 22, 40, 22, 20],
        rows: data.map((m) => [
          m.pseudo, m.email, MEMBER_STATUS[m.status]?.[0] || m.status, m.city, m.country, m.points, m.referrals, d(m.created_at), d(m.verified_at), m.consent_marketing ? 'Oui' : 'Non', m.referrer,
          opt(q.situation.options, m.situation), opt(q.frequency, m.receive_frequency), list(m.receive_countries), opt(q.frequency, m.send_frequency), list(m.send_countries),
          opt(q.interest, m.interest_transfers), opt(q.shopFrequency.options, m.local_shop_frequency), opt(q.shopSpend.options, m.local_shop_spend), opt(q.interest, m.interest_cashback),
          list(m.services, q.services.options), opt(q.pay.options, m.willing_to_pay), opt(q.usage.options, m.usage_intent),
        ]),
      },
    ],
    'krisma-membres',
  )
}

export async function exportRanking() {
  const { data, error } = await supabase.rpc('admin_export_ranking', { p_size: 2000 })
  if (error) throw error
  await save(
    [
      {
        sheet: 'Classement final',
        head: ['Rang', 'Nom affiché', 'E-mail', 'Ville', 'Pays', 'Points', 'Filleuls', 'Commerces', 'Validé le'],
        widths: [8, 18, 30, 18, 16, 10, 10, 12, 18],
        rows: data.map((r) => [Number(r.rank), r.pseudo, r.email, r.city, r.country, r.points, r.referrals, r.shops, d(r.verified_at)]),
      },
    ],
    'krisma-classement-final',
  )
}

// Chat : une ligne par question posée, avec la réponse de l'équipe.
export const CHAT_TOPIC = {
  pricing: 'Prix', security: 'Sécurité / fiabilité', countries: 'Pays', account_card: 'Compte et carte', transfers: 'Transferts',
  waitlist_points: 'Liste d’attente et points', shops_map: 'Commerces / KRISMA Map', partnership: 'Partenariat commerçant', account_help: 'Connexion / inscription', other: 'Autre',
}
export const CHAT_KIND = { member: 'Inscrit', registrant: 'Inscription en cours', visitor: 'Visiteur anonyme' }
export async function exportChat() {
  const { data, error } = await supabase.rpc('admin_chat_export')
  if (error) throw error
  await save(
    [
      {
        sheet: 'Questions',
        head: ['Date', 'Nom', 'Type', 'E-mail', 'Sujet', 'Statut', 'Langue', 'Page', 'Question', 'Réponse', 'Répondu le'],
        widths: [16, 20, 18, 26, 22, 12, 8, 18, 60, 60, 16],
        rows: data.map((r) => [d(r.asked_at), r.name || 'Anonyme', CHAT_KIND[r.kind] || r.kind, r.email, CHAT_TOPIC[r.topic] || r.topic, { open: 'En attente', answered: 'Répondu', closed: 'Fermé' }[r.status], r.locale?.toUpperCase(), r.page, r.question, r.reply, d(r.replied_at)]),
      },
    ],
    'krisma-questions',
  )
}

// Exports CSV de la campagne (point-virgule + BOM : s'ouvrent tels quels dans Excel en français).
function saveCsv(head, rows, name) {
  const cell = (v) => {
    const s = v == null ? '' : String(v)
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = '\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `${name}-${day()}.csv` })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// kind : 'rewards' (récompenses), 'ranking' (classement de tous les membres classés), 'members' (tous les membres validés)
// Lecture par pages de 1 000 (limite de l'API), jusqu'à 20 000 lignes.
async function rewardRows() {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc('admin_export_rewards').range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

export async function exportCampaignCsv(kind, preview = null) {
  const rows = (preview ? await preview('admin_export_rewards') : await rewardRows()) || []
  // Campagne V3 : plus de groupe ; l'identifiant interne sert seulement au rapprochement.
  const state = rows[0]?.final ? 'définitif' : 'provisoire'
  const zone = (r) => (r == null ? '' : r <= 2000 ? 'Top 2 000' : r <= 10000 ? 'Top 10 000' : 'Hors Top 10 000')
  if (kind === 'ranking') {
    const r = rows.filter((x) => x.rank != null).sort((a, b) => a.rank - b.rank)
    return saveCsv(['Rang', 'Zone', 'Pseudo', 'E-mail', 'Points', 'Parrainages', 'Mois du classement'], r.map((x) => [x.rank, zone(x.rank), x.pseudo, x.email, x.points, x.referrals, x.ranking_months]), 'krisma-classement')
  }
  if (kind === 'members') {
    return saveCsv(['ID interne', 'Pseudo', 'E-mail', 'Points', 'Rang', 'Zone'], rows.map((x) => [x.member_id, x.pseudo, x.email, x.points, x.rank ?? '', zone(x.rank)]), 'krisma-membres-campagne')
  }
  return saveCsv(
    ['ID interne', 'Rang', 'Zone', 'Pseudo', 'E-mail', 'Points', 'Parrainages', 'Mois garantis', 'Mois du classement', 'Mois de parrainage', 'Récompense retenue', 'Total mois offerts', 'Statut'],
    rows.map((x) => [x.member_id, x.rank ?? '', zone(x.rank), x.pseudo, x.email, x.points, x.referrals, x.guaranteed_months ?? 3, x.ranking_months, x.referral_months, x.ranking_months > 0 ? 'Classement' : x.referral_months > 0 ? 'Parrainage' : 'Aucune', x.total_months, state]),
    'krisma-recompenses',
  )
}
