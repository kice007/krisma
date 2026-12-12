// Fonction Edge « send-emails » : vide la file email_outbox via Resend.
// À planifier chaque minute (Supabase → Integrations → Cron → Edge Function).
// Secrets : RESEND_API_KEY (obligatoire), CRON_SECRET (recommandé), EMAIL_FROM et SITE_URL (facultatifs).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { DEFAULT_POINTS, render, type Points, type Row } from './templates.ts'

const SITE = Deno.env.get('SITE_URL') ?? 'https://www.krisma.io'
const FROM = Deno.env.get('EMAIL_FROM') ?? 'KRISMA <waitlist@krisma.io>'
const RESEND = Deno.env.get('RESEND_API_KEY')
// Secret partagé avec le cron (en-tête x-cron-secret) : sans lui, la fonction refuse l'appel.
const CRON_SECRET = Deno.env.get('CRON_SECRET')

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

const finish = (id: number, status: 'sent' | 'skipped' | 'failed', error: string | null = null) =>
  db.rpc('finish_email', { p_id: id, p_status: status, p_error: error })

Deno.serve(async (req) => {
  if (CRON_SECRET && req.headers.get('x-cron-secret') !== CRON_SECRET) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }
  if (!RESEND) return Response.json({ error: 'RESEND_API_KEY manquante' }, { status: 500 })

  const { data, error } = await db.rpc('claim_email_batch', { p_limit: 100 })
  if (error) return Response.json({ error: error.message }, { status: 500 })
  const rows = (data ?? []) as Row[]

  // Barème courant (points_config) pour les textes ; valeurs par défaut si la lecture échoue.
  const pts: Points = { ...DEFAULT_POINTS }
  if (rows.length) {
    const { data: cfg } = await db.from('points_config').select('kind, points')
    for (const c of cfg ?? []) if (c.kind in pts) pts[c.kind as keyof Points] = c.points
  }

  // Les e-mails de suivi respectent la préférence « Points et parrainages ».
  // Toujours envoyés : bienvenue, réponse du chat, clôture et annonce de la campagne.
  const ALWAYS = new Set(['welcome', 'chat_reply', 'campaign_closed', 'campaign_announce'])
  const toSend: Row[] = []
  let skipped = 0
  for (const r of rows) {
    // La réponse du chat est toujours envoyée : c'est la personne qui l'a demandée.
    if (!ALWAYS.has(r.template) && r.notify_points === false) {
      await finish(r.id, 'skipped', 'notify_points désactivé')
      skipped++
    } else toSend.push(r)
  }

  // Envoi groupé (jusqu'à 100 e-mails par appel Resend), clé d'idempotence par lot.
  let sent = 0
  let failed = 0
  if (toSend.length) {
    const emails = toSend.map((r) => {
      const m = render(r, SITE, pts)
      return { from: FROM, to: [r.email], subject: m.subject, html: m.html, text: m.text, tags: [{ name: 'template', value: r.template }] }
    })
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json', 'Idempotency-Key': `outbox-${toSend.map((r) => r.id).join('-')}`.slice(0, 256) },
      body: JSON.stringify(emails),
    })
    const body = await res.text()
    for (const r of toSend) {
      if (res.ok) {
        await finish(r.id, 'sent')
        sent++
      } else {
        await finish(r.id, 'failed', `${res.status} ${body}`.slice(0, 500))
        failed++
      }
    }
  }

  return Response.json({ claimed: rows.length, sent, skipped, failed })
})
