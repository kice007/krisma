import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import Reveal from '../components/Reveal'
import { useLang } from '../i18n'

// Film de lancement : se lance tout seul, sans le son, quand il arrive à l'écran
// (les navigateurs bloquent la lecture automatique avec le son). Le visiteur active
// le son d'un clic : le film repart alors du début. La légende s'efface pendant la
// lecture pour ne pas couvrir les sous-titres incrustés dans le film.
// La source n'est posée qu'à l'approche de la section, pour ne pas peser sur le chargement.
const SRC = { large: '/video/krisma-film-v8-1080.mp4', small: '/video/krisma-film-v8-720.mp4' }
const POSTER = { large: '/video/krisma-film-v8-affiche.webp', small: '/video/krisma-film-v8-affiche-720.webp' }

function PlayIcon({ className }) {
  return (
    <svg viewBox="0 0 30 34" className={className} aria-hidden="true">
      <path d="M3 1.5 28 17 3 32.5Z" fill="currentColor" />
    </svg>
  )
}

function PauseIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="5" y="3" width="5" height="18" rx="1.5" fill="currentColor" />
      <rect x="14" y="3" width="5" height="18" rx="1.5" fill="currentColor" />
    </svg>
  )
}

function SoundIcon({ muted, className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" fill="currentColor" stroke="none" />
      {muted ? (
        <path d="m16 9.5 5 5m0-5-5 5" />
      ) : (
        <path d="M16 8.8a4.5 4.5 0 0 1 0 6.4M18.6 6.3a8 8 0 0 1 0 11.4" />
      )}
    </svg>
  )
}

export default function Film() {
  const { t } = useLang()
  const reduce = useReducedMotion()
  const box = useRef(null)
  const video = useRef(null)
  const [size, setSize] = useState('large')
  const [loaded, setLoaded] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(true)
  const userPaused = useRef(false)
  const visible = useRef(false)

  const autoplay = () => {
    const v = video.current
    if (v && visible.current && !reduce && !userPaused.current) v.play().catch(() => {})
  }

  useEffect(() => {
    setSize(window.matchMedia('(min-width: 1024px)').matches ? 'large' : 'small')
  }, [])

  // Pose la source à l'approche, lance et met en pause selon la visibilité.
  useEffect(() => {
    const el = box.current
    if (!el || !('IntersectionObserver' in window)) {
      setLoaded(true)
      return
    }
    const near = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setLoaded(true)
          near.disconnect()
        }
      },
      { rootMargin: '400px 0px' },
    )
    const seen = new IntersectionObserver(
      ([e]) => {
        const v = video.current
        if (!v) return
        visible.current = e.isIntersecting
        if (e.isIntersecting) {
          autoplay()
        } else if (!v.paused) {
          v.pause()
        }
      },
      { threshold: 0.45 },
    )
    near.observe(el)
    seen.observe(el)
    return () => {
      near.disconnect()
      seen.disconnect()
    }
  }, [reduce]) // eslint-disable-line react-hooks/exhaustive-deps

  const togglePlay = () => {
    const v = video.current
    if (!v) return
    if (v.paused) {
      userPaused.current = false
      v.play().catch(() => {})
    } else {
      userPaused.current = true
      v.pause()
    }
  }

  const toggleSound = () => {
    const v = video.current
    if (!v) return
    if (v.muted) {
      v.muted = false
      v.currentTime = 0
      userPaused.current = false
      v.play().catch(() => {})
    } else {
      v.muted = true
    }
    setMuted(v.muted)
  }

  return (
    <section id="film" aria-label={t.film.label} className="bg-white px-5 pb-10 lg:px-10 lg:pb-0 xl:px-[100px]">
      <Reveal y={40} className="mx-auto max-w-[1240px]">
        <div ref={box} className="relative aspect-video overflow-hidden rounded-[18px] bg-noir lg:rounded-[28px]">
          <video
            ref={video}
            className="absolute inset-0 h-full w-full cursor-pointer object-cover"
            src={loaded ? SRC[size] : undefined}
            poster={POSTER[size]}
            muted
            loop
            playsInline
            preload="none"
            onClick={togglePlay}
            onLoadedData={autoplay}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            aria-label={t.film.label}
          />

          <div className={`pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-b from-black/0 to-black/65 transition-opacity duration-500 ${playing ? 'opacity-0' : 'opacity-100'}`} />

          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? t.film.pause : t.film.play}
            className={`absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-noir shadow-lg transition-[opacity,transform] duration-300 hover:scale-105 focus-visible:opacity-100 lg:h-[104px] lg:w-[104px] ${
              playing ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {playing ? <PauseIcon className="h-5 w-5 lg:h-8 lg:w-8" /> : <PlayIcon className="ml-1 h-[19px] w-[17px] lg:ml-1.5 lg:h-[34px] lg:w-[30px]" />}
          </button>

          <div className={`pointer-events-none absolute bottom-12 left-12 hidden max-w-[640px] flex-col gap-2 transition-opacity duration-500 lg:flex ${playing ? 'opacity-0' : 'opacity-100'}`}>
            <span className="font-body text-[13px] font-semibold uppercase tracking-[1.2px] text-white/70">{t.film.eyebrow}</span>
            <span className="font-display text-[36px] font-medium leading-tight tracking-[-1px] text-white">{t.film.title}</span>
          </div>

          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={!muted}
            aria-label={muted ? t.film.soundOn : t.film.soundOff}
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center gap-2 rounded-full bg-white/15 font-body font-medium text-white backdrop-blur-md transition-colors hover:bg-white/25 lg:bottom-12 lg:right-12 lg:top-auto lg:h-auto lg:w-auto lg:px-4 lg:py-2.5 lg:text-[14px]"
          >
            <SoundIcon muted={muted} className="h-5 w-5" />
            <span className="hidden lg:inline" aria-hidden="true">{muted ? t.film.soundOn : t.film.soundOff}</span>
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-1 lg:hidden">
          <span className="font-body text-[11px] font-semibold uppercase tracking-[1px] text-gris">{t.film.eyebrow}</span>
          <span className="font-display text-[20px] font-medium tracking-[-0.4px] text-noir">{t.film.title}</span>
        </div>
      </Reveal>
    </section>
  )
}
