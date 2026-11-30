import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Minus, Plus } from '../components/icons'
import FaqAnswer from '../components/FaqAnswer'
import Reveal, { EASE } from '../components/Reveal'
import { useLang } from '../i18n'
import { HOME_FAQ } from '../data/faq'

function Row({ item, open, onToggle, delay }) {
  return (
    <Reveal delay={delay} y={28}>
      <div className="rounded-2xl bg-white lg:rounded-[18px]">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-3 px-[18px] py-[18px] text-left font-body text-[16px] font-semibold leading-[1.35] text-noir lg:min-h-[76px] lg:px-7 lg:text-[18px] lg:font-medium"
        >
          {item[0]}
          {open ? <Minus className="h-5 w-5 shrink-0 text-gris lg:h-[22px] lg:w-[22px]" /> : <Plus className="h-5 w-5 shrink-0 text-gris lg:h-[22px] lg:w-[22px]" />}
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="overflow-hidden"
            >
              <FaqAnswer blocks={item[1]} className="max-w-[880px] px-[18px] pb-5 text-[15px] leading-[1.55] lg:px-7 lg:pb-7 lg:text-[16px]" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Reveal>
  )
}

function All({ label, className }) {
  return (
    <a href="#faq" className={`items-center gap-2 font-body text-[15px] font-semibold text-noir ${className}`}>
      {label}
    </a>
  )
}

export default function Faq() {
  const { t, lang } = useLang()
  const f = { ...HOME_FAQ[lang], all: t.faq.all }
  const [open, setOpen] = useState(null)
  return (
    <section id="faq" className="bg-clair px-5 py-16 lg:px-10 lg:py-[120px] xl:px-[100px]">
      <div className="mx-auto max-w-[1240px]">
        <Reveal className="flex items-end justify-between">
          <h2 className="font-display text-[34px] font-semibold leading-[1.08] tracking-[-1.2px] text-noir lg:text-[52px] lg:leading-[1.06] lg:tracking-[-2px]">{f.title}</h2>
          <All label={f.all} className="hidden lg:flex" />
        </Reveal>
        <div className="mt-[26px] flex flex-col gap-2.5 lg:mt-8 lg:gap-3">
          {f.items.map((it, i) => (
            <Row key={i} item={it} open={open === i} onToggle={() => setOpen(open === i ? null : i)} delay={i * 0.07} />
          ))}
        </div>
        <All label={f.all} className="mt-5 flex lg:hidden" />
      </div>
    </section>
  )
}
