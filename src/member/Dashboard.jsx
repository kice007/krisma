import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Beef, Check, CircleCheck, Copy, Croissant, Gift, Heart, History, Mail, MessageCircle, Plus, ScrollText, Scissors, Send, Share2, Store, TrendingDown, TrendingUp, UserPlus, Utensils } from '../components/icons'
import { CAMPAIGN, TIERS, TIER_TONE, bonusOf, pointsOf, referralMonths, tierOf } from '../lib/campaign'
import { fmt, initials, useMT, useMember } from './Shell'

export const CATEGORY_ICON = { grocery: Store, butcher: Beef, bakery: Croissant, hair_salon: Scissors, restaurant: Utensils, other: Store }

const REFEREE_TONE = {
  awarded: 'bg-[#dcf5e4] text-vert',
  verified: 'bg-[#dcf5e4] text-vert',
  pending_email: 'bg-[#fef3c7] text-[#b45309]',
  under_review: 'bg-[#fef3c7] text-[#b45309]',
  revoked: 'bg-clair text-gris',
}
const SHOP_TONE = {
  proposed: 'bg-[#ffe6d5] text-[#c2410c]',
  validated: 'border border-ligne bg-white text-noir',
  contacted: 'bg-[#dbeafe] text-[#1d4ed8]',
  partner: 'bg-[#ffe6d5] text-[#c2410c]',
  cashback_active: 'bg-[#dcf5e4] text-vert',
  rejected: 'border border-ligne bg-white text-gris',
  duplicate: 'border border-ligne bg-white text-gris',
}

function Card({ children, className = '', ...rest }) {
  return (
    <section {...rest} className={`min-w-0 rounded-[28px] bg-white p-6 lg:p-8 ${className}`}>
      {children}
    </section>
  )
}

function Tag({ children, className = '' }) {
  return <span className={`inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-3 font-body text-[12px] font-medium ${className}`}>{children}</span>
}

function PointsCard({ d, t, lang }) {
  const b = d.breakdown || {}
  const parts = [
    ['signup', '#ffffff'],
    ['referral', '#fd8030'],
    ['shop', '#15803d'],
    ['vote', '#93c5fd'],
  ].filter(([k]) => b[k] > 0)
  return (
    <section className="relative flex flex-col overflow-hidden rounded-[28px] bg-noir p-6 text-white lg:p-8">
      <img src="/img/waitlist/panneau.webp" alt="" className="pointer-events-none absolute inset-0 h-full w-full object-fill opacity-60 lg:opacity-0" />
      <div className="relative flex items-center justify-between">
        <p className="font-body text-[14px] text-white/70">{t.dash.points}</p>
        <Link to="/espace/points" className="flex h-9 items-center gap-2 rounded-full bg-white/10 px-3.5 font-body text-[13px] font-medium hover:bg-white/20">
          <History size={15} />
          {t.dash.history}
        </Link>
      </div>
      <p className="relative mt-6 flex items-baseline gap-3 font-display text-[72px] font-bold leading-none tracking-[-3px] lg:mt-auto lg:pt-10 lg:text-[104px] lg:tracking-[-5px]">
        {fmt(d.points, lang)}
        <span className="font-body text-[18px] font-medium tracking-normal text-white/70 lg:text-[22px]">{t.dash.unit}</span>
      </p>
      {parts.length > 0 && (
        <>
          <div className="relative mt-8 flex h-2 gap-1 overflow-hidden rounded-full">
            {parts.map(([k, c]) => (
              <span key={k} className="h-full rounded-full" style={{ flex: b[k], background: c }} />
            ))}
          </div>
          <ul className="relative mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 font-body text-[13px] text-white/85">
            {parts.map(([k, c]) => (
              <li key={k} className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: c }} />
                {t.dash.breakdown[k]} {fmt(b[k], lang)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

// Récompenses : données du serveur (get_my_rewards, migration 26), sinon recalculées pour l'affichage.
function rewardsOf(d) {
  if (d.rewards && 'zone' in d.rewards) return d.rewards
  const referrals = (d.referees || []).filter((r) => r.status === 'awarded').length
  const tier = tierOf(d.rank, d.points)
  const b = bonusOf(d.rank, d.points, referrals)
  const zone = d.rank == null || d.rank > CAMPAIGN.bonusSize ? 'out' : d.rank <= CAMPAIGN.topSize ? 'top2000' : 'top10000'
  const pot = referralMonths(referrals)
  return {
    zone, rank: d.rank, points: d.points, min_points: CAMPAIGN.minPoints, min_points_left: Math.max(CAMPAIGN.minPoints - d.points, 0),
    initial_months: 3, ranking_months: b.ranking, referrals, referral_months: b.referral, referral_months_potential: pot,
    referrals_to_next: pot < 3 ? 3 - (referrals % 3) : null, applied: b.ranking ? 'ranking' : b.referral ? 'referral' : 'none',
    total_months: 3 + b.ranking + b.referral, tier: tier && { from: tier.from, to: tier.to, months: tier.months }, next_tier: null, provisional: true,
  }
}

// Bloc 1 : bienvenue (identique pour tous), position et objectif selon la zone (V2 §10, V3 §4).
function PositionCard({ d, rw, t, lang }) {
  const zone = rw.zone || 'out'
  const low = zone === 'top2000' && rw.min_points_left > 0
  const key = low ? 'top2000Low' : zone
  const open = rw.provisional !== false
  const stats = [
    [t.dash.stats.rank, rw.rank ? `#${fmt(rw.rank, lang)}` : '—'],
    [t.dash.stats.points, fmt(rw.points ?? d.points, lang)],
    [t.dash.stats.referrals, fmt(rw.referrals || 0, lang)],
    [t.dash.stats.members, rw.members_total ? fmt(rw.members_total, lang) : '—'],
  ]
  const gaps = []
  if (open) {
    if (zone === 'out' && rw.points_to_top10000 != null) gaps.push(t.dash.gapTop10000(fmt(rw.points_to_top10000, lang), fmt(rw.cutoff_top10000, lang)))
    if (zone === 'top10000') {
      if (rw.referrals_to_next) gaps.push(t.dash.gapRefs(rw.referrals_to_next))
      if (rw.points_to_top2000 > 0) gaps.push(t.dash.gapTop2000(fmt(rw.points_to_top2000, lang)))
    }
    if (zone !== 'out' && rw.min_points_left > 0) gaps.push(t.dash.gapMin(fmt(rw.min_points_left, lang)))
  }
  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between gap-3">
        <p className="font-body text-[14px] text-gris">{t.dash.statusTitle}</p>
        <Tag className={zone === 'out' ? 'bg-clair text-noir' : 'bg-marque text-white'}>{t.dash.zone[zone]}</Tag>
      </div>
      <p className="mt-5 font-display text-[19px] font-bold leading-[1.25] tracking-[-0.4px] lg:text-[21px]">{t.dash.welcomeTitle}</p>
      <p className="mt-1.5 font-body text-[15px] leading-[1.5] text-gris">{t.dash.welcomeText}</p>
      <dl className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {stats.map(([label, v]) => (
          <div key={label} className="rounded-[18px] bg-clair p-3.5">
            <dt className="font-body text-[12px] font-medium text-gris">{label}</dt>
            <dd className="mt-1.5 font-display text-[22px] font-bold leading-none tracking-[-0.6px] tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 rounded-[20px] border border-ligne p-4">
        <p className="font-display text-[17px] font-bold leading-[1.3] tracking-[-0.3px]">{t.dash.zoneTitle[key]}</p>
        <p className="mt-1 font-body text-[14px] leading-[1.5] text-gris">{t.dash.zoneText[key]}</p>
        {gaps.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5">
            {gaps.map((g) => (
              <li key={g} className="font-body text-[14px] font-semibold text-[#c2410c]">
                {g}
              </li>
            ))}
          </ul>
        )}
      </div>
      {open && <p className="mt-auto pt-5 font-body text-[13px] text-gris">{t.dash.gapNote}</p>}
    </Card>
  )
}

// Bloc 2 : mois garantis, bonus provisoires, total (V2 §10).
function RewardsCard({ rw, t, lang }) {
  const line = (label, value, state, note) => (
    <li className="flex items-center justify-between gap-3 border-b border-white/10 py-3.5">
      <span className="font-body text-[15px] text-white/80">{label}</span>
      <span className="flex items-center gap-2">
        {state === 'off' && <span className="font-body text-[12px] text-white/50">{note}</span>}
        <span className={`font-display text-[18px] font-bold tabular-nums ${state === 'off' ? 'text-white/40 line-through' : state === 'none' ? 'text-white/40' : ''}`}>{value}</span>
      </span>
    </li>
  )
  const pot = rw.referral_months_potential ?? rw.referral_months ?? 0
  const rState = rw.ranking_months > 0 ? 'on' : 'none'
  const fState = rw.referral_months > 0 ? 'on' : pot > 0 ? 'off' : 'none'
  const fValue = rw.referral_months > 0 ? t.dash.plusMonths(rw.referral_months) : pot > 0 ? t.dash.plusMonths(pot) : '—'
  const fNote = rw.ranking_months > 0 ? t.dash.notKept : t.dash.outTop
  const final = rw.provisional === false
  return (
    <section className="relative flex flex-col overflow-hidden rounded-[28px] bg-noir p-6 text-white lg:p-8">
      <img src="/img/waitlist/panneau.webp" alt="" className="pointer-events-none absolute inset-0 h-full w-full object-fill opacity-60 lg:opacity-0" />
      <div className="relative flex items-center justify-between gap-3">
        <p className="font-body text-[14px] text-white/70">{t.dash.rewardsTitle}</p>
        <Gift size={18} className="text-marque" />
      </div>
      <p className="relative mt-6 flex items-baseline gap-3 font-display text-[72px] font-bold leading-none tracking-[-3px] lg:text-[96px] lg:tracking-[-4px]">
        {fmt(rw.total_months, lang)}
        <span className="font-body text-[18px] font-medium tracking-normal text-white/70 lg:text-[20px]">{(final ? t.dash.totalFinal : t.dash.total).toLowerCase()}</span>
      </p>
      <ul className="relative mt-6">
        {line(t.dash.initial, t.dash.months(rw.initial_months || 3), 'on')}
        {line(t.dash.fromRanking, rw.ranking_months > 0 ? t.dash.plusMonths(rw.ranking_months) : '—', rState)}
        {line(t.dash.fromReferral, fValue, fState, fNote)}
      </ul>
      <div className="relative mt-5 flex flex-col gap-1.5 font-body text-[13px] leading-[1.5] text-white/65">
        <p>{t.dash.noCumul}</p>
        <p className="font-medium text-white/85">{final ? t.dash.final : t.dash.provisional}</p>
        <p>{t.dash.startNote}</p>
      </div>
    </section>
  )
}

function RankCard({ d, rw, t, lang }) {
  const min = rw.min_points || CAMPAIGN.minPoints
  const enough = d.points >= min
  const delta = d.rank_week_ago != null && d.rank != null ? d.rank_week_ago - d.rank : 0
  const tierIdx = rw.tier ? TIERS.findIndex((x) => x.from === rw.tier.from) : -1
  const nextIdx = rw.next_tier ? TIERS.findIndex((x) => x.from === rw.next_tier.from) : -1
  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between">
        <p className="font-body text-[14px] text-gris">{t.dash.rank}</p>
        <Link to="/classement" className="font-body text-[14px] font-semibold hover:underline">
          {t.dash.seeBoard}
        </Link>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="font-display text-[48px] font-bold leading-none tracking-[-2px] tabular-nums lg:text-[64px] lg:tracking-[-2.6px]">{d.rank ? `#${fmt(d.rank, lang)}` : '—'}</p>
        {delta !== 0 && (
          <Tag className={delta > 0 ? 'bg-[#dcf5e4] text-vert' : 'bg-clair text-gris'}>
            {delta > 0 ? <TrendingUp size={14} className="mr-1.5" /> : <TrendingDown size={14} className="mr-1.5" />}
            {delta > 0 ? t.dash.up(fmt(delta, lang)) : t.dash.down(fmt(delta, lang))}
          </Tag>
        )}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-body text-[14px]">
        <span>{t.dash.minProgress(fmt(Math.min(d.points, min), lang), fmt(min, lang))}</span>
        <span className={`flex items-center gap-1 font-semibold ${enough ? 'text-vert' : 'text-[#c2410c]'}`}>
          {enough ? t.dash.minOk : t.dash.missingMin(fmt(min - d.points, lang))}
          {enough && <Check size={15} />}
        </span>
      </div>
      <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-clair">
        <span className={`absolute inset-y-0 left-0 rounded-full ${enough ? 'bg-vert' : 'bg-marque'}`} style={{ width: `${Math.min(100, (d.points / min) * 100)}%` }} />
      </div>
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <div className="rounded-[18px] bg-clair p-4">
          <p className="font-body text-[12px] font-medium text-gris">{t.dash.tierNow}</p>
          {rw.tier ? (
            <>
              <span className={`mt-2 inline-flex h-7 items-center rounded-full px-3 font-body text-[13px] font-bold ${TIER_TONE[tierIdx] || ''}`}>{t.dash.plusMonths(rw.tier.months)}</span>
              <p className="mt-1.5 font-body text-[13px] text-gris">{t.dash.tierRange(fmt(rw.tier.from, lang), fmt(rw.tier.to, lang))}</p>
            </>
          ) : (
            <p className="mt-2 font-body text-[14px] font-semibold">{t.dash.tierNone}</p>
          )}
        </div>
        <div className="rounded-[18px] border border-ligne p-4">
          <p className="font-body text-[12px] font-medium text-gris">{t.dash.tierNext}</p>
          {rw.next_tier ? (
            <>
              <span className={`mt-2 inline-flex h-7 items-center rounded-full px-3 font-body text-[13px] font-bold ${TIER_TONE[nextIdx] || ''}`}>{t.dash.plusMonths(rw.next_tier.months)}</span>
              <p className="mt-1.5 font-body text-[13px] text-gris">{t.dash.tierRange(fmt(rw.next_tier.from, lang), fmt(rw.next_tier.to, lang))}</p>
              {rw.next_tier.points_needed > 0 && <p className="mt-1 font-body text-[13px] font-semibold text-[#c2410c]">{t.dash.tierNeed(fmt(rw.next_tier.points_needed, lang))}</p>}
            </>
          ) : (
            <p className="mt-2 font-body text-[14px] font-semibold">{rw.tier ? t.dash.tierTop : '—'}</p>
          )}
        </div>
      </div>
      <p className="mt-4 font-body text-[13px] text-gris">{t.dash.thresholdNote}</p>
    </Card>
  )
}

function ReferralCard({ d, rw, t, lang }) {
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/waitlist?ref=${d.referral_code}`
  const short = link.replace(/^https?:\/\/(www\.)?/, '')
  const text = `${t.dash.shareText} ${link}`
  const verified = d.referees.filter((r) => r.status === 'awarded' || r.status === 'verified').length
  const pending = d.referees.length - verified - d.referees.filter((r) => r.status === 'revoked').length
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* presse-papiers refusé */
    }
  }
  const shares = [
    ['WhatsApp', MessageCircle, `https://wa.me/?text=${encodeURIComponent(text)}`, 'text-[#25d366]'],
    ['SMS', Send, `sms:?&body=${encodeURIComponent(text)}`, 'text-[#229ed9]'],
    ['E-mail', Mail, `mailto:?subject=${encodeURIComponent(t.dash.shareSubject)}&body=${encodeURIComponent(text)}`, ''],
  ]
  const months = rw.referral_months_potential ?? rw.referral_months ?? 0
  const step = (rw.referrals || 0) % 3
  return (
    <Card id="parrainage" className="scroll-mt-28">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[22px] font-bold tracking-[-0.6px] lg:text-[26px]">{t.dash.referTitle}</h2>
          <p className="mt-1 font-body text-[14px] text-gris">{t.dash.referSub(pointsOf(d.rules, 'referral'))}</p>
        </div>
        {d.referees.length > 0 && <Tag className="bg-clair text-noir">{t.dash.referCount(verified, pending)}</Tag>}
      </div>
      <div className="mt-6 rounded-[20px] bg-clair p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-body text-[14px]">
          <span className="font-semibold">{t.dash.referInvited(rw.referrals || 0)}</span>
          <span className="text-gris">{t.dash.referMonths(months)}</span>
        </div>
        <div className="mt-3 flex gap-1.5" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={`h-2 flex-1 rounded-full ${i < Math.min(rw.referrals || 0, 9) ? 'bg-marque' : 'bg-white'} ${i % 3 === 2 && i < 8 ? 'mr-1.5' : ''}`} />
          ))}
        </div>
        <p className="mt-3 font-body text-[13px] leading-[1.5] text-gris">
          {months >= 3 ? t.dash.referMax : t.dash.referNext(3 - step, t.dash.nth[months])}
        </p>
      </div>
      <div className="mt-5 flex items-center gap-2 rounded-full bg-clair p-1.5 pl-5">
        <span className="min-w-0 flex-1 truncate font-body text-[15px]">{short}</span>
        <button type="button" onClick={copy} className="flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-noir px-5 font-body text-[14px] font-semibold text-white hover:bg-[#2b2b2b]">
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? t.dash.copied : t.dash.copyLink}
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {shares.map(([label, I, href, tone]) => (
          <a key={label} href={href} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-full border border-ligne px-4 font-body text-[14px] font-medium hover:border-noir">
            <I size={16} className={tone} />
            {label}
          </a>
        ))}
        {typeof navigator.share === 'function' && (
          <button type="button" onClick={() => navigator.share({ title: 'KRISMA', text: t.dash.shareText, url: link }).catch(() => {})} className="flex h-11 cursor-pointer items-center gap-2 rounded-full border border-ligne px-4 font-body text-[14px] font-medium hover:border-noir">
            <Share2 size={16} />
            {t.dash.more}
          </button>
        )}
      </div>
      {d.referees.length === 0 ? (
        <p className="mt-6 font-body text-[14px] leading-[1.55] text-gris">{t.dash.noReferees}</p>
      ) : (
        <ul className="mt-5">
          {d.referees.map((r, i) => (
            <li key={r.pseudo + i} className={`flex items-center gap-3 py-3.5 ${i < d.referees.length - 1 ? 'border-b border-ligne' : ''}`}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-clair font-body text-[12px] font-bold">{initials(r.pseudo).slice(0, 1)}</span>
              <span className="min-w-0 flex-1 truncate font-body text-[15px]">{r.pseudo}</span>
              <Tag className={REFEREE_TONE[r.status]}>{t.dash.referee[r.status]}</Tag>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function EarnCard({ d, t }) {
  const items = [
    ['invite', UserPlus, '#parrainage', 'referral'],
    ['propose', Store, '/carte?proposer=1', 'shop'],
    ['vote', Heart, '/carte', 'vote'],
  ]
  const cls = 'group flex items-center gap-4 rounded-[20px] bg-clair p-3.5 pr-4 hover:bg-ligne'
  return (
    <Card>
      <h2 className="font-display text-[22px] font-bold tracking-[-0.6px] lg:text-[26px]">{t.dash.earnTitle}</h2>
      <ul className="mt-5 flex flex-col gap-2.5">
        {items.map(([k, I, to, kind]) => {
          const [label, sub] = t.dash.earn[k]
          const inner = (
            <>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white">
                <I size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-body text-[15px] font-semibold">{label}</span>
                <span className="block font-body text-[13px] text-gris">{sub(pointsOf(d.rules, kind))}</span>
              </span>
            </>
          )
          return (
            <li key={k}>
              {to.startsWith('#') ? (
                <a href={to} className={cls}>
                  {inner}
                </a>
              ) : (
                <Link to={to} className={cls}>
                  {inner}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function ShopsCard({ d, t }) {
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[22px] font-bold tracking-[-0.6px] lg:text-[26px]">{t.dash.shopsTitle}</h2>
          <p className="mt-1 font-body text-[14px] text-gris">{t.dash.shopsSub(pointsOf(d.rules, 'shop'))}</p>
        </div>
        <Link to="/carte?proposer=1" className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-marque px-5 font-body text-[14px] font-semibold text-white hover:bg-[#f06e1b]">
          <Plus size={16} />
          {t.dash.propose}
        </Link>
      </div>
      {d.shops.length === 0 ? (
        <p className="mt-6 font-body text-[14px] leading-[1.55] text-gris">{t.dash.noShops}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-2.5">
          {d.shops.map((s) => {
            const I = CATEGORY_ICON[s.category] || Store
            return (
              <li key={s.id} className="flex items-center gap-4 rounded-[20px] bg-clair p-3.5 pr-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white">
                  <I size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-body text-[15px] font-semibold">{s.name}</span>
                  <span className="block truncate font-body text-[13px] text-gris">{[t.categories[s.category], s.city].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="hidden sm:block">
                  <Tag className={SHOP_TONE[s.status]}>{t.dash.shopStatus[s.status]}</Tag>
                </span>
                <span className="sm:hidden">
                  <Tag className={SHOP_TONE[s.status]}>{t.dash.shopShort[s.status] || t.dash.shopStatus[s.status].split(' · ')[0]}</Tag>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <Link to="/carte" className="mt-6 inline-block font-body text-[14px] font-semibold hover:underline">
        {t.dash.seeMap}
      </Link>
    </Card>
  )
}

// W10 / M11 — Tableau de bord du membre (campagne V3 : position, récompenses, points, parrainage, actions).
export default function Dashboard() {
  const { d } = useMember()
  const { t, lang } = useMT()
  const rw = rewardsOf(d)
  const status = d.rules?.status || rw.campaign_status || 'open'
  const since = d.verified_at ? new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d.verified_at)) : null
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-[30px] font-bold tracking-[-1px] lg:text-[40px] lg:tracking-[-1.4px]">{t.dash.hello((d.pseudo || '').split(' ')[0])}</h1>
          <p className="mt-1 font-body text-[14px] text-gris lg:text-[15px]">{[d.city?.name, since && t.dash.since(since)].filter(Boolean).join(' · ')}</p>
        </div>
        <span className="hidden h-9 items-center gap-2 rounded-full bg-white px-4 font-body text-[13px] font-medium lg:flex">
          <span className={`h-[7px] w-[7px] rounded-full ${status === 'open' ? 'bg-marque' : 'bg-gris'}`} />
          {status === 'final' ? t.campaignFinal : status === 'closed' ? t.campaignClosed : t.campaign}
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <PositionCard d={d} rw={rw} t={t} lang={lang} />
        <RewardsCard rw={rw} t={t} lang={lang} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,520px)_1fr] lg:gap-5">
        <PointsCard d={d} t={t} lang={lang} />
        <RankCard d={d} rw={rw} t={t} lang={lang} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        {d.referral_code && <ReferralCard d={d} rw={rw} t={t} lang={lang} />}
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <EarnCard d={d} t={t} />
          <ShopsCard d={d} t={t} />
        </div>
      </div>
      <Link to="/reglement" className="group flex items-center gap-4 rounded-[24px] bg-white p-5 lg:px-8 lg:py-6">
        <ScrollText size={24} className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block font-body text-[15px] font-semibold lg:text-[16px]">{t.dash.rulesTitle}</span>
          <span className="hidden font-body text-[14px] text-gris sm:block">{t.dash.rulesSub}</span>
        </span>
        <span className="hidden h-11 items-center rounded-full border border-ligne px-5 font-body text-[14px] font-semibold group-hover:border-noir sm:flex">{t.dash.rulesCta}</span>
      </Link>
    </div>
  )
}
