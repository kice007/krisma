// Page « À propos » (/a-propos). Source : « Création de la section À propos de KRISMA » v1.0
// et maquette validée le 30/11/2026 (screen.pen, « Page À propos »). Version anglaise traduite.
// Fichier sans JSX : aussi lu par scripts/seo-build.mjs.

export const FOUNDERS = [
  {
    name: 'Christian Ehouman',
    img: '/img/landing/equipe-christian.webp',
    linkedin: 'https://www.linkedin.com/in/christian-ehouman-765579169/',
    role: { fr: 'CEO & fondateur', en: 'CEO & founder' },
  },
  {
    name: 'Ivan Ehouman',
    img: '/img/landing/equipe-ivan.webp',
    linkedin: 'https://www.linkedin.com/in/ehouman-christ-ivan-2b0982222/',
    role: { fr: 'CTO & co-fondateur', en: 'CTO & co-founder' },
  },
]

export const ABOUT = {
  fr: {
    eyebrow: 'À propos de KRISMA',
    title: 'Au-delà des frontières, au cœur du quotidien.',
    story: [
      "KRISMA est né d'une conviction : les services financiers doivent s'adapter à la vie des individus, à leur mobilité, à leurs aspirations et à leurs habitudes du quotidien, et non l'inverse.",
      "Notre mission est de rendre la finance plus accessible, plus avantageuse et sans frontières, en facilitant la mobilité financière, en améliorant le pouvoir d'achat de nos utilisateurs et en contribuant au développement des commerces de proximité.",
      "En commençant par l'Afrique et l'Europe, nous construisons un écosystème financier qui rapproche les individus, renforce les liens entre les communautés et favorise le dynamisme de l'économie locale.",
      "Nous croyons en un modèle dans lequel la réussite des uns contribue à celle des autres. Notre ambition est de bâtir une nouvelle génération de services financiers, capable d'accompagner chacun, où qu'il soit et où que ses projets le mènent.",
    ],
    slogan: 'Further, Together!',
    photo: (name) => `Portrait de ${name}`,
    linkedin: (name) => `Profil LinkedIn de ${name} (nouvel onglet)`,
    mission: {
      eyebrow: 'Notre mission',
      title: 'Une finance plus accessible, plus avantageuse et sans frontières.',
      pillars: [
        ['Mobilité financière', "Des services qui vous suivent, où que vous soyez, entre l'Europe et l'Afrique."],
        ["Pouvoir d'achat", 'Du cashback dans les commerces où vous dépensez déjà votre argent.'],
        ['Commerces de proximité', "Le réseau KRISMA Partners, pour faire vivre l'économie locale."],
      ],
    },
    origin: {
      eyebrow: 'Notre point de départ',
      title: "En commençant par l'Afrique et l'Europe.",
      items: ['Rapprocher les individus', 'Renforcer les liens entre les communautés', "Favoriser le dynamisme de l'économie locale"],
    },
  },
  en: {
    eyebrow: 'About KRISMA',
    title: 'Beyond borders, at the heart of everyday life.',
    story: [
      'KRISMA was born from a conviction: financial services should adapt to people’s lives, their mobility, their aspirations and their everyday habits, not the other way round.',
      'Our mission is to make finance more accessible, more rewarding and borderless, by making it easier to move money, improving our users’ purchasing power and helping local shops grow.',
      'Starting with Africa and Europe, we are building a financial ecosystem that brings people closer, strengthens the ties between communities and boosts the local economy.',
      'We believe in a model where everyone’s success contributes to the success of others. Our ambition is to build a new generation of financial services, able to support everyone, wherever they are and wherever their plans take them.',
    ],
    slogan: 'Further, Together!',
    photo: (name) => `Portrait of ${name}`,
    linkedin: (name) => `${name}’s LinkedIn profile (new tab)`,
    mission: {
      eyebrow: 'Our mission',
      title: 'Finance that is more accessible, more rewarding and borderless.',
      pillars: [
        ['Financial mobility', 'Services that follow you wherever you are, between Europe and Africa.'],
        ['Purchasing power', 'Cashback at the shops where you already spend your money.'],
        ['Local shops', 'The KRISMA Partners network, to keep the local economy alive.'],
      ],
    },
    origin: {
      eyebrow: 'Where we start',
      title: 'Starting with Africa and Europe.',
      items: ['Bringing people closer', 'Strengthening the ties between communities', 'Boosting the local economy'],
    },
  },
}
