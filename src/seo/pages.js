// Référencement (SEO) et moteurs génératifs (GEO) : une seule source pour
// - les balises mises à jour dans le navigateur à chaque page (useSeo.jsx),
// - les pages HTML statiques générées à la compilation (scripts/seo-build.mjs),
//   lisibles par les robots qui n'exécutent pas JavaScript (IA, réseaux sociaux).
// Fichier sans JSX ni dépendance : il est aussi importé par Node.

export const SITE = {
  url: 'https://www.krisma.io',
  name: 'KRISMA',
  locale: { fr: 'fr_FR', en: 'en_GB' },
  logo: 'https://www.krisma.io/icons/icon-512.png',
  email: 'contact@krisma.io',
}

// Pages publiques indexées (ordre du sitemap). Les autres sont en noindex.
export const PAGES = [
  {
    path: '/',
    image: '/og/og-landing.png',
    priority: '1.0',
    fr: {
      title: 'Plus loin, toujours ensemble. — KRISMA',
      description:
        'KRISMA prépare un compte européen, une carte et des transferts entre l’Europe et l’Afrique pour les étudiants et la diaspora africaine, avec du cashback chez les commerces partenaires. Rejoins la liste d’attente.',
    },
    en: {
      title: 'Further, together. — KRISMA',
      description:
        'KRISMA is building a European account, a card and transfers between Europe and Africa for students and the African diaspora, with cashback at partner shops. Join the waitlist.',
    },
  },
  {
    path: '/waitlist',
    image: '/og/og-waitlist.png',
    priority: '0.9',
    fr: {
      title: 'Liste d’attente KRISMA — 3 mois offerts, jusqu’à 27 mois',
      description:
        'Rejoins la liste d’attente KRISMA (20 000 places) : 3 mois d’abonnement offerts pour tous et jusqu’à 24 mois de plus pour les 10 000 membres les mieux classés. Ton engagement compte, pas ta date d’inscription.',
    },
    en: {
      title: 'KRISMA waitlist — 3 free months, up to 27 months',
      description:
        'Join the KRISMA waitlist (20,000 places): 3 months of subscription free for everyone and up to 24 more months for the 10,000 best-ranked members. Your commitment counts, not your sign-up date.',
    },
  },
  {
    path: '/a-propos',
    image: '/og/og-landing.png',
    priority: '0.8',
    fr: {
      title: 'À propos de KRISMA — Au-delà des frontières, au cœur du quotidien',
      description:
        'La mission de KRISMA : rendre la finance plus accessible, plus avantageuse et sans frontières, en commençant par l’Afrique et l’Europe. Découvrez notre histoire et nos fondateurs, Christian et Ivan Ehouman.',
    },
    en: {
      title: 'About KRISMA — Beyond borders, at the heart of everyday life',
      description:
        'KRISMA’s mission: make finance more accessible, more rewarding and borderless, starting with Africa and Europe. Discover our story and our founders, Christian and Ivan Ehouman.',
    },
  },
  {
    path: '/carte',
    image: '/og/og-waitlist.png',
    priority: '0.7',
    fr: {
      title: 'KRISMA Map — Les commerces proposés par la communauté',
      description:
        'Épiceries, boucheries, salons de coiffure, restaurants : la carte des commerces de proximité proposés et soutenus par les membres KRISMA, ville par ville, en vue du cashback KRISMA Partners.',
    },
    en: {
      title: 'KRISMA Map — Shops suggested by the community',
      description:
        'Grocers, butchers, hair salons, restaurants: the map of local shops suggested and supported by KRISMA members, city by city, ahead of KRISMA Partners cashback.',
    },
  },
  {
    path: '/classement',
    image: '/og/og-waitlist.png',
    priority: '0.6',
    fr: {
      title: 'Classement de la liste d’attente KRISMA',
      description: 'Le classement provisoire de la liste d’attente KRISMA. À la clôture, le Top 2 000 avec au moins 500 points gagne de 6 à 24 mois d’abonnement offerts, et le Top 10 000 jusqu’à 3 mois grâce au parrainage.',
    },
    en: {
      title: 'KRISMA waitlist leaderboard',
      description: 'The provisional KRISMA waitlist leaderboard. At closing, the Top 2,000 with at least 500 points win 6 to 24 months of subscription free, and the Top 10,000 up to 3 months through referrals.',
    },
  },
  {
    path: '/reglement',
    image: '/og/og-waitlist.png',
    priority: '0.4',
    fr: {
      title: 'Règles de la campagne liste d’attente KRISMA',
      description: 'Règlement de la campagne : points, parrainage, KRISMA Map, classement et égalités, récompenses, données personnelles.',
    },
    en: {
      title: 'KRISMA waitlist campaign rules',
      description: 'Campaign rules: points, referrals, KRISMA Map, leaderboard and ties, rewards, personal data.',
    },
  },
  {
    path: '/confidentialite',
    image: '/og/og-landing.png',
    priority: '0.3',
    fr: {
      title: 'Politique de confidentialité — KRISMA',
      description: 'Données collectées par la liste d’attente KRISMA, finalités, durée de conservation, sous-traitants et vos droits (RGPD).',
    },
    en: {
      title: 'Privacy policy — KRISMA',
      description: 'Data collected by the KRISMA waitlist, purposes, retention period, processors and your rights (GDPR).',
    },
  },
  {
    path: '/mentions-legales',
    image: '/og/og-landing.png',
    priority: '0.2',
    fr: {
      title: 'Mentions légales — KRISMA',
      description: 'KRISMA SASU, 47 rue Vivienne, 75002 Paris — RCS Paris 109 830 299. Éditeur, directeur de la publication, hébergement et statut de KRISMA.',
    },
    en: {
      title: 'Legal notice — KRISMA',
      description: 'KRISMA SASU, 47 rue Vivienne, 75002 Paris, France — RCS Paris 109 830 299. Publisher, publication director, hosting and KRISMA’s status.',
    },
  },
]

// Pages privées ou d'étape : titre seulement, jamais indexées.
const PRIVATE = [
  ['/waitlist/', { fr: 'Inscription — KRISMA', en: 'Sign-up — KRISMA' }],
  ['/connexion', { fr: 'Connexion — KRISMA', en: 'Log in — KRISMA' }],
  ['/espace/points', { fr: 'Mes points — KRISMA', en: 'My points — KRISMA' }],
  ['/espace/profil', { fr: 'Mon profil — KRISMA', en: 'My profile — KRISMA' }],
  ['/espace', { fr: 'Mon espace — KRISMA', en: 'My space — KRISMA' }],
  ['/admin', { fr: 'Administration — KRISMA', en: 'Admin — KRISMA' }],
]

export function pageFor(pathname) {
  const p = pathname.replace(/\/+$/, '') || '/'
  const pub = PAGES.find((x) => x.path === p)
  if (pub) return { ...pub, index: true }
  const priv = PRIVATE.find(([prefix]) => p.startsWith(prefix))
  if (priv) return { path: p, image: PAGES[0].image, index: false, fr: { title: priv[1].fr, description: PAGES[0].fr.description }, en: { title: priv[1].en, description: PAGES[0].en.description } }
  return { ...PAGES[0], index: true }
}

// FAQ de la landing et de la liste d'attente : voir src/data/faq.js.
