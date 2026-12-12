// Textes de la campagne v1.0 (Spec Doc §3, §4, §5, §10, §11), FR / EN.
// Utilisés par la page waitlist (section complète + récompenses) et la landing (bloc court).

const fr = {
  title: 'Les premiers arrivés seront les mieux récompensés.',
  text: [
    "Rejoins la liste d'attente KRISMA et profite de tes 3 premiers mois d'abonnement offerts.",
    "Fais partie des 10 000 premiers inscrits pour bénéficier d'un accès prioritaire et tente de gagner jusqu'à 24 mois d'abonnement supplémentaires.",
  ],
  state: {
    1: { title: 'Rejoins les 10 000 premiers membres KRISMA et débloque des récompenses exclusives.', text: 'Les inscriptions prioritaires et standard restent ouvertes selon les places disponibles.' },
    2: { title: 'Les places prioritaires ont toutes été réservées !', text: "Il est encore temps de rejoindre KRISMA et de profiter de tes 3 premiers mois d'abonnement offerts." },
    3: { title: 'Les 20 000 places de la campagne KRISMA ont été réservées. Merci pour ta confiance !', text: 'Les inscriptions à cette campagne sont closes. Les résultats seront publiés après vérification.' },
  },
  stats: {
    members: (n) => (n > 1 ? 'personnes déjà inscrites' : 'personne déjà inscrite'),
    priorityLeft: 'places prioritaires restantes',
    placesLeft: 'places restantes au total',
  },
  bar: (n, cap) => `${n} / ${cap} inscriptions`,
  marker: '10 000 · fin des places prioritaires',
  highlights: ['20 000 places disponibles', '10 000 accès prioritaires', '3 mois offerts pour tous', "Jusqu'à 27 mois offerts au total"],
  cta: "Rejoindre la liste d'attente",
  secondary: 'Découvrir les récompenses',
  closedCta: 'Se connecter',
  rewards: {
    title: "Jusqu'à 27 mois d'abonnement offerts.",
    sub: "Les récompenses sont réservées aux 10 000 premiers inscrits. Les mois gagnés s'ajoutent toujours à tes 3 mois offerts.",
    ranking: {
      title: 'Classement',
      sub: 'Top 2 000 à la clôture de la campagne, avec au moins 500 points.',
      head: ['Classement', 'Mois en plus', 'Total offert'],
      rank: (a, b) => `${a} à ${b}`,
    },
    referral: {
      title: 'Parrainage',
      sub: "1 mois par tranche de 3 parrainages validés, jusqu'à 3 mois. Pour ceux qui ne gagnent pas au classement.",
      head: ['Parrainages validés', 'Mois en plus', 'Total offert'],
      rows: [['0 à 2', 0], ['3 à 5', 1], ['6 à 8', 2], ['9 ou plus', 3]],
    },
    months: (n) => `${n} mois`,
    noCumul: "Classement et parrainage ne se cumulent pas : seule la meilleure des deux récompenses s'ajoute à tes 3 mois.",
    example: 'Exemple : 150e place avec plus de 500 points et 15 parrainages validés = 3 mois + 12 mois du classement, soit 15 mois offerts.',
    activation: "Les mois offerts démarrent à l'activation de ton compte KRISMA, pas à la préinscription. La gratuité concerne l'abonnement uniquement : les frais de transfert, de carte physique et des autres services restent soumis à la tarification KRISMA.",
    provisional: 'Classement et récompenses restent provisoires jusqu’à la clôture de la campagne et la vérification des résultats.',
    rules: 'Lire le règlement',
  },
}

const en = {
  title: 'The earliest will be the best rewarded.',
  text: [
    'Join the KRISMA waitlist and get your first 3 months of subscription free.',
    'Be one of the first 10,000 to sign up to get priority access and try to win up to 24 extra months of subscription.',
  ],
  state: {
    1: { title: 'Join the first 10,000 KRISMA members and unlock exclusive rewards.', text: 'Priority and standard sign-ups stay open while places remain.' },
    2: { title: 'All priority places have been taken!', text: "There's still time to join KRISMA and get your first 3 months of subscription free." },
    3: { title: 'All 20,000 places in the KRISMA campaign have been taken. Thank you for your trust!', text: 'Sign-ups for this campaign are closed. Results will be published once checked.' },
  },
  stats: {
    members: (n) => (n > 1 ? 'people already signed up' : 'person already signed up'),
    priorityLeft: 'priority places left',
    placesLeft: 'places left in total',
  },
  bar: (n, cap) => `${n} / ${cap} sign-ups`,
  marker: '10,000 · end of priority places',
  highlights: ['20,000 places available', '10,000 priority places', '3 free months for everyone', 'Up to 27 free months in total'],
  cta: 'Join the waitlist',
  secondary: 'See the rewards',
  closedCta: 'Log in',
  rewards: {
    title: 'Up to 27 months of subscription free.',
    sub: 'Rewards are reserved for the first 10,000 sign-ups. Months you win always add to your 3 free months.',
    ranking: {
      title: 'Leaderboard',
      sub: 'Top 2,000 when the campaign closes, with at least 500 points.',
      head: ['Rank', 'Extra months', 'Total free'],
      rank: (a, b) => `${a} to ${b}`,
    },
    referral: {
      title: 'Referrals',
      sub: "1 month for every 3 confirmed referrals, up to 3 months. For those who don't win on the leaderboard.",
      head: ['Confirmed referrals', 'Extra months', 'Total free'],
      rows: [['0 to 2', 0], ['3 to 5', 1], ['6 to 8', 2], ['9 or more', 3]],
    },
    months: (n) => `${n} month${n === 1 ? '' : 's'}`,
    noCumul: "Leaderboard and referral rewards don't add up: only the better of the two is added to your 3 months.",
    example: 'Example: 150th place with over 500 points and 15 confirmed referrals = 3 months + 12 leaderboard months, so 15 free months.',
    activation: 'Free months start when your KRISMA account is activated, not when you pre-register. Only the subscription is free: fees for transfers, the physical card and other services follow KRISMA pricing.',
    provisional: 'The leaderboard and rewards stay provisional until the campaign closes and results are checked.',
    rules: 'Read the rules',
  },
}

export const CAMPAIGN_TEXT = { fr, en }
