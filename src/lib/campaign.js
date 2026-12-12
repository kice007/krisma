// Règles de la campagne V3 (miroir des migrations 24 et 26, à garder identiques).
// Le serveur reste la référence : ces valeurs ne servent qu'à l'affichage
// quand les données du serveur ne sont pas encore chargées.
export const CAMPAIGN = {
  capacity: 20000,
  bonusSize: 10000, // seul le Top 10 000 final peut recevoir un bonus
  initialMonths: 3,
  minPoints: 500,
  topSize: 2000,
  referralStep: 3,
  referralCap: 3,
  points: { signup: 170, referral: 50, shop: 20, vote: 5 },
}

export const TIERS = [
  { from: 1, to: 10, months: 24 },
  { from: 11, to: 50, months: 18 },
  { from: 51, to: 100, months: 15 },
  { from: 101, to: 250, months: 12 },
  { from: 251, to: 500, months: 9 },
  { from: 501, to: 1000, months: 7 },
  { from: 1001, to: 2000, months: 6 },
]

// Couleurs des paliers : du plus haut (orange KRISMA) au plus bas (neutre).
export const TIER_TONE = [
  'bg-marque text-white',
  'bg-[#ffe6d5] text-[#c2410c]',
  'bg-[#fef3c7] text-[#b45309]',
  'bg-[#dcf5e4] text-vert',
  'bg-[#dbeafe] text-[#1d4ed8]',
  'bg-[#ede9fe] text-[#6d28d9]',
  'bg-clair text-noir',
]

/** Palier acquis pour un rang et un total de points (null si aucun). */
export function tierOf(rank, points, minPoints = CAMPAIGN.minPoints) {
  if (rank == null || rank > CAMPAIGN.bonusSize || Number(points) < minPoints) return null
  const i = TIERS.findIndex((x) => rank >= x.from && rank <= x.to)
  return i < 0 ? null : { ...TIERS[i], index: i }
}

/** Mois de bonus au rang actuel (V3 §5) : palier, sinon parrainage dans le Top 10 000, sans cumul. */
export function bonusOf(rank, points, referrals) {
  const tier = tierOf(rank, points)
  if (tier) return { ranking: tier.months, referral: 0 }
  return { ranking: 0, referral: rank != null && rank <= CAMPAIGN.bonusSize ? referralMonths(referrals) : 0 }
}

export const referralMonths = (n) => Math.min(Math.floor(Math.max(Number(n) || 0, 0) / CAMPAIGN.referralStep), CAMPAIGN.referralCap)

/** Points effectifs du barème (serveur si connu, sinon valeurs par défaut). */
export const pointsOf = (rules, kind) => Number(rules?.points?.[kind] ?? CAMPAIGN.points[kind])
