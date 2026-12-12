// FAQ de la landing (vouvoiement) et de la liste d'attente (tutoiement).
// Source : « Refonte des sections FAQ du site web » v1.0 (30/11/2026). La version anglaise est une traduction.
// Une réponse est une liste de blocs :
//   'texte'                                  paragraphe
//   { ol: [...] } / { ul: [...] }            liste numérotée / à puces
//   { table: { head: [a, b], rows: [[a, b], ...] } }
//   { note: { title, items: [...] } }        encadré mis en évidence (conditions)
// Ce fichier est aussi lu par scripts/seo-build.mjs (texte brut via faqPlain).

export const HOME_FAQ = {
  fr: {
    title: 'Tout savoir sur KRISMA',
    items: [
      ["Qu'est-ce que KRISMA ?", [
        'KRISMA est une fintech qui ambitionne de simplifier votre quotidien financier. Un compte européen, une carte de paiement, des transferts internationaux et du cashback dans vos commerces préférés, réunis dans une seule application.',
      ]],
      ["À qui s'adresse KRISMA ?", [
        "KRISMA s'adresse à toutes les personnes souhaitant mieux gérer leur argent, économiser sur leurs dépenses quotidiennes ou faciliter leurs échanges financiers entre l'Europe et l'Afrique.",
      ]],
      ['Combien coûte KRISMA ?', [
        "L'abonnement KRISMA est prévu à 4,99 € par mois, avec les trois premiers mois offerts pour vous permettre de découvrir nos services et de profiter de leurs avantages.",
      ]],
      ['Comment fonctionne le cashback et dans quels commerces pourrai-je en bénéficier ?', [
        'En réglant vos achats avec votre carte KRISMA dans les commerces membres du réseau KRISMA Partners, vous pourrez récupérer une partie du montant de vos achats directement sur votre compte.',
        "Épiceries, boucheries, boulangeries, restaurants, salons de coiffure et bien d'autres : notre ambition est de vous faire économiser là où vous dépensez déjà votre argent.",
      ]],
      ["Pourrai-je envoyer et recevoir de l'argent entre l'Europe et l'Afrique ?", [
        "Oui ! KRISMA prévoit de vous permettre d'envoyer de l'argent instantanément vers les pays africains pris en charge, mais également d'en recevoir depuis l'Afrique, directement sur votre compte européen, sans avoir besoin d'une application de transfert supplémentaire.",
      ]],
      ['Pourrai-je utiliser KRISMA comme compte principal ?', [
        'Oui. KRISMA est conçu pour vous accompagner dans vos opérations financières du quotidien grâce à un compte européen avec IBAN, une carte de paiement et des services financiers adaptés à vos besoins.',
      ]],
      ['Quand KRISMA sera-t-il disponible ?', [
        "KRISMA est actuellement en cours de développement. En rejoignant notre liste d'attente, vous serez informé en priorité de nos avancées et du lancement de nos services.",
      ]],
    ],
  },
  en: {
    title: 'All about KRISMA',
    items: [
      ['What is KRISMA?', [
        'KRISMA is a fintech that aims to make your everyday finances simpler. A European account, a payment card, international transfers and cashback at your favourite shops, all in one app.',
      ]],
      ['Who is KRISMA for?', [
        'KRISMA is for anyone who wants to manage their money better, save on everyday spending or make it easier to move money between Europe and Africa.',
      ]],
      ['How much does KRISMA cost?', [
        'The KRISMA subscription is planned at €4.99 per month, with the first three months free so you can discover our services and enjoy their benefits.',
      ]],
      ['How does cashback work, and at which shops will I get it?', [
        'When you pay with your KRISMA card at shops in the KRISMA Partners network, you get part of the amount back directly into your account.',
        'Grocers, butchers, bakeries, restaurants, hair salons and many more: our aim is to help you save where you already spend your money.',
      ]],
      ['Will I be able to send and receive money between Europe and Africa?', [
        'Yes! KRISMA plans to let you send money instantly to supported African countries, and also receive money from Africa, directly into your European account, without needing a separate transfer app.',
      ]],
      ['Can I use KRISMA as my main account?', [
        'Yes. KRISMA is designed to support your everyday finances with a European account with an IBAN, a payment card and financial services suited to your needs.',
      ]],
      ['When will KRISMA be available?', [
        'KRISMA is currently in development. By joining our waitlist, you will be the first to hear about our progress and the launch of our services.',
      ]],
    ],
  },
}

export const WAITLIST_FAQ = {
  fr: {
    title: "Tout savoir sur la liste d'attente KRISMA",
    items: [
      ["Pourquoi rejoindre la liste d'attente KRISMA ?", [
        'En rejoignant la communauté KRISMA, tu profites de tes 3 premiers mois d’abonnement offerts, tu participes à la construction de nos futurs services et tu contribues au développement du réseau KRISMA Partners dans ta ville.',
        'Tu peux également tenter de remporter des récompenses avant même le lancement.',
      ]],
      ['Quels avantages vais-je recevoir ?', [
        '3 mois d’abonnement offerts pour tous, et jusqu’à 24 mois supplémentaires selon ton classement final et les conditions de la campagne.',
        'La liste d’attente est limitée à 20 000 inscriptions validées. Les 10 000 membres les mieux classés à la clôture peuvent gagner des mois supplémentaires.',
      ]],
      ['La préinscription est-elle gratuite et sans engagement ?', [
        'Oui ! Rejoindre la liste d’attente KRISMA est entièrement gratuit et ne t’engage pas à ouvrir un compte lors du lancement.',
      ]],
      ["Puis-je m'inscrire quelle que soit ma ville ?", [
        'Oui ! Tu peux rejoindre la communauté KRISMA quelle que soit ta ville. Ta participation nous aide à identifier les villes et les commerces dans lesquels développer le réseau KRISMA Partners.',
      ]],
      ['Comment gagner des points ?', [
        'Tu peux cumuler des points en réalisant différentes actions :',
        { table: { head: ['Action', 'Points'], rows: [
          ['Valider ton inscription', '+170'],
          ['Inviter une personne qui valide son inscription', '+50'],
          ['Proposer un nouveau commerce qui sera validé', '+20'],
          ['Voter pour un commerce', '+5'],
        ] } },
        'Plus tu participes, plus tu cumules de points et améliores ta position au classement. Tous les participants gagnent des points, quelle que soit leur date d’inscription.',
      ]],
      ['Comment gagner des mois d’abonnement supplémentaires ?', [
        'Tes points déterminent ton rang. À la clôture, ton rang final et tes parrainages validés décident de tes mois en plus.',
        { note: { title: 'Top 2 000 avec au moins 500 points :', items: [
          'Places 1 à 10 : 24 mois, places 11 à 50 : 18 mois, places 51 à 100 : 15 mois.',
          'Places 101 à 250 : 12 mois, places 251 à 500 : 9 mois, places 501 à 1 000 : 7 mois, places 1 001 à 2 000 : 6 mois.',
        ] } },
        'Places 2 001 à 10 000, ou Top 2 000 sous les 500 points : 1 mois par tranche de 3 parrainages validés, jusqu’à 3 mois. Au-delà de la 10 000e place : 3 mois offerts, sans bonus.',
      ]],
      ['Puis-je être récompensé après 10 000 inscriptions ?', [
        'Oui. Ton classement dépend de tes points, pas de ta date d’inscription. Tant que la campagne est ouverte, tu peux progresser et accéder aux récompenses.',
      ]],
      ['Dois-je intégrer le Top 2 000 ?', [
        'Non. Dans le Top 10 000 final, tes parrainages validés peuvent aussi te donner jusqu’à 3 mois supplémentaires.',
      ]],
      ['Puis-je cumuler les bonus ?', [
        'Non. Si tu remplis les conditions du Top 2 000, tu reçois le bonus de ton rang.',
        'Exemple : à la 150e place avec plus de 500 points et 15 parrainages validés, tu obtiens 3 mois + 12 mois du classement, soit 15 mois offerts (et non 18).',
      ]],
      ["Comment inviter quelqu'un à rejoindre KRISMA ?", [
        'Après ton inscription, tu disposes d’un lien de parrainage personnel.',
        'Il te suffit de partager ce lien avec tes amis, ta famille, tes collègues ou ton entourage via WhatsApp, SMS ou les réseaux sociaux.',
        'Chaque personne qui valide son inscription grâce à ton lien te rapporte 50 points. Si tu termines dans le Top 10 000, chaque tranche de 3 parrainages validés compte pour un mois offert (3 au maximum).',
        'Tu peux inviter autant de personnes que tu le souhaites.',
      ]],
      ["Qu'est-ce que KRISMA Map ?", [
        'KRISMA Map est un espace participatif qui te permet de découvrir les commerces proposés par la communauté, de voter pour ceux que tu aimerais voir rejoindre le réseau KRISMA Partners et de proposer tes propres commerces préférés.',
        'Grâce à ta participation, tu nous aides à construire un réseau de cashback adapté à tes habitudes d’achat.',
      ]],
      ['Comment proposer un commerce ?', [
        'Pour proposer un commerce, il te suffit de suivre ces étapes :',
        { ol: [
          'Rends-toi dans la section KRISMA Map.',
          'Clique sur « Proposer un commerce ».',
          'Renseigne le nom du commerce.',
          'Sélectionne sa catégorie.',
          'Renseigne l’adresse du commerce.',
          'Clique sur « Envoyer la proposition ».',
        ] },
        'Chaque nouveau commerce proposé et validé te rapporte 20 points.',
        'Tu peux proposer autant de commerces que tu le souhaites dans ta ville.',
      ]],
      ['Quand commence la gratuité ?', [
        'À l’activation effective de ton compte KRISMA, et non à l’inscription ou à la clôture de la campagne. Seul l’abonnement est offert.',
      ]],
      ['Tous les services KRISMA sont-ils gratuits pendant cette période ?', [
        'Non. L’offre concerne uniquement l’abonnement KRISMA. Les autres frais (transferts d’argent, carte physique, autres services) restent soumis à la tarification applicable.',
      ]],
      ['Quand mes récompenses sont-elles définitives ?', [
        'Après la clôture et la validation du classement. D’ici là, ton bonus est provisoire : il peut augmenter ou disparaître selon l’évolution de ton rang.',
      ]],
    ],
  },
  en: {
    title: 'All about the KRISMA waitlist',
    items: [
      ['Why join the KRISMA waitlist?', [
        'By joining the KRISMA community, you get your first 3 months of subscription free, you help shape our future services and you help grow the KRISMA Partners network in your city.',
        'You can also try to win rewards before the launch.',
      ]],
      ['What rewards will I get?', [
        '3 months of subscription free for everyone, and up to 24 extra months depending on your final rank and the campaign rules.',
        'The waitlist is limited to 20,000 confirmed sign-ups. The 10,000 best-ranked members at closing can win extra months.',
      ]],
      ['Is signing up free and with no commitment?', [
        'Yes! Joining the KRISMA waitlist is completely free and does not commit you to opening an account at launch.',
      ]],
      ['Can I sign up wherever I live?', [
        'Yes! You can join the KRISMA community whatever your city. Your participation helps us identify the cities and shops where we should grow the KRISMA Partners network.',
      ]],
      ['How do I earn points?', [
        'You can collect points through different actions:',
        { table: { head: ['Action', 'Points'], rows: [
          ['Confirm your sign-up', '+170'],
          ['Invite someone who confirms their sign-up', '+50'],
          ['Suggest a new shop that gets approved', '+20'],
          ['Vote for a shop', '+5'],
        ] } },
        'The more you take part, the more points you collect and the higher you climb on the leaderboard. Every participant earns points, whenever they signed up.',
      ]],
      ['How do I earn extra months of subscription?', [
        'Your points set your rank. At closing, your final rank and your confirmed referrals decide your extra months.',
        { note: { title: 'Top 2,000 with at least 500 points:', items: [
          'Places 1 to 10: 24 months, places 11 to 50: 18 months, places 51 to 100: 15 months.',
          'Places 101 to 250: 12 months, places 251 to 500: 9 months, places 501 to 1,000: 7 months, places 1,001 to 2,000: 6 months.',
        ] } },
        'Places 2,001 to 10,000, or Top 2,000 under 500 points: 1 month for every 3 confirmed referrals, up to 3 months. Beyond 10,000th place: 3 free months, no bonus.',
      ]],
      ['Can I still be rewarded after 10,000 sign-ups?', [
        'Yes. Your rank depends on your points, not on when you signed up. While the campaign is open, you can climb and reach the rewards.',
      ]],
      ['Do I have to reach the Top 2,000?', [
        'No. In the final Top 10,000, your confirmed referrals can also give you up to 3 extra months.',
      ]],
      ['Can I combine the bonuses?', [
        'No. If you meet the Top 2,000 conditions, you get the bonus for your rank.',
        'Example: in 150th place with over 500 points and 15 confirmed referrals, you get 3 months + 12 leaderboard months, so 15 free months (not 18).',
      ]],
      ['How do I invite someone to join KRISMA?', [
        'Once you have signed up, you get a personal referral link.',
        'Just share it with your friends, family, colleagues or anyone around you via WhatsApp, text message or social media.',
        'Each person who confirms their sign-up through your link earns you 50 points. If you finish in the Top 10,000, every 3 confirmed referrals count towards a free month (3 at most).',
        'You can invite as many people as you like.',
      ]],
      ['What is KRISMA Map?', [
        'KRISMA Map is a community space where you can discover the shops suggested by other members, vote for the ones you would like to see join the KRISMA Partners network, and suggest your own favourite shops.',
        'By taking part, you help us build a cashback network that fits the way you shop.',
      ]],
      ['How do I suggest a shop?', [
        'To suggest a shop, just follow these steps:',
        { ol: [
          'Go to the KRISMA Map section.',
          'Click “Suggest a shop”.',
          'Enter the name of the shop.',
          'Choose its category.',
          'Enter the address of the shop.',
          'Click “Send the suggestion”.',
        ] },
        'Each new shop you suggest that gets approved earns you 20 points.',
        'You can suggest as many shops in your city as you like.',
      ]],
      ['When do the free months start?', [
        'When your KRISMA account is actually activated, not when you sign up or when the campaign closes. Only the subscription is free.',
      ]],
      ['Are all KRISMA services free during that time?', [
        'No. The offer covers the KRISMA subscription only. Other fees (money transfers, the physical card, other services) follow the applicable pricing.',
      ]],
      ['When are my rewards final?', [
        'After the campaign closes and the leaderboard is validated. Until then, your bonus is provisional: it can grow or disappear as your rank changes.',
      ]],
    ],
  },
}

// Texte brut d'une réponse (données structurées, page HTML sans JavaScript).
export function faqPlain(blocks) {
  return blocks
    .map((b) => {
      if (typeof b === 'string') return b
      if (b.ol) return b.ol.map((x, i) => `${i + 1}. ${x}`).join(' ')
      if (b.ul) return b.ul.join(' ')
      if (b.table) return b.table.rows.map(([a, c]) => `${a} : ${c}`).join(' ; ') + '.'
      if (b.note) return `${b.note.title} ${b.note.items.join(' ')}`
      return ''
    })
    .join(' ')
}
