import { useCallback, useEffect, useState } from 'react'
import { Download, Lock, Megaphone, RotateCw, ShieldCheck } from '../components/icons'
import { arpc as rpc } from './api'
import { useAdmin } from './Shell'
import { exportCampaignCsv } from './exports'
import { isPreview } from '../waitlist/flow'
import { POINT_KIND, Badge, Button, Card, Confirm, PageHead, Spinner, date, errText, fmt } from './ui'

const STATUS = {
  open: ['Ouverte', 'ok', 'Inscriptions et points ouverts.'],
  closed: ['Close', 'wait', 'Plus d’inscription ni de point. Vérifie les actions suspectes, puis fige les récompenses.'],
  final: ['Récompenses figées', 'dark', 'Les récompenses définitives sont enregistrées et visibles dans l’espace des membres.'],
}
const EMAILS = [
  ['welcome', 'Bienvenue'],
  ['month_unlocked', 'Mois de parrainage débloqué'],
  ['campaign_announce', 'Annonce des règles V3'],
  ['campaign_closed', 'Clôture de la campagne'],
]
const KINDS = ['signup', 'referral', 'shop', 'vote']

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-2xl bg-clair p-4">
      <p className="font-display text-[26px] font-bold leading-none tracking-[-0.8px] tabular-nums">{value}</p>
      <p className="mt-2 font-body text-[13px] text-gris">{label}</p>
      {sub && <p className="mt-0.5 font-body text-[12px] text-gris">{sub}</p>}
    </div>
  )
}

function PointsRow({ row, canEdit, onSaved }) {
  const [value, setValue] = useState(String(row.points))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const changed = Number(value) !== row.points
  const save = async () => {
    const v = Number(value)
    if (!Number.isInteger(v) || v < 0 || v > 1000) return setError('Entre 0 et 1 000.')
    setBusy(true)
    setError(null)
    try {
      await rpc('admin_set_points', { p_kind: row.kind, p_points: v })
      await onSaved()
    } catch (e) {
      setError(errText(e))
    }
    setBusy(false)
  }
  return (
    <li className="flex flex-col gap-2 border-b border-ligne py-3 last:border-0 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="font-body text-[14px] font-semibold">{POINT_KIND[row.kind]}</p>
        <p className="font-body text-[12px] text-gris">{row.updated_by ? `Modifié par ${row.updated_by}, le ${date(row.updated_at, true)}` : 'Valeur d’origine'}</p>
      </div>
      <div className="flex items-center gap-2">
        <label className="flex h-11 items-center rounded-full border border-ligne bg-white pl-4 pr-3 focus-within:border-noir">
          <input
            type="number"
            min={0}
            max={1000}
            inputMode="numeric"
            disabled={!canEdit}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={`Points : ${POINT_KIND[row.kind]}`}
            className="w-16 bg-transparent font-body text-[15px] font-semibold tabular-nums outline-none disabled:text-gris"
          />
          <span className="font-body text-[13px] text-gris">pts</span>
        </label>
        {canEdit && (
          <Button tone="dark" busy={busy} disabled={!changed} onClick={save}>
            Enregistrer
          </Button>
        )}
      </div>
      {error && <p className="font-body text-[13px] text-[#b91c1c] sm:basis-full">{error}</p>}
    </li>
  )
}

// Campagne V3 : statut, barème, récompenses (Top 2 000 / Top 10 000), e-mails et exports.
export default function Campaign() {
  const { canSuper } = useAdmin()
  const [c, setC] = useState(null)
  const [error, setError] = useState(null)
  const [ask, setAsk] = useState(null)
  const [exporting, setExporting] = useState(null)
  const [notice, setNotice] = useState(null)

  const load = useCallback(() => rpc('admin_get_campaign').then(setC, (e) => setError(errText(e))), [])
  useEffect(() => {
    load()
  }, [load])

  const doExport = async (kind) => {
    setExporting(kind)
    try {
      await exportCampaignCsv(kind, isPreview() ? rpc : null)
    } catch (e) {
      setNotice(errText(e))
    }
    setExporting(null)
  }

  if (error) return <p className="font-body text-[14px] text-[#b91c1c]">{error}</p>
  if (!c) return <Spinner />

  const [label, tone, help] = STATUS[c.status]
  const final = c.status === 'final'
  const takenPct = Math.min(100, (c.places_taken / c.capacity) * 100)
  const r = c.rewards || {}

  const actions = {
    close: {
      title: 'Clôturer la campagne ?',
      text: `Plus aucune inscription ni aucun point ne sera accepté. Chacun des ${fmt(c.members)} membres reçoit l’e-mail de clôture avec sa récompense provisoire. Tu pourras rouvrir tant que la liste n’est pas pleine, mais l’e-mail ne repart pas.`,
      confirm: 'Clôturer',
      tone: 'danger',
      run: () => rpc('admin_close_campaign'),
    },
    reopen: {
      title: 'Rouvrir la campagne ?',
      text: 'Les inscriptions et les gains de points reprennent.',
      confirm: 'Rouvrir',
      run: () => rpc('admin_reopen_campaign'),
    },
    finalize: {
      title: 'Figer les récompenses ?',
      text: 'Les récompenses actuelles deviennent définitives et s’affichent comme telles dans l’espace des membres. Vérifie d’abord les points suspendus. Cette action est définitive.',
      confirm: 'Figer les récompenses',
      run: () => rpc('admin_finalize_campaign'),
    },
    announce: {
      title: 'Envoyer l’annonce ?',
      text: `Les ${fmt(c.members)} membres inscrits reçoivent l’e-mail « Récompenses KRISMA : ton engagement compte, pas ta date d’inscription » : les 3 mois garantis, les paliers du Top 2 000 (500 pts au moins), le mois par tranche de 3 parrainages dans le Top 10 000, le classement qui bouge jusqu’à la clôture, leurs points et leur rang. Elle ne part qu’une seule fois.`,
      confirm: 'Envoyer à tous',
      tone: 'orange',
      run: () => rpc('admin_send_campaign_announce'),
    },
  }
  const a = ask && actions[ask]

  return (
    <div>
      <PageHead title="Campagne" sub={`${fmt(c.capacity)} places · bonus pour le Top ${fmt(c.bonus_size)} au rang final · récompenses ${final ? 'définitives' : 'provisoires'}`}>
        {[
          ['rewards', 'Récompenses'],
          ['ranking', 'Classement'],
          ['members', 'Membres'],
        ].map(([k, l]) => (
          <Button key={k} icon={Download} busy={exporting === k} onClick={() => doExport(k)}>
            {l} (CSV)
          </Button>
        ))}
      </PageHead>
      {notice && <p className="mb-4 font-body text-[13px] text-[#b91c1c]">{notice}</p>}

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-body text-[15px] font-semibold">Statut</h2>
            <Badge tone={tone}>{label}</Badge>
          </div>
          <p className="mt-2 font-body text-[14px] text-gris">{help}</p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="places prises" value={fmt(c.places_taken)} sub={`sur ${fmt(c.capacity)}`} />
            <Stat label="places restantes" value={fmt(Math.max(0, c.capacity - c.places_taken))} />
            <Stat label="remplissage" value={`${fmt(Math.floor(takenPct))} %`} />
          </div>
          <div className="mt-5 h-2 rounded-full bg-clair">
            <div className="h-full rounded-full bg-marque" style={{ width: `${Math.max(takenPct, 0.6)}%` }} />
          </div>
          <p className="mt-2 font-body text-[12px] text-gris">Aucune règle ne change à la 10 000e inscription : le Top 10 000 se calcule sur le rang final.</p>
          {(c.closed_at || c.finalized_at) && (
            <p className="mt-4 font-body text-[13px] text-gris">
              {c.closed_at && `Close le ${date(c.closed_at, true)}${c.closed_by ? ` par ${c.closed_by}` : ' (liste pleine)'}`}
              {c.finalized_at && ` · récompenses figées le ${date(c.finalized_at, true)}`}
            </p>
          )}
        </Card>

        <Card>
          <h2 className="font-body text-[15px] font-semibold">Actions</h2>
          {canSuper ? (
            <div className="mt-4 flex flex-col gap-3">
              {c.status === 'open' && (
                <Button tone="danger" icon={Lock} onClick={() => setAsk('close')}>
                  Clôturer la campagne
                </Button>
              )}
              {c.status === 'closed' && (
                <>
                  <Button tone="dark" icon={ShieldCheck} onClick={() => setAsk('finalize')}>
                    Figer les récompenses
                  </Button>
                  {c.places_taken < c.capacity && (
                    <Button icon={RotateCw} onClick={() => setAsk('reopen')}>
                      Rouvrir la campagne
                    </Button>
                  )}
                </>
              )}
              {final && <p className="font-body text-[14px] text-gris">La campagne est terminée. Les exports donnent les récompenses définitives.</p>}
              <p className="font-body text-[12px] leading-[1.5] text-gris">La campagne se ferme aussi toute seule à la {fmt(c.capacity)}e inscription validée.</p>
            </div>
          ) : (
            <p className="mt-3 font-body text-[14px] text-gris">Seul un super-admin peut clôturer la campagne, figer les récompenses ou modifier le barème.</p>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-body text-[15px] font-semibold">Récompenses</h2>
          <Badge tone={final ? 'dark' : 'neutral'}>{final ? 'Définitives' : 'Provisoires'}</Badge>
        </div>
        <p className="mt-1 font-body text-[13px] text-gris">3 mois pour chacun. Bonus de classement : Top {fmt(c.top_size)} avec {fmt(c.min_points)} pts au moins. Sinon, dans le Top {fmt(c.bonus_size)} : 1 mois par tranche de 3 parrainages (3 au plus). Pas de cumul. Les rangs bougent jusqu’à la clôture.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={`membres dans le Top ${fmt(c.top_size)}`} value={fmt(r.in_top2000)} sub={r.top2000_under_min ? `dont ${fmt(r.top2000_under_min)} sous ${fmt(c.min_points)} pts` : null} />
          <Stat label={`membres dans le Top ${fmt(c.bonus_size)}`} value={fmt(r.in_top10000)} />
          <Stat label="gagnants du classement" value={fmt(r.ranking_winners)} />
          <Stat label="gagnants du parrainage" value={fmt(r.referral_winners)} sub="Top 10 000, sans bonus de classement" />
          <Stat label="membres avec un bonus" value={fmt(r.bonus_winners)} />
          <Stat label="mois offerts au total" value={fmt(r.total_months)} />
          <Stat label="mois en plus des 3 offerts" value={fmt(r.extra_months)} />
        </div>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <h2 className="font-body text-[15px] font-semibold">Barème des points</h2>
          <p className="mt-1 font-body text-[13px] text-gris">S’applique aux prochains gains. Les points déjà gagnés gardent leur valeur. Tous les membres validés gagnent des points.</p>
          <ul className="mt-2">
            {KINDS.map((k) => {
              const row = (c.points || []).find((p) => p.kind === k)
              return row ? <PointsRow key={`${k}-${row.points}`} row={row} canEdit={canSuper && c.status === 'open'} onSaved={load} /> : null
            })}
          </ul>
        </Card>

        <Card>
          <h2 className="font-body text-[15px] font-semibold">E-mails de la campagne</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-left font-body text-[13px]">
              <thead className="text-[12px] text-gris">
                <tr className="border-b border-ligne">
                  {['E-mail', 'En attente', 'Envoyés', 'Ignorés', 'Échecs'].map((h, i) => (
                    <th key={h} className={`py-2.5 font-medium ${i ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {EMAILS.map(([k, l]) => {
                  const e = c.emails?.[k] || {}
                  return (
                    <tr key={k} className="border-b border-ligne last:border-0">
                      <td className="py-2.5 pr-3">{l}</td>
                      {['queued', 'sent', 'skipped', 'failed'].map((s) => (
                        <td key={s} className={`py-2.5 text-right tabular-nums ${s === 'failed' && e[s] ? 'font-semibold text-[#b91c1c]' : ''}`}>
                          {fmt(e[s] || 0)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 font-body text-[12px] text-gris">« Ignorés » : membres qui ont coupé les e-mails de points et parrainages (le mois débloqué en fait partie).</p>
          <div className="mt-4 rounded-2xl bg-clair p-4">
            <p className="font-body text-[14px] font-semibold">Annonce aux membres déjà inscrits</p>
            {c.announce_sent_at ? (
              <p className="mt-1 font-body text-[13px] text-gris">
                Envoyée le {date(c.announce_sent_at, true)}
                {c.announce_sent_by ? ` par ${c.announce_sent_by}` : ''}.
              </p>
            ) : (
              <>
                <p className="mt-1 font-body text-[13px] leading-[1.5] text-gris">Présente les règles V3 (3 mois garantis, Top 2 000 et Top 10 000 au rang final) aux {fmt(c.members)} membres actuels. Une seule fois.</p>
                {canSuper && c.status === 'open' && (
                  <Button tone="orange" icon={Megaphone} className="mt-3" onClick={() => setAsk('announce')}>
                    Envoyer l’annonce
                  </Button>
                )}
              </>
            )}
          </div>
        </Card>
      </div>

      {a && (
        <Confirm
          title={a.title}
          text={a.text}
          confirm={a.confirm}
          tone={a.tone}
          onCancel={() => setAsk(null)}
          onConfirm={async () => {
            await a.run()
            setAsk(null)
            await load()
          }}
        />
      )}
    </div>
  )
}
