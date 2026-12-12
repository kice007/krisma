// Textes de la campagne V3 (KRISMA_Spec_Dev_Waitlist_V3, détails V2), FR / EN.
// Utilisés par la page waitlist (compteur, récompenses, parrainage) et la landing (compteur).
// Règle : l'engagement compte, jamais la date d'inscription.

const fr = {
  // Compteur (V2 §4)
  title: 'La communauté KRISMA grandit.',
  text: [
    'Tu peux encore rejoindre la communauté et progresser dans le classement pour débloquer des récompenses supplémentaires.',
    "Ton classement dépend de tes points, pas de ta date d'inscription.",
  ],
  state: {
    1: { title: 'Les inscriptions sont ouvertes à tous.', text: "Tous les participants gagnent des points et peuvent progresser jusqu'à la clôture de la campagne." },
    3: { title: 'La communauté KRISMA compte désormais 20 000 membres !', text: "Merci pour ton engagement. La campagne est terminée et les récompenses sont en cours de validation. Tu seras informé de ton résultat définitif après vérification." },
  },
  stats: {
    members: (n) => (n > 1 ? 'participants' : 'participant'),
    placesLeft: 'places restantes',
    percent: 'de la liste remplie',
  },
  bar: (n, cap) => `${n} / ${cap} participants`,
  left: (n) => `${n} places restantes`,
  highlights: ['3 mois offerts pour tous', "Jusqu'à 27 mois offerts au total", "Ton rang compte, pas ta date d'inscription", '20 000 places au total'],
  cta: "Rejoindre la liste d'attente",
  secondary: 'Découvrir les récompenses',
  closedCta: 'Se connecter',
  // Tableau des récompenses (V3 §2 et §3)
  rewards: {
    title: 'Ton engagement fait la différence.',
    sub: "Tous les membres bénéficient de 3 mois d'abonnement offerts. Les 10 000 membres les mieux classés pourront gagner des mois supplémentaires. Ta récompense dépend de ton engagement, pas de ta date d'inscription.",
    head: ['Rang final', 'Bonus', 'Total offert'],
    zones: {
      top2000: { label: 'Top 2 000', title: 'Bonus de classement', cond: '500 points minimum' },
      top10000: { label: 'Top 10 000', title: 'Bonus de parrainage', cond: 'Selon tes parrainages validés' },
      rest: { label: '10 001 à 20 000', title: 'Mois garantis', cond: 'Pour tous les participants' },
    },
    rank: (a, b) => `${a} – ${b}`,
    summit: 'Sommet',
    months: (n) => `${n} mois`,
    plus: (n) => `+${n} mois`,
    upTo: (a, b) => `${a} à +${b} mois`,
    totalRange: (a, b) => `${a} à ${b} mois`,
    none: 'Aucun',
    minNote: "Top 2 000 : au moins 500 points validés. À défaut, le bonus de parrainage s'applique si tu es dans le Top 10 000. Les deux bonus ne se cumulent pas.",
    provisional: 'Classement et récompenses restent provisoires jusqu’à la clôture de la campagne et la vérification des résultats. Un bonus provisoire peut augmenter ou disparaître.',
    activation: "Les mois offerts démarrent à l'activation de ton compte KRISMA, pas à l'inscription. Seul l'abonnement est offert : les frais de transfert, de carte physique et des autres services restent soumis à la tarification KRISMA.",
    rules: 'Lire le règlement',
  },
  // Parrainage (V3 §3, V2 §13)
  referral: {
    title: 'Invite tes proches. Prolonge ta gratuité.',
    sub: "Tu n'as pas besoin d'intégrer le Top 2 000 pour bénéficier de mois supplémentaires. Si tu termines parmi les 10 000 membres les mieux classés, tes parrainages peuvent aussi te récompenser.",
    cards: [3, 6, 9],
    card: (n) => `${n} proches parrainés et validés`,
    bonus: (m) => `+${m} mois`,
    total: (t) => `${t} mois au total`,
    note: 'Parrainages validés uniquement. Bonus réservé aux participants éligibles du Top 10 000 final. Les bonus de classement et de parrainage ne sont pas cumulables.',
  },
}

const en = {
  title: 'The KRISMA community is growing.',
  text: [
    'You can still join the community and climb the leaderboard to unlock extra rewards.',
    'Your rank depends on your points, not on when you signed up.',
  ],
  state: {
    1: { title: 'Sign-ups are open to everyone.', text: 'Every participant earns points and can climb until the campaign closes.' },
    3: { title: 'The KRISMA community now has 20,000 members!', text: "Thank you for taking part. The campaign is over and rewards are being checked. You'll be told your final result once it's verified." },
  },
  stats: {
    members: (n) => (n === 1 ? 'participant' : 'participants'),
    placesLeft: 'places left',
    percent: 'of the list filled',
  },
  bar: (n, cap) => `${n} / ${cap} participants`,
  left: (n) => `${n} places left`,
  highlights: ['3 free months for everyone', 'Up to 27 free months in total', 'Your rank counts, not your sign-up date', '20,000 places in total'],
  cta: 'Join the waitlist',
  secondary: 'See the rewards',
  closedCta: 'Log in',
  rewards: {
    title: 'Your commitment makes the difference.',
    sub: 'Every member gets 3 months of subscription free. The 10,000 best-ranked members can win extra months. Your reward depends on your commitment, not on when you signed up.',
    head: ['Final rank', 'Bonus', 'Total free'],
    zones: {
      top2000: { label: 'Top 2,000', title: 'Leaderboard bonus', cond: 'At least 500 points' },
      top10000: { label: 'Top 10,000', title: 'Referral bonus', cond: 'Based on your confirmed referrals' },
      rest: { label: '10,001 to 20,000', title: 'Guaranteed months', cond: 'For every participant' },
    },
    rank: (a, b) => `${a} – ${b}`,
    summit: 'Top',
    months: (n) => `${n} month${n === 1 ? '' : 's'}`,
    plus: (n) => `+${n} month${n === 1 ? '' : 's'}`,
    upTo: (a, b) => `${a} to +${b} months`,
    totalRange: (a, b) => `${a} to ${b} months`,
    none: 'None',
    minNote: "Top 2,000: at least 500 confirmed points. Otherwise, the referral bonus applies if you're in the Top 10,000. The two bonuses don't add up.",
    provisional: 'The leaderboard and rewards stay provisional until the campaign closes and results are checked. A provisional bonus can grow or disappear.',
    activation: 'Free months start when your KRISMA account is activated, not when you sign up. Only the subscription is free: fees for transfers, the physical card and other services follow KRISMA pricing.',
    rules: 'Read the rules',
  },
  referral: {
    title: 'Invite your friends. Extend your free months.',
    sub: "You don't need to reach the Top 2,000 to get extra months. If you finish among the 10,000 best-ranked members, your referrals can reward you too.",
    cards: [3, 6, 9],
    card: (n) => `${n} friends referred and confirmed`,
    bonus: (m) => `+${m} month${m === 1 ? '' : 's'}`,
    total: (t) => `${t} months in total`,
    note: 'Confirmed referrals only. Bonus reserved for eligible participants in the final Top 10,000. Leaderboard and referral bonuses do not add up.',
  },
}

export const CAMPAIGN_TEXT = { fr, en }
