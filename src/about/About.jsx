import { MotionConfig } from 'framer-motion'
import Nav from '../components/Nav'
import Reveal from '../components/Reveal'
import { Globe, HandCoins, Store } from '../components/icons'
import { SOCIALS } from '../components/Socials'
import PhotoBand from '../sections/PhotoBand'
import Waitlist from '../sections/Waitlist'
import Footer from '../sections/Footer'
import { useLang } from '../i18n'
import { ABOUT, FOUNDERS } from './text'

const LINKEDIN = SOCIALS.find((s) => s.name === 'LinkedIn').d
const PILLAR_ICONS = [Globe, HandCoins, Store]

function Eyebrow({ children, className = '' }) {
  return <p className={`font-body text-[12px] font-semibold uppercase tracking-[0.1em] text-marque lg:text-[13px] ${className}`}>{children}</p>
}

function Founder({ f, a, lang, delay }) {
  return (
    <Reveal delay={delay} y={28} className="flex min-w-0 flex-col gap-3 lg:w-[300px] lg:gap-[18px]">
      <div className="aspect-[2/3] w-full overflow-hidden rounded-2xl bg-clair lg:rounded-[20px]">
        <img src={f.img} alt={a.photo(f.name)} width="640" height="960" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      </div>
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
        <div className="flex min-w-0 flex-col gap-0.5 lg:gap-1">
          <h3 className="font-display text-[17px] font-semibold leading-[1.2] tracking-[-0.3px] text-noir lg:text-[22px] lg:tracking-[-0.4px]">{f.name}</h3>
          <div className="flex items-center justify-between gap-2">
            <p className="font-body text-[13px] text-gris lg:text-[15px]">{f.role[lang]}</p>
            <LinkedIn f={f} a={a} className="lg:hidden" />
          </div>
        </div>
        <LinkedIn f={f} a={a} className="hidden lg:flex" />
      </div>
    </Reveal>
  )
}

function LinkedIn({ f, a, className }) {
  return (
    <a
      href={f.linkedin}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={a.linkedin(f.name)}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ligne text-noir hover:border-noir lg:h-10 lg:w-10 ${className}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={LINKEDIN} />
      </svg>
    </a>
  )
}

export default function About() {
  const { lang } = useLang()
  const a = ABOUT[lang]
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full overflow-x-clip bg-white">
        <Nav />
        <main>
          <section id="hero" className="bg-[#f1f1f1] px-5 pb-10 pt-[124px] lg:px-10 lg:pb-[88px] lg:pt-[216px]">
            <Reveal className="mx-auto flex max-w-[980px] flex-col items-center gap-3 text-center lg:gap-6">
              <Eyebrow>{a.eyebrow}</Eyebrow>
              <h1 className="font-display text-[40px] font-semibold leading-[1.05] tracking-[-1.4px] text-noir lg:text-[80px] lg:leading-[1.02] lg:tracking-[-3.2px]">{a.title}</h1>
            </Reveal>
          </section>

          <PhotoBand className="bg-[linear-gradient(#f1f1f1_50%,#fff_50%)]" />

          <section id="histoire" className="bg-white px-5 pt-14 lg:px-10 lg:pt-[120px] xl:px-[100px]">
            <div className="mx-auto grid max-w-[1240px] gap-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-14">
              <Reveal className="flex flex-col gap-4 lg:gap-5">
                {a.story.map((p, i) => (
                  <p key={i} className={`font-body text-[16px] leading-[1.6] lg:text-[18px] ${i ? 'text-gris' : 'text-noir'}`}>{p}</p>
                ))}
                <div className="mt-3 flex flex-col gap-4 lg:gap-5">
                  <span className="h-[3px] w-10 rounded-full bg-marque lg:w-12" />
                  <p className="font-display text-[28px] font-semibold leading-none tracking-[-0.8px] text-noir lg:text-[34px] lg:tracking-[-1px]">{a.slogan}</p>
                </div>
              </Reveal>
              <div className="grid grid-cols-2 gap-3 pt-3 lg:flex lg:gap-6 lg:pt-0">
                {FOUNDERS.map((f, i) => <Founder key={f.name} f={f} a={a} lang={lang} delay={0.1 + i * 0.12} />)}
              </div>
            </div>
          </section>

          <section id="mission" className="bg-white px-5 pb-16 pt-14 lg:px-10 lg:pb-[120px] lg:pt-20 xl:px-[100px]">
            <div className="mx-auto max-w-[1240px]">
              <Reveal className="flex max-w-[860px] flex-col gap-4 lg:gap-[18px]">
                <Eyebrow>{a.mission.eyebrow}</Eyebrow>
                <h2 className="font-display text-[30px] font-semibold leading-[1.08] tracking-[-1px] text-noir lg:text-[48px] lg:leading-[1.06] lg:tracking-[-1.8px]">{a.mission.title}</h2>
              </Reveal>
              <div className="mt-7 grid gap-3 lg:mt-16 lg:grid-cols-3 lg:gap-5">
                {a.mission.pillars.map(([title, text], i) => {
                  const I = PILLAR_ICONS[i]
                  return (
                    <Reveal key={title} delay={i * 0.08} y={24} className="flex gap-4 rounded-[20px] bg-clair p-5 lg:flex-col lg:gap-0 lg:rounded-3xl lg:p-8">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-marque lg:h-12 lg:w-12">
                        <I size={22} />
                      </span>
                      <div className="flex flex-col gap-1.5 lg:mt-10 lg:gap-3.5">
                        <h3 className="font-display text-[19px] font-semibold tracking-[-0.4px] text-noir lg:text-[24px] lg:tracking-[-0.6px]">{title}</h3>
                        <p className="font-body text-[14px] leading-[1.5] text-gris lg:text-[16px] lg:leading-[1.55]">{text}</p>
                      </div>
                    </Reveal>
                  )
                })}
              </div>
            </div>
          </section>

          <section id="origine" className="bg-white px-5 lg:px-10 xl:px-[100px]">
            <Reveal className="mx-auto grid max-w-[1240px] gap-4 rounded-[28px] bg-noir px-6 py-10 lg:grid-cols-2 lg:items-center lg:gap-20 lg:rounded-[36px] lg:px-20 lg:py-[88px]">
              <div className="flex flex-col gap-4 lg:gap-5">
                <Eyebrow>{a.origin.eyebrow}</Eyebrow>
                <h2 className="font-display text-[30px] font-semibold leading-[1.08] tracking-[-1px] text-white lg:text-[48px] lg:leading-[1.06] lg:tracking-[-1.8px]">{a.origin.title}</h2>
              </div>
              <ol className="mt-2 flex flex-col gap-3 lg:mt-0">
                {a.origin.items.map((it, i) => (
                  <li key={it} className="flex items-center gap-3.5 rounded-2xl border border-white/12 bg-white/[0.06] px-[18px] py-4 lg:gap-[18px] lg:rounded-[20px] lg:px-6 lg:py-[22px]">
                    <span className="font-display text-[15px] font-semibold tabular-nums text-marque lg:text-[18px]">{String(i + 1).padStart(2, '0')}</span>
                    <span className="font-display text-[16px] font-medium leading-[1.3] text-white lg:text-[20px]">{it}</span>
                  </li>
                ))}
              </ol>
            </Reveal>
          </section>

          <Waitlist />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  )
}
