import { Link } from 'react-router-dom'
import { CircleCheck } from './icons'
import Reveal from './Reveal'
import { CAMPAIGN_TEXT } from '../data/campaignText'
import { TIERS, TIER_TONE } from '../lib/campaign'
import { fmtNumber } from '../lib/publicStats'

// Campagne v1.0 : compteurs réels (get_public_stats), barre vers 20 000,
// trois états. Aucun compteur artificiel : tant que les chiffres ne sont pas
// chargés, on affiche un tiret.

const CTA = 'inline-flex h-[52px] items-center justify-center rounded-full px-7 font-body text-[15px] font-semibold lg:h-14'

/** Trois compteurs et la barre de progression. `dark` : sur fond noir. */
export function CampaignStats({ s, lang, dark = false }) {
  const c = CAMPAIGN_TEXT[lang]
  const cap = s.capacity || 20000
  const prio = s.prioritySize || 10000
  const taken = s.taken ?? s.members
  const num = (n) => (n == null ? '—' : fmtNumber(n, lang))
  const items = [
    [num(taken), c.stats.members(taken ?? 0)],
    [num(s.priorityLeft), c.stats.priorityLeft],
    [num(s.placesLeft), c.stats.placesLeft],
  ]
  const pct = taken == null ? 0 : Math.min(100, (taken / cap) * 100)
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
        <div className={`relative h-2.5 rounded-full ${dark ? 'bg-white/15' : 'bg-white'}`} role="progressbar" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={taken ?? 0} aria-label={c.bar(num(taken), fmtNumber(cap, lang))}>
          <span className="absolute inset-y-0 left-0 rounded-full bg-marque" style={{ width: `${Math.max(pct, taken ? 0.8 : 0)}%` }} />
          <span className={`absolute -top-1 h-[18px] w-0.5 rounded-full ${dark ? 'bg-white/70' : 'bg-noir/50'}`} style={{ left: `${(prio / cap) * 100}%` }} />
        </div>
        <div className={`mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 font-body text-[12px] lg:text-[13px] ${muted}`}>
          <span className={`font-semibold ${dark ? 'text-white' : 'text-noir'}`}>{c.bar(num(taken), fmtNumber(cap, lang))}</span>
          <span>{c.marker}</span>
        </div>
      </div>
    </div>
  )
}

/** Section complète de la page waitlist (§3 et §10). */
export function CampaignSection({ s, lang, signupHref }) {
  const c = CAMPAIGN_TEXT[lang]
  const st = c.state[s.state] || c.state[1]
  const closed = s.state === 3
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
          <div className={`rounded-[20px] p-5 ${s.state === 1 ? 'bg-noir text-white' : 'bg-[#fff1e7] text-noir'}`}>
            <p className="font-display text-[19px] font-bold leading-[1.25] tracking-[-0.4px] lg:text-[22px]">{st.title}</p>
            <p className={`mt-1.5 font-body text-[14px] leading-[1.5] ${s.state === 1 ? 'text-white/70' : 'text-gris'}`}>{st.text}</p>
          </div>
          <CampaignStats s={s} lang={lang} />
        </Reveal>
      </div>
    </section>
  )
}

/** Grille des récompenses (§4, §5, §11). */
export function RewardsGrid({ lang, signupHref, start, closed }) {
  const r = CAMPAIGN_TEXT[lang].rewards
  const cell = 'px-4 py-3 lg:px-5'
  return (
    <section id="recompenses" className="scroll-mt-24 px-5 pb-16 lg:px-10 lg:pb-24 xl:px-[120px]">
      <div className="relative mx-auto max-w-[1200px] overflow-hidden rounded-[28px] bg-noir px-5 py-12 text-white lg:px-14 lg:py-20">
        <img src="/img/landing/rayons-liste.webp" alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70" />
        <Reveal className="relative mx-auto flex max-w-[720px] flex-col items-center gap-4 text-center">
          <h2 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-1.2px] lg:text-[52px] lg:tracking-[-1.8px]">{r.title}</h2>
          <p className="font-body text-[16px] leading-[1.6] text-[#d4d4d4] lg:text-[17px]">{r.sub}</p>
        </Reveal>
        <div className="relative mt-10 grid gap-5 lg:grid-cols-[1.25fr_1fr] lg:items-start">
          <Reveal className="overflow-hidden rounded-[24px] bg-white text-noir">
            <div className="px-5 pb-4 pt-6 lg:px-6">
              <h3 className="font-display text-[22px] font-bold tracking-[-0.5px]">{r.ranking.title}</h3>
              <p className="mt-1 font-body text-[14px] text-gris">{r.ranking.sub}</p>
            </div>
            <table className="w-full border-collapse text-left font-body text-[14px] lg:text-[15px]">
              <thead className="bg-clair text-gris">
                <tr>
                  {r.ranking.head.map((x, i) => (
                    <th key={x} className={`${cell} font-medium ${i ? 'text-right' : ''}`}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {TIERS.map((x, i) => (
                  <tr key={x.from} className="border-t border-ligne">
                    <td className={cell}>
                      <span className={`inline-flex h-7 items-center rounded-full px-3 text-[13px] font-semibold ${TIER_TONE[i]}`}>{r.ranking.rank(fmtNumber(x.from, lang), fmtNumber(x.to, lang))}</span>
                    </td>
                    <td className={`${cell} text-right font-semibold`}>+{r.months(x.months)}</td>
                    <td className={`${cell} text-right font-bold text-marque`}>{r.months(x.months + 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
          <div className="flex flex-col gap-5">
            <Reveal delay={0.06} className="overflow-hidden rounded-[24px] bg-white text-noir">
              <div className="px-5 pb-4 pt-6 lg:px-6">
                <h3 className="font-display text-[22px] font-bold tracking-[-0.5px]">{r.referral.title}</h3>
                <p className="mt-1 font-body text-[14px] text-gris">{r.referral.sub}</p>
              </div>
              <table className="w-full border-collapse text-left font-body text-[14px] lg:text-[15px]">
                <thead className="bg-clair text-gris">
                  <tr>
                    {r.referral.head.map((x, i) => (
                      <th key={x} className={`${cell} font-medium ${i ? 'text-right' : ''}`}>
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.referral.rows.map(([label, m]) => (
                    <tr key={label} className="border-t border-ligne">
                      <td className={`${cell} font-medium`}>{label}</td>
                      <td className={`${cell} text-right font-semibold`}>{m ? `+${r.months(m)}` : r.months(0)}</td>
                      <td className={`${cell} text-right font-bold text-marque`}>{r.months(m + 3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Reveal>
            <Reveal delay={0.1} className="flex flex-col gap-3 rounded-[24px] bg-white/8 p-5 font-body text-[14px] leading-[1.55] text-white/80 lg:p-6">
              <p className="font-semibold text-white">{r.noCumul}</p>
              <p>{r.example}</p>
              <p>{r.activation}</p>
              <p className="text-white/60">{r.provisional}</p>
            </Reveal>
          </div>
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
