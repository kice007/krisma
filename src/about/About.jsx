import { MotionConfig } from 'framer-motion'
import Nav from '../components/Nav'
import Reveal from '../components/Reveal'
import { SOCIALS } from '../components/Socials'
import Waitlist from '../sections/Waitlist'
import Footer from '../sections/Footer'
import { useLang } from '../i18n'
import { ABOUT, FOUNDERS } from './text'

const LINKEDIN = SOCIALS.find((s) => s.name === 'LinkedIn').d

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
              <h1 className="font-display text-[40px] font-semibold leading-[1.05] tracking-[-1.4px] text-noir lg:text-[80px] lg:leading-[1.02] lg:tracking-[-3.2px]">{a.title}</h1>
            </Reveal>
          </section>

          <section id="histoire" className="bg-white px-5 pb-10 pt-14 lg:px-10 lg:pb-0 lg:pt-[120px] xl:px-[100px]">
            <div className="mx-auto grid max-w-[1240px] gap-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-14">
              <Reveal className="flex flex-col gap-4 lg:gap-5">
                {a.story.map((p, i) => (
                  <p key={i} className={`font-body text-[16px] leading-[1.6] lg:text-[18px] ${i ? 'text-gris' : 'text-noir'}`}>{p}</p>
                ))}
                <div className="mt-3 flex flex-col gap-4 lg:gap-5">
                  <span className="h-[3px] w-10 rounded-full bg-marque lg:w-12" />
                  <p className="font-display text-[28px] font-semibold leading-[1.1] tracking-[-0.8px] text-noir lg:text-[34px] lg:tracking-[-1px]">{a.slogan}</p>
                </div>
              </Reveal>
              <div className="grid grid-cols-2 gap-3 pt-3 lg:flex lg:gap-6 lg:pt-0">
                {FOUNDERS.map((f, i) => <Founder key={f.name} f={f} a={a} lang={lang} delay={0.1 + i * 0.12} />)}
              </div>
            </div>
          </section>

          <Waitlist />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  )
}
