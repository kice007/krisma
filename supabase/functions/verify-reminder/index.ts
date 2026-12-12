// Fonction Edge « verify-reminder » (11/12/2026) : rappel UNIQUE aux inscrits de
// l'ancien parcours qui ont fini le questionnaire sans jamais confirmer leur adresse.
//
// Pour chacun : l'adresse saisie (en attente de confirmation) devient l'adresse du
// compte, NON confirmée ; Supabase Auth génère un lien personnel (magic link :
// une seule utilisation, durée = « Email OTP Expiration » du projet) ; Resend
// l'envoie. Au clic, l'adresse est confirmée, le déclencheur SQL valide
// l'inscription (+170, +50 au parrain), et la personne arrive sur
// /waitlist/bienvenue, qui l'envoie choisir son mot de passe.
//
// Appel avec l'en-tête x-reminder-secret = secret REMINDER_SECRET (propre à cette fonction,
// créé dans Supabase > Edge Functions > Secrets) :
//   POST /functions/v1/verify-reminder            → liste, sans rien envoyer
//   POST /functions/v1/verify-reminder?send=1     → envoie
// Un e-mail par personne au plus : profiles.verify_reminder_sent_at.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { render, type Row } from '../send-emails/templates.ts'

const SITE = Deno.env.get('SITE_URL') ?? 'https://www.krisma.io'
const FROM = Deno.env.get('EMAIL_FROM') ?? 'KRISMA <waitlist@krisma.io>'
const RESEND = Deno.env.get('RESEND_API_KEY')
const SECRET = Deno.env.get('REMINDER_SECRET')

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const mask = (e: string) => e.replace(/^(.{2}).*(@.*)$/, '$1•••$2')

Deno.serve(async (req) => {
  // Sans secret configuré, la fonction refuse tout : elle génère des liens de connexion.
  if (!SECRET || req.headers.get('x-reminder-secret') !== SECRET) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }
  const send = new URL(req.url).searchParams.get('send') === '1'
  if (send && !RESEND) return Response.json({ error: 'RESEND_API_KEY manquante' }, { status: 500 })

  const { data: profiles, error } = await db
    .from('profiles')
    .select('id, pseudo, locale')
    .eq('status', 'questionnaire_done')
    .is('verify_reminder_sent_at', null)
  if (error) return Response.json({ error: error.message }, { status: 500 })

  const report: Record<string, unknown>[] = []
  for (const p of profiles ?? []) {
    const { data: u, error: uerr } = await db.auth.admin.getUserById(p.id)
    if (uerr || !u?.user) {
      report.push({ pseudo: p.pseudo, result: 'user_not_found' })
      continue
    }
    const user = u.user
    if (user.email_confirmed_at) {
      report.push({ pseudo: p.pseudo, result: 'already_confirmed' })
      continue
    }
    const email = (user.new_email || user.email || '').toLowerCase()
    if (!email) {
      report.push({ pseudo: p.pseudo, result: 'no_email' })
      continue
    }
    if (!send) {
      report.push({ pseudo: p.pseudo, email: mask(email), locale: p.locale, result: 'would_send' })
      continue
    }

    // 1. L'adresse en attente devient celle du compte, toujours non confirmée.
    if (user.email !== email) {
      const { error: e1 } = await db.auth.admin.updateUserById(user.id, { email, email_confirm: false })
      if (e1) {
        report.push({ pseudo: p.pseudo, email: mask(email), result: 'update_failed', error: e1.message })
        continue
      }
    }
    // 2. Lien personnel, à usage unique, qui confirme l'adresse au clic.
    const { data: link, error: e2 } = await db.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { redirectTo: `${SITE}/waitlist/bienvenue` },
    })
    if (e2 || !link?.properties?.action_link) {
      report.push({ pseudo: p.pseudo, email: mask(email), result: 'link_failed', error: e2?.message })
      continue
    }
    // 3. Envoi.
    const row = {
      id: 0, template: 'verify_reminder', payload: { link: link.properties.action_link }, email,
      locale: p.locale ?? 'fr', pseudo: p.pseudo ?? '', notify_points: true, referral_code: '', points: 0, rank: null, members: 0,
    } as Row
    const m = render(row, SITE)
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json', 'Idempotency-Key': `verify-reminder-${user.id}` },
      body: JSON.stringify({ from: FROM, to: [email], subject: m.subject, html: m.html, text: m.text, tags: [{ name: 'template', value: 'verify_reminder' }] }),
    })
    if (!res.ok) {
      report.push({ pseudo: p.pseudo, email: mask(email), result: 'send_failed', error: `${res.status} ${(await res.text()).slice(0, 200)}` })
      continue
    }
    // 4. Un seul rappel par personne.
    await db.from('profiles').update({ verify_reminder_sent_at: new Date().toISOString() }).eq('id', p.id)
    report.push({ pseudo: p.pseudo, email: mask(email), result: 'sent' })
  }

  return Response.json({ mode: send ? 'send' : 'dry_run', count: report.length, report })
})
