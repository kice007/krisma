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
        'En rejoignant la communauté KRISMA, tu bénéficies d’un accès prioritaire au lancement, tu participes à la construction de nos futurs services et tu contribues au développement du réseau KRISMA Partners dans ta ville.',
        'Tu peux également tenter de remporter des récompenses avant même le lancement.',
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
        'Plus tu participes, plus tu cumules de points et améliores ta position au classement.',
      ]],
      ['Quelles sont les récompenses et comment y être éligible ?', [
        'Les récompenses seront dévoilées prochainement.',
        { note: { title: 'Pour être éligible aux récompenses, tu dois remplir deux conditions :', items: [
          'Cumuler au minimum 500 points.',
          'Figurer parmi les 2 000 membres les mieux classés à la clôture de la campagne.',
        ] } },
      ]],
      ["Comment inviter quelqu'un à rejoindre KRISMA ?", [
        'Après ton inscription, tu disposes d’un lien de parrainage personnel.',
        'Il te suffit de partager ce lien avec tes amis, ta famille, tes collègues ou ton entourage via WhatsApp, SMS ou les réseaux sociaux.',
        'Chaque personne qui valide son inscription grâce à ton lien te rapporte 50 points.',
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
      ['Puis-je encore gagner une récompense si plus de 2 000 personnes sont déjà inscrites ?', [
        'Bien sûr ! Ta position au classement dépend du nombre de points que tu as cumulés et non simplement de ton ordre d’inscription.',
        'Tu peux donc rejoindre la communauté à tout moment pendant la campagne, cumuler des points et intégrer les 2 000 premières places du classement.',
      ]],
    ],
  },
  en: {
    title: 'All about the KRISMA waitlist',
    items: [
      ['Why join the KRISMA waitlist?', [
        'By joining the KRISMA community, you get priority access at launch, you help shape our future services and you help grow the KRISMA Partners network in your city.',
        'You can also try to win rewards before the launch.',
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
        'The more you take part, the more points you collect and the higher you climb on the leaderboard.',
      ]],
      ['What are the rewards and how do I qualify?', [
        'The rewards will be revealed soon.',
        { note: { title: 'To qualify for the rewards, you must meet two conditions:', items: [
          'Collect at least 500 points.',
          'Be among the 2,000 highest-ranked members when the campaign closes.',
        ] } },
      ]],
      ['How do I invite someone to join KRISMA?', [
        'Once you have signed up, you get a personal referral link.',
        'Just share it with your friends, family, colleagues or anyone around you via WhatsApp, text message or social media.',
        'Each person who confirms their sign-up through your link earns you 50 points.',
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
      ['Can I still win a reward if more than 2,000 people have already signed up?', [
        'Of course! Your position on the leaderboard depends on the points you have collected, not simply on when you signed up.',
        'So you can join the community at any time during the campaign, collect points and make it into the top 2,000 on the leaderboard.',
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
