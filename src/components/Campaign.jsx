import { Link } from 'react-router-dom'
import { CircleCheck, UserPlus } from './icons'
import Reveal from './Reveal'
import { CAMPAIGN_TEXT } from '../data/campaignText'
import { CAMPAIGN, TIERS } from '../lib/campaign'
import { fmtNumber } from '../lib/publicStats'

// Campagne V3 : compteur réel (get_public_stats), tableau des récompenses par
// zones, bonus de parrainage. Aucun compteur artificiel : tant que les chiffres
// ne sont pas chargés, on affiche un tiret. Aucun compteur de places récompensées.

const CTA = 'inline-flex h-[52px] items-center justify-center rounded-full px-7 font-body text-[15px] font-semibold lg:h-14'
const MAX_MONTHS = TIERS[0].months

/** Trois compteurs et la barre de progression vers 20 000. `dark` : sur fond noir. */
export function CampaignStats({ s, lang, dark = false }) {
  const c = CAMPAIGN_TEXT[lang]
  const cap = s.capacity || CAMPAIGN.capacity
  const taken = s.taken ?? s.members
  const num = (n) => (n == null ? '—' : fmtNumber(n, lang))
  const pct = taken == null ? null : Math.min(100, (taken / cap) * 100)
  const pctLabel = pct == null ? '—' : `${new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: pct < 10 ? 1 : 0 }).format(pct)} %`
  const items = [
    [num(taken), c.stats.members(taken ?? 0)],
    [num(s.placesLeft), c.stats.placesLeft],
    [pctLabel, c.stats.percent],
  ]
  const muted = dark ? 'text-white/65' : 'text-gris'
  return (
    <div className="w-full">
      <dl className="grid grid-cols-3 gap-2.5 lg:gap-4">
        {items.map(([v, label]) => (
          <div key={label} className={`rounded-[20px] p-4 lg:p-5 ${dark ? 'bg-white/8' : 'bg-white'}`}>
            <dt className="sr-only">{label}</dt>
            <dd className="font-display text-[20px] font-bold leading-none tracking-[-0.6px] tabular-nums sm:text-[24px] lg:text-[36px] lg:tracking-[-1.2px]">{v}</dd>
            <dd className={`mt-2 font-body text-[12px] leading-[1.35] lg:text-[14px] ${muted}`}>{label}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5">
        <div className={`relative h-2.5 overflow-hidden rounded-full ${dark ? 'bg-white/15' : 'bg-white'}`} role="progressbar" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={taken ?? 0} aria-label={c.bar(num(taken), fmtNumber(cap, lang))}>
          <span className="absolute inset-y-0 left-0 rounded-full bg-marque" style={{ width: `${Math.max(pct ?? 0, taken ? 0.8 : 0)}%` }} />
        </div>
        <div className={`mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 font-body text-[12px] lg:text-[13px] ${muted}`}>
          <span className={`font-semibold ${dark ? 'text-white' : 'text-noir'}`}>{c.bar(num(taken), fmtNumber(cap, lang))}</span>
          <span>{c.left(num(s.placesLeft))}</span>
        </div>
      </div>
    </div>
  )
}

/** Compteur de la page waitlist (V2 §4, §14) : ouvert ou clôturé. */
export function CampaignSection({ s, lang, signupHref }) {
  const c = CAMPAIGN_TEXT[lang]
  const closed = s.state === 3
  const st = c.state[closed ? 3 : 1]
  return (
    <section id="campagne" className="scroll-mt-24 bg-[#f7f7f7] px-5 py-16 lg:px-10 lg:py-24 xl:px-[120px]">
      <div className="mx-auto grid max-w-[1200px] gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-center lg:gap-16">
        <Reveal className="flex flex-col items-start gap-5">
          <h2 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-1.2px] lg:text-[52px] lg:tracking-[-1.8px]">{c.title}</h2>
          {c.text.map((x) => (
            <p key={x} className="font-body text-[16px] leading-[1.6] text-gris lg:text-[17px]">
              {x}
            </p>
          ))}
          <ul className="grid w-full gap-2.5 sm:grid-cols-2">
            {c.highlights.map((x) => (
              <li key={x} className="flex items-center gap-2.5 font-body text-[15px] font-medium">
                <CircleCheck size={22} variant="Bold" className="shrink-0 text-marque" />
                {x}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-3">
            {!closed ? (
              <Link to={signupHref} className={`${CTA} bg-marque text-white hover:bg-[#f06e1b]`}>
                {c.cta}
              </Link>
            ) : (
              <Link to="/connexion" className={`${CTA} bg-noir text-white`}>
                {c.closedCta}
              </Link>
            )}
            <a href="#recompenses" className={`${CTA} border border-ligne bg-white text-noir hover:border-noir`}>
              {c.secondary}
            </a>
          </div>
        </Reveal>
        <Reveal delay={0.08} className="flex flex-col gap-5 rounded-[28px] bg-clair p-5 lg:p-7">
          <div className={`rounded-[20px] p-5 ${closed ? 'bg-[#fff1e7] text-noir' : 'bg-noir text-white'}`}>
            <p className="font-display text-[19px] font-bold leading-[1.25] tracking-[-0.4px] lg:text-[22px]">{st.title}</p>
            <p className={`mt-1.5 font-body text-[14px] leading-[1.5] ${closed ? 'text-gris' : 'text-white/70'}`}>{st.text}</p>
          </div>
          <CampaignStats s={s} lang={lang} />
        </Reveal>
      </div>
    </section>
  )
}

// --- Tableau des récompenses par zones ----------------------------------------
// Chaque zone est un bloc séparé, avec son bandeau (rang + condition). Dans le
// Top 2 000, une barre proportionnelle aux mois dessine l'escalier des paliers.

function ZoneHead({ z, n }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b-2 border-noir px-5 pb-3 pt-5 lg:px-7">
      <div className="flex items-baseline gap-3">
        <span className="font-display text-[13px] font-bold tabular-nums text-gris">0{n}</span>
        <div>
          <p className="font-body text-[12px] font-semibold uppercase tracking-[1.2px] text-gris">{z.label}</p>
          <p className="font-display text-[20px] font-bold leading-tight tracking-[-0.5px] lg:text-[22px]">{z.title}</p>
        </div>
      </div>
      <p className="font-body text-[13px] font-medium text-gris lg:text-[14px]">{z.cond}</p>
    </div>
  )
}

/** Une ligne : rang, barre, bonus, total. `share` = part de la barre (0 à 1). */
function Row({ rank, share, faint, bonus, total, big, tag, last }) {
  return (
    <li className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-5 lg:grid-cols-[150px_minmax(0,1fr)_120px_120px] lg:gap-x-6 lg:px-7 ${big ? 'py-5 lg:py-6' : 'py-3.5 lg:py-4'} ${last ? '' : 'border-b border-ligne'}`}>
      <span className={`flex items-center gap-2 whitespace-nowrap font-display font-bold tabular-nums tracking-[-0.3px] ${big ? 'text-[20px] lg:text-[24px]' : 'text-[16px] lg:text-[17px]'}`}>
        {rank}
        {tag && <span className="hidden rounded-full bg-noir px-2 py-0.5 font-body text-[11px] font-semibold tracking-normal text-white sm:inline">{tag}</span>}
      </span>
      <span className="order-last col-span-2 h-2 overflow-hidden rounded-full bg-clair lg:order-none lg:col-span-1 lg:h-2.5" aria-hidden="true">
        {share > 0 && <span className={`block h-full rounded-full ${faint ? 'bg-marque/35' : 'bg-marque'}`} style={{ width: `${share * 100}%` }} />}
      </span>
      <span className={`text-right font-body font-semibold tabular-nums lg:text-right ${big ? 'text-[16px] lg:text-[18px]' : 'text-[14px] lg:text-[15px]'}`}>
        {bonus}
        <span className="ml-2 font-normal text-gris lg:hidden">· {total}</span>
      </span>
      <span className={`hidden text-right font-display font-bold tabular-nums text-marque lg:block ${big ? 'text-[22px]' : 'text-[17px]'}`}>{total}</span>
    </li>
  )
}

/** Section « Ton engagement fait la différence » (V3 §2 et §3). */
export function RewardsGrid({ lang, signupHref, start, closed }) {
  const r = CAMPAIGN_TEXT[lang].rewards
  const z = r.zones
  const n = (x) => fmtNumber(x, lang)
  const base = CAMPAIGN.initialMonths
  return (
    <section id="recompenses" className="scroll-mt-24 px-5 py-16 lg:px-10 lg:py-24 xl:px-[120px]">
      <div className="relative mx-auto max-w-[1200px] overflow-hidden rounded-[28px] bg-noir px-4 py-12 text-white sm:px-5 lg:px-14 lg:py-20">
        <img src="/img/landing/rayons-liste.webp" alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70" />
        <Reveal className="relative mx-auto flex max-w-[760px] flex-col items-center gap-4 text-center">
          <h2 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-1.2px] lg:text-[52px] lg:tracking-[-1.8px]">{r.title}</h2>
          <p className="font-body text-[16px] leading-[1.6] text-[#d4d4d4] lg:text-[17px]">{r.sub}</p>
        </Reveal>

        <div className="relative mx-auto mt-10 flex max-w-[980px] flex-col gap-4 lg:gap-5">
          <div className="hidden grid-cols-[150px_minmax(0,1fr)_120px_120px] gap-x-6 px-7 font-body text-[13px] font-medium text-white/60 lg:grid">
            <span>{r.head[0]}</span>
            <span />
            <span className="text-right">{r.head[1]}</span>
            <span className="text-right">{r.head[2]}</span>
          </div>

          <Reveal className="overflow-hidden rounded-[24px] bg-white text-noir">
            <ZoneHead z={z.top2000} n={1} />
            <ul>
              {TIERS.map((x, i) => (
                <Row
                  key={x.from}
                  rank={r.rank(n(x.from), n(x.to))}
                  share={x.months / MAX_MONTHS}
                  bonus={r.plus(x.months)}
                  total={r.months(x.months + base)}
                  big={i === 0}
                  tag={i === 0 ? r.summit : null}
                  last={i === TIERS.length - 1}
                />
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.05} className="overflow-hidden rounded-[24px] bg-white text-noir">
            <ZoneHead z={z.top10000} n={2} />
            <ul>
              <Row
                rank={r.rank(n(CAMPAIGN.topSize + 1), n(CAMPAIGN.bonusSize))}
                share={CAMPAIGN.referralCap / MAX_MONTHS}
                faint
                bonus={r.upTo(0, CAMPAIGN.referralCap)}
                total={r.totalRange(base, base + CAMPAIGN.referralCap)}
                last
              />
            </ul>
          </Reveal>

          <Reveal delay={0.1} className="overflow-hidden rounded-[24px] bg-white/90 text-noir">
            <ZoneHead z={z.rest} n={3} />
            <ul>
              <Row rank={r.rank(n(CAMPAIGN.bonusSize + 1), n(CAMPAIGN.capacity))} share={0} bonus={r.none} total={r.months(base)} last />
            </ul>
          </Reveal>

          <Reveal delay={0.12} className="flex flex-col gap-3 rounded-[24px] bg-white/8 p-5 font-body text-[14px] leading-[1.55] text-white/80 lg:p-6">
            <p className="font-semibold text-white">{r.minNote}</p>
            <p>{r.activation}</p>
            <p className="text-white/60">{r.provisional}</p>
          </Reveal>
        </div>

        <div className="relative mt-10 flex flex-wrap justify-center gap-3">
          {!closed && (
            <Link to={signupHref} className={`${CTA} bg-marque text-white hover:bg-[#f06e1b]`}>
              {start}
            </Link>
          )}
          <Link to="/reglement" className={`${CTA} bg-white text-noir`}>
            {r.rules}
          </Link>
        </div>
      </div>
    </section>
  )
}

/** Section « Invite tes proches. Prolonge ta gratuité. » (V3 §3, V2 §13). */
export function ReferralRewards({ lang }) {
  const f = CAMPAIGN_TEXT[lang].referral
  const base = CAMPAIGN.initialMonths
  return (
    <section id="parrainage" className="scroll-mt-24 px-5 pb-16 lg:px-10 lg:pb-24 xl:px-[120px]">
      <div className="mx-auto max-w-[1200px]">
        <Reveal className="mx-auto flex max-w-[720px] flex-col items-center gap-4 text-center">
          <h2 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-1.2px] lg:text-[48px] lg:tracking-[-1.6px]">{f.title}</h2>
          <p className="font-body text-[16px] leading-[1.6] text-gris lg:text-[17px]">{f.sub}</p>
        </Reveal>
        <ul className="mt-10 grid gap-3 sm:grid-cols-3 lg:gap-5">
          {f.cards.map((k, i) => {
            const m = k / CAMPAIGN.referralStep
            return (
              <Reveal as="li" key={k} delay={i * 0.06} className="flex flex-col gap-5 rounded-[24px] bg-[#f7f7f7] p-6 lg:p-7">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {Array.from({ length: 9 }, (_, j) => (
                    <span key={j} className={`flex h-7 flex-1 items-center justify-center rounded-full ${j < k ? 'bg-noir text-white' : 'bg-white text-gris'} ${j % 3 === 2 && j < 8 ? 'mr-1.5' : ''}`}>
                      <UserPlus size={12} />
                    </span>
                  ))}
                </div>
                <p className="font-body text-[15px] font-medium">{f.card(k)}</p>
                <div className="mt-auto flex items-baseline justify-between gap-3 border-t border-ligne pt-4">
                  <span className="font-display text-[34px] font-bold leading-none tracking-[-1px] text-marque lg:text-[40px]">{f.bonus(m)}</span>
                  <span className="font-body text-[14px] text-gris">{f.total(base + m)}</span>
                </div>
              </Reveal>
            )
          })}
        </ul>
        <p className="mx-auto mt-6 max-w-[760px] text-center font-body text-[13px] leading-[1.55] text-gris">{f.note}</p>
      </div>
    </section>
  )
}
