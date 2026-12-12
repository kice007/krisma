// Modèles des e-mails de campagne (maquettes E2 à E4 + campagne v1.0), FR / EN.
// Même habillage que les e-mails d'authentification (supabase/templates).

export type Template =
  | 'welcome' | 'referral_awarded' | 'shop_validated' | 'chat_reply' | 'verify_reminder'
  | 'month_unlocked' | 'campaign_closed' | 'campaign_announce'

// Barème courant (table points_config), lu par send-emails à chaque passage.
export type Points = { signup: number; referral: number; shop: number; vote: number }
export const DEFAULT_POINTS: Points = { signup: 170, referral: 50, shop: 20, vote: 5 }

export type Row = {
  id: number
  template: Template
  payload: Record<string, unknown>
  email: string
  locale: string
  pseudo: string
  notify_points: boolean
  referral_code: string
  points: number
  rank: number | null
  members: number
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function render(row: Row, site: string, pts: Points = DEFAULT_POINTS) {
  const en = row.locale === 'en'
  const nf = new Intl.NumberFormat(en ? 'en-GB' : 'fr-FR')
  const n = (x: unknown) => nf.format(Number(x ?? 0))
  const link = `${site}/waitlist?ref=${row.referral_code}`
  const shortLink = link.replace(/^https?:\/\/(www\.)?/, '')
  const rank = row.rank ? `#${n(row.rank)}` : '—'
  let subject: string
  // Bandeau noir : grand chiffre + légende (ex. « +170 » « points », « 3 » « mois offerts »)
  let head: [string, string]
  let title: string
  let paragraphs: string[]
  let cta: [string, string]
  let box: [string, string] | null = null

  const chat = row.template === 'chat_reply'
  if (chat) {
    // Réponse de l'équipe à une question posée dans le chat du site.
    head = [en ? 'Answer' : 'Réponse', '']
    const br = (x: unknown) => esc(x).replace(/\n/g, '<br>')
    subject = en ? 'The KRISMA team answered your question' : 'L’équipe KRISMA a répondu à ta question'
    title = en ? 'Here is our answer' : 'Voici notre réponse'
    paragraphs = [
      ...(row.payload.question ? [`<span style="color:#6b6b6b;">${en ? 'Your question' : 'Ta question'} : « ${br(row.payload.question)} »</span>`] : []),
      br(row.payload.reply),
      en ? 'Another question? Open the chat bubble on the site, we read everything.' : 'Une autre question ? Ouvre la bulle de discussion sur le site, on lit tout.',
    ]
    cta = [en ? 'Back to KRISMA' : 'Retourner sur KRISMA', site]
  } else if (row.template === 'verify_reminder') {
    // Rappel unique (fonction verify-reminder) : questionnaire fini, adresse jamais confirmée.
    // payload.link = lien personnel généré par Supabase Auth (une seule utilisation, durée limitée).
    head = [`+${pts.signup}`, 'points']
    subject = en ? `One click left to get your ${pts.signup} points` : `Plus qu’un clic pour obtenir tes ${pts.signup} points`
    title = en ? 'Your sign-up is not confirmed yet' : 'Ton inscription n’est pas encore validée'
    paragraphs = en
      ? ['You answered the KRISMA questionnaire, thank you! But your email address was never confirmed, so your sign-up is on hold: no points for you, and none for the person who invited you.', `One click on the button below confirms your address, validates your sign-up and credits your ${pts.signup} points. You will then choose your password.`, '<span style="color:#6b6b6b;">This link is personal, valid for 24 hours and works only once.</span>']
      : ['Tu as répondu au questionnaire KRISMA, merci ! Mais ton adresse e-mail n’a jamais été confirmée : ton inscription est en attente, sans points pour toi ni pour la personne qui t’a invité·e.', `Un clic sur le bouton ci-dessous confirme ton adresse, valide ton inscription et te crédite tes ${pts.signup} points. Tu choisiras ensuite ton mot de passe.`, '<span style="color:#6b6b6b;">Ce lien est personnel, valable 24 heures et ne fonctionne qu’une seule fois.</span>']
    cta = [en ? 'Confirm my address' : 'Confirmer mon adresse', String(row.payload.link ?? site)]
  } else if (row.template === 'welcome') {
    const num = row.payload.signup_number ? n(row.payload.signup_number) : null
    if (row.payload.group === 'standard') {
      // Groupe standard (n° 10 001 à 20 000) : 3 mois offerts, ni points ni classement.
      head = ['3', en ? 'months free' : 'mois offerts']
      subject = en ? 'Your place on the KRISMA waitlist is confirmed' : 'Ta place sur la liste d’attente KRISMA est confirmée'
      title = en ? 'Your place is reserved!' : 'Ta place est réservée !'
      paragraphs = en
        ? [`Your sign-up is confirmed: you are member no. ${num ?? '—'} of the KRISMA waitlist, in the standard group. The 10,000 priority places are taken, but your first 3 months of subscription are free.`, 'You can still suggest the shops in your neighbourhood on KRISMA Map and vote for your favourites: they help KRISMA choose its first partners.', '<span style="color:#6b6b6b;">Your free months start when your KRISMA account is activated.</span>']
        : [`Ton inscription est validée : tu es le membre n° ${num ?? '—'} de la liste d’attente KRISMA, dans le groupe standard. Les 10 000 places prioritaires sont prises, mais tes 3 premiers mois d’abonnement sont offerts.`, 'Tu peux toujours proposer les commerces de ton quartier sur KRISMA Map et voter pour tes favoris : ils aident KRISMA à choisir ses premiers partenaires.', '<span style="color:#6b6b6b;">Tes mois offerts démarrent à l’activation de ton compte KRISMA.</span>']
      cta = [en ? 'Go to my space' : 'Voir mon espace', `${site}/espace`]
    } else {
      head = [`+${n(row.payload.points ?? pts.signup)}`, 'points']
      subject = en ? `Welcome among the first 10,000 KRISMA members: +${n(row.payload.points ?? pts.signup)} points` : `Bienvenue parmi les 10 000 premiers membres KRISMA : +${n(row.payload.points ?? pts.signup)} points`
      title = en ? 'Welcome among the first 10,000!' : 'Bienvenue parmi les 10 000 premiers !'
      paragraphs = en
        ? [`Your sign-up is confirmed${num ? `: you are member no. ${num}, in the priority group` : ''}. Your first 3 months of subscription are free and your first ${n(row.payload.points ?? pts.signup)} points are credited. You are currently ${rank} on the leaderboard.`, `To win up to 24 extra months: refer your friends (+${pts.referral} points per confirmed referral), suggest the shops in your neighbourhood (+${pts.shop} points per approved shop) and vote for your favourites (+${pts.vote} points). You need at least 500 points and a place in the top 2,000 when the campaign closes.`, 'Not in the top 2,000? Every 3 confirmed referrals still give you 1 more month (up to 3).']
        : [`Ton inscription est validée${num ? ` : tu es le membre n° ${num}, dans le groupe prioritaire` : ''}. Tes 3 premiers mois d’abonnement sont offerts et tes ${n(row.payload.points ?? pts.signup)} premiers points sont crédités. Tu es actuellement ${rank} au classement.`, `Pour gagner jusqu’à 24 mois de plus : parraine tes proches (+${pts.referral} points par parrainage validé), propose les commerces de ton quartier (+${pts.shop} points par commerce validé) et vote pour tes favoris (+${pts.vote} points). Il faut au moins 500 points et une place dans le top 2 000 à la clôture.`, 'Pas dans le top 2 000 ? Chaque tranche de 3 parrainages validés te donne quand même 1 mois de plus (jusqu’à 3).']
      box = [en ? 'Your referral link' : 'Ton lien de parrainage', shortLink]
      cta = [en ? 'Go to my space' : 'Voir mon espace', `${site}/espace`]
    }
  } else if (row.template === 'month_unlocked') {
    // 3e, 6e ou 9e parrainage validé (groupe prioritaire).
    const months = Number(row.payload.months ?? 1)
    const refs = Number(row.payload.referrals ?? months * 3)
    head = [`+${months}`, en ? (months > 1 ? 'months' : 'month') : 'mois']
    const ordFr = ['', 'premier', 'deuxième', 'troisième'][months] ?? `${months}e`
    const ordEn = ['', 'first', 'second', 'third'][months] ?? `${months}th`
    subject = en ? `You unlocked your ${ordEn} referral month` : `Tu as débloqué ton ${ordFr} mois de parrainage`
    title = en ? `${refs} confirmed referrals: +${months} ${months > 1 ? 'months' : 'month'}` : `${refs} parrainages validés : +${months} mois`
    paragraphs = en
      ? [`Thanks to your link, ${refs} friends have confirmed their sign-up. You now earn ${months} referral ${months > 1 ? 'months' : 'month'} on top of your 3 free months.`, months < 3 ? 'Three more confirmed referrals unlock the next month (3 months maximum).' : 'That is the referral maximum. To go further, aim for the top 2,000 with at least 500 points: up to 24 extra months.', '<span style="color:#6b6b6b;">Ranking and referral rewards do not add up: only the better of the two is added to your 3 months. Rewards stay provisional until the campaign closes and results are checked.</span>']
      : [`Grâce à ton lien, ${refs} proches ont validé leur inscription. Tu gagnes ${months} mois de parrainage en plus de tes 3 mois offerts.`, months < 3 ? 'Encore 3 parrainages validés pour débloquer le mois suivant (3 mois au plus).' : 'C’est le maximum du parrainage. Pour aller plus loin, vise le top 2 000 avec au moins 500 points : jusqu’à 24 mois de plus.', '<span style="color:#6b6b6b;">Classement et parrainage ne se cumulent pas : seule la meilleure des deux récompenses s’ajoute à tes 3 mois. Récompense provisoire jusqu’à la clôture et la vérification des résultats.</span>']
    box = [en ? 'Your referral link' : 'Ton lien de parrainage', shortLink]
    cta = [en ? 'See my rewards' : 'Voir mes récompenses', `${site}/espace`]
  } else if (row.template === 'campaign_closed') {
    // Clôture de la campagne : récompense provisoire du membre.
    const total = Number(row.payload.total_months ?? 3)
    const rm = Number(row.payload.ranking_months ?? 0)
    const fm = Number(row.payload.referral_months ?? 0)
    const r = row.payload.rank ? `#${n(row.payload.rank)}` : null
    head = [n(total), en ? 'months free' : 'mois offerts']
    subject = en ? 'The KRISMA campaign is closed: here is your reward' : 'La campagne KRISMA est close : voici ta récompense'
    title = en ? 'The campaign is closed' : 'La campagne est close'
    const detail = en
      ? rm > 0 ? `3 free months + ${rm} months from the leaderboard${r ? `, rank ${r}` : ''}` : fm > 0 ? `3 free months + ${fm} referral ${fm > 1 ? 'months' : 'month'}` : '3 free months'
      : rm > 0 ? `3 mois offerts + ${rm} mois du classement${r ? `, rang ${r}` : ''}` : fm > 0 ? `3 mois offerts + ${fm} mois de parrainage` : '3 mois offerts'
    paragraphs = row.payload.group === 'standard'
      ? en
        ? ['Thank you! The KRISMA pre-registration campaign is over: sign-ups are now closed.', 'Your 3 free months of subscription are confirmed. They will start when your KRISMA account is activated.']
        : ['Merci ! La campagne de préinscription KRISMA est terminée : les inscriptions sont maintenant fermées.', 'Tes 3 mois d’abonnement offerts sont confirmés. Ils démarreront à l’activation de ton compte KRISMA.']
      : en
        ? ['Thank you! The KRISMA pre-registration campaign is over: sign-ups and points are now stopped.', `Your provisional reward: <strong>${n(total)} months of subscription free</strong> (${detail}).`, 'The team is now checking referrals and shops before publishing the final results in your space. Your free months will start when your KRISMA account is activated.']
        : ['Merci ! La campagne de préinscription KRISMA est terminée : les inscriptions et les gains de points sont arrêtés.', `Ta récompense provisoire : <strong>${n(total)} mois d’abonnement offerts</strong> (${detail}).`, 'L’équipe vérifie maintenant les parrainages et les commerces avant de publier les résultats définitifs dans ton espace. Tes mois offerts démarreront à l’activation de ton compte KRISMA.']
    cta = [en ? 'See my space' : 'Voir mon espace', `${site}/espace`]
  } else if (row.template === 'campaign_announce') {
    // Annonce des nouvelles récompenses aux membres déjà inscrits (une fois).
    const num = row.payload.signup_number ? n(row.payload.signup_number) : '—'
    const standard = row.payload.group === 'standard'
    head = [standard ? '3' : '27', en ? (standard ? 'months free' : 'months free, at most') : standard ? 'mois offerts' : 'mois offerts au plus']
    subject = en ? 'New KRISMA rewards: up to 27 months free' : 'Nouvelles récompenses KRISMA : jusqu’à 27 mois offerts'
    title = en ? 'The KRISMA rewards are changing' : 'Les récompenses KRISMA évoluent'
    const li = (t: string) => `• ${t}`
    paragraphs = standard
      ? en
        ? [`You are member no. ${num} of the waitlist, in the standard group.`, 'The list is now limited to 20,000 places. Whatever happens, your first 3 months of subscription are free.']
        : [`Tu es le membre n° ${num} de la liste d’attente, dans le groupe standard.`, 'La liste est désormais limitée à 20 000 places. Quoi qu’il arrive, tes 3 premiers mois d’abonnement sont offerts.']
      : en
        ? [`Good news: you are member no. ${num}, so you are among the first 10,000 members (priority group).`, [li('Your first 3 months of subscription are free, whatever happens.'), li('The leaderboard now rewards the top 2,000 (with at least 500 points): from 6 to 24 extra months depending on your rank.'), li('New: every 3 confirmed referrals give you 1 more month (up to 3), even outside the leaderboard. Ranking and referral rewards do not add up: the better one counts.')].join('<br>'), `Your points are kept: ${n(row.points)} points, rank ${rank}.`, 'The list is limited to 20,000 places: share your link while priority places remain.']
        : [`Bonne nouvelle : tu es le membre n° ${num}, tu fais donc partie des 10 000 premiers inscrits (groupe prioritaire).`, [li('Tes 3 premiers mois d’abonnement sont offerts, quoi qu’il arrive.'), li('Le classement récompense désormais le top 2 000 (avec au moins 500 points) : de 6 à 24 mois de plus selon ton rang.'), li('Nouveau : chaque tranche de 3 parrainages validés te donne 1 mois de plus (jusqu’à 3), même hors du classement. Classement et parrainage ne se cumulent pas : la meilleure des deux récompenses compte.')].join('<br>'), `Tes points sont conservés : ${n(row.points)} points, rang ${rank}.`, 'La liste est limitée à 20 000 places : partage ton lien tant qu’il reste des places prioritaires.']
    if (!standard) box = [en ? 'Your referral link' : 'Ton lien de parrainage', shortLink]
    cta = [en ? 'See my rewards' : 'Voir mes récompenses', `${site}/espace`]
  } else if (row.template === 'referral_awarded') {
    const points = Number(row.payload.points ?? pts.referral)
    head = [`+${points}`, 'points']
    const referee = esc(row.payload.referee || (en ? 'A friend' : 'Un proche'))
    subject = en ? `+${points} points: ${row.payload.referee ?? 'your referral'} just joined` : `+${points} points : ${row.payload.referee ?? 'ton filleul'} vient de valider son inscription`
    title = en ? `${referee} just confirmed their sign-up` : `${referee} vient de valider son inscription`
    paragraphs = en
      ? [`Thanks to your link, ${referee} joined the waitlist and verified their address. You earn ${points} points.`, `Total: ${n(row.points)} points · Rank ${rank}.`]
      : [`Grâce à ton lien, ${referee} a rejoint la liste d’attente et vérifié son adresse. Tu gagnes ${points} points.`, `Total : ${n(row.points)} points · Rang ${rank}.`]
    box = [en ? 'Your referral link' : 'Ton lien de parrainage', shortLink]
    cta = [en ? 'Share my link again' : 'Partager à nouveau mon lien', `${site}/espace`]
  } else {
    const points = Number(row.payload.points ?? pts.shop)
    head = [`+${points}`, 'points']
    const shop = esc(row.payload.shop)
    subject = en ? `Your suggestion is approved: +${points} points` : `Ta proposition est validée : +${points} points`
    title = en ? 'Your suggestion is approved' : 'Ta proposition est validée'
    paragraphs = en
      ? [`Good news: ${shop} is now approved on KRISMA Map. You earn ${points} points.`, 'The more votes it gets, the more KRISMA will prioritise this shop to join KRISMA Partners. Share it around you!']
      : [`Bonne nouvelle : ${shop} est désormais validé sur KRISMA Map. Tu gagnes ${points} points.`, 'Plus il y a de votes, plus KRISMA priorisera ce commerce pour rejoindre KRISMA Partners. Partage-le autour de toi !']
    cta = [en ? 'See it on KRISMA Map' : 'Voir sur KRISMA Map', `${site}/carte${row.payload.shop_id ? `?commerce=${row.payload.shop_id}` : ''}`]
  }

  const p = (t: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#111111;">${t}</p>`
  const html = `<!DOCTYPE html>
<html lang="${en ? 'en' : 'fr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>KRISMA</title></head>
<body style="margin:0;padding:0;background:#f5f5f5;">
<div style="display:none;max-height:0;overflow:hidden;">${chat ? esc(String(row.payload.reply ?? '').slice(0, 140)) : esc(paragraphs[0]).slice(0, 140)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f5f5;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:536px;background:#ffffff;border-radius:24px;overflow:hidden;">
<tr><td style="background:#111111 url('${site}/img/waitlist/email-header.jpg') left top / cover no-repeat;padding:28px 28px 26px;">
<img src="${site}/img/landing/k-white.png" width="17" height="21" alt="" style="display:inline-block;vertical-align:middle;border:0;">
<span style="font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:800;letter-spacing:1.5px;color:#ffffff;vertical-align:middle;padding-left:6px;">KRISMA</span>
<div style="height:34px;line-height:34px;">&nbsp;</div>
<span style="font-family:Arial,Helvetica,sans-serif;font-size:${chat ? 40 : 52}px;font-weight:800;letter-spacing:${chat ? '-1.5' : '-2'}px;color:#ffffff;">${esc(head[0])}</span>
${head[1] ? `<span style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#bdbdbd;padding-left:6px;">${esc(head[1])}</span>` : ''}
</td></tr>
<tr><td style="padding:32px 32px 8px;font-family:Arial,Helvetica,sans-serif;">
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;letter-spacing:-0.6px;color:#111111;font-weight:700;">${title}</h1>
${paragraphs.map(p).join('\n')}
${box ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px;"><tr><td style="background:#f4f4f4;border-radius:16px;padding:14px 18px;font-family:Arial,Helvetica,sans-serif;"><span style="display:block;font-size:12px;color:#6b6b6b;">${box[0]}</span><a href="${link}" style="display:block;margin-top:4px;font-size:15px;font-weight:700;color:#111111;text-decoration:none;">${esc(box[1])}</a></td></tr></table>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:#fd8030;border-radius:999px;">
<a href="${cta[1]}" style="display:block;padding:16px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">${cta[0]}</a></td></tr></table>
<p style="margin:24px 0 28px;font-size:15px;font-weight:700;color:#111111;">${en ? 'The KRISMA team' : 'L’équipe KRISMA'}</p>
</td></tr></table>
<p style="margin:20px 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#6b6b6b;">${chat ? (en ? 'You’re receiving this email because you asked the KRISMA team a question on krisma.io.' : 'Tu reçois cet e-mail car tu as posé une question à l’équipe KRISMA sur krisma.io.') : en ? "You're receiving this email because you joined the KRISMA waitlist." : 'Tu reçois cet e-mail car tu t’es inscrit·e à la liste d’attente KRISMA.'}</p>
<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#6b6b6b;"><a href="${site}/reglement" style="color:#6b6b6b;">${en ? 'Campaign rules' : 'Règles de la campagne'}</a> · <a href="${site}/confidentialite" style="color:#6b6b6b;">${en ? 'Privacy' : 'Confidentialité'}</a> · <a href="${site}/espace/profil" style="color:#6b6b6b;">${en ? 'Manage my preferences' : 'Gérer mes préférences'}</a></p>
</td></tr></table>
</body></html>`

  if (chat) {
    const text = [title, '', row.payload.question ? `${en ? 'Your question' : 'Ta question'} : « ${row.payload.question} »` : '', '', String(row.payload.reply ?? ''), '', `${cta[0]} : ${cta[1]}`].join('\n')
    return { subject, html, text }
  }
  const text = [title, '', ...paragraphs.map((x) => x.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '')), '', box ? `${box[0]} : ${link}` : '', `${cta[0]} : ${cta[1]}`].filter(Boolean).join('\n')
  return { subject, html, text }
}
