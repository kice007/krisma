import { useEffect, useState } from 'react'
import { rpc } from './supabase'

// Chiffres publics de la liste d'attente (get_public_stats) : inscrits validés,
// validés aujourd'hui, pays représentés, derniers inscrits (« Prénom N. »).
// Rafraîchis toutes les 30 secondes tant que l'onglet est visible.
const EMPTY = { members: null, today: null, countries: null, latest: [], capacity: 20000, prioritySize: 10000, taken: null, priorityLeft: null, placesLeft: null, state: 1 }
let cache = null

export function usePublicStats(every = 30000) {
  const [stats, setStats] = useState(cache || EMPTY)
  useEffect(() => {
    let alive = true
    const load = async () => {
      if (document.visibilityState === 'hidden') return
      try {
        const s = await rpc('get_public_stats')
        // Campagne v1.0 (migration 24) : places prises et restantes, état 1/2/3.
        cache = {
          members: Number(s.members), today: Number(s.today), countries: Number(s.countries), latest: s.latest || [],
          capacity: Number(s.capacity ?? 20000), prioritySize: Number(s.priority_size ?? 10000),
          taken: s.places_taken == null ? null : Number(s.places_taken),
          priorityLeft: s.priority_left == null ? null : Number(s.priority_left),
          placesLeft: s.places_left == null ? null : Number(s.places_left),
          state: Number(s.state ?? 1),
        }
        // Développement : ?etat=2 ou ?etat=3 pour voir les autres états de la campagne.
        const forced = import.meta.env.DEV && Number(new URLSearchParams(window.location.search).get('etat'))
        if (forced === 2) cache = { ...cache, taken: 12481, members: 12481, priorityLeft: 0, placesLeft: 7519, state: 2 }
        if (forced === 3) cache = { ...cache, taken: 20000, members: 20000, priorityLeft: 0, placesLeft: 0, state: 3 }
        if (alive) setStats(cache)
      } catch {
        /* hors ligne : on garde les derniers chiffres */
      }
    }
    load()
    const id = setInterval(load, every)
    document.addEventListener('visibilitychange', load)
    return () => {
      alive = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', load)
    }
  }, [every])
  return stats
}

export const fmtNumber = (n, lang) => new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-GB').format(n ?? 0)

// « il y a 3 min » / « 3 min ago »
export function ago(iso, lang) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  const rtf = new Intl.RelativeTimeFormat(lang === 'fr' ? 'fr' : 'en', { numeric: 'auto' })
  if (s < 60) return lang === 'fr' ? "à l'instant" : 'just now'
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute')
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour')
  return rtf.format(-Math.round(s / 86400), 'day')
}

const COLORS = ['#fd8030', '#0676f8', '#a351fc', '#15803d']
export const avatarColor = (i) => COLORS[i % COLORS.length]
