import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertCircle, CircleCheck, Heart, LoaderCircle, MapPin, Move, Send, Store, X } from '../../components/icons'
import { rpc, supabase } from '../../lib/supabase'
import { isPreview } from '../../waitlist/flow'
import { CATEGORY_ICON, STATUS_COLOR, createMap, draftElement, maplibregl } from './maplibre'

const CATS = ['grocery', 'butcher', 'bakery', 'hair_salon', 'restaurant', 'other']
const OSM = { N: 'node', W: 'way', R: 'relation' }
const PLACE_TAGS = ['city', 'town', 'village', 'municipality'].map((v) => `&osm_tag=place:${v}`).join('')
const photonLang = (lang) => (lang === 'fr' ? 'fr' : 'en')

// Nom de ville comparable : minuscules, sans accents ni tirets.
const normCity = (s = '') =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const placeCity = (p) => p.city || p.town || p.village || p.municipality || null

// La ville de l'adresse est-elle celle du membre ? D'abord par le nom, puis par
// l'identifiant OpenStreetMap (le nom peut être dans une autre langue : London / Londres).
async function sameCity(addressCity, point, home, lang) {
  if (!addressCity) return 'unknown'
  if (normCity(addressCity) === normCity(home.name)) return 'ok'
  if (!home.ref) return 'other'
  try {
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(addressCity)}&lang=${photonLang(lang)}&limit=5&lat=${point.lat}&lon=${point.lng}${PLACE_TAGS}`)
    const json = await res.json()
    return json.features.some((f) => `${OSM[f.properties.osm_type] || 'node'}/${f.properties.osm_id}` === home.ref) ? 'ok' : 'other'
  } catch {
    // Service d'adresses indisponible : la base contrôle encore la distance à la ville.
    return 'ok'
  }
}

// Adresse : suggestions Photon (OpenStreetMap) autour de la ville du membre.
// Seules les adresses avec un numéro de rue peuvent être choisies.
function AddressInput({ value, onChange, onPick, center, lang, t, invalid }) {
  const [items, setItems] = useState([])
  const [noNumber, setNoNumber] = useState(false)
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    if (!typing || value.trim().length < 4) {
      setItems([])
      setNoNumber(false)
      return
    }
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const bias = center ? `&lat=${center.lat}&lon=${center.lng}` : ''
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(value)}&lang=${photonLang(lang)}&limit=8${bias}`, { signal: ctrl.signal })
        const json = await res.json()
        const all = json.features.filter((f) => f.properties.street || f.properties.osm_key === 'highway')
        const usable = all
          .filter((f) => f.properties.housenumber && f.properties.street)
          .map((f) => {
            const p = f.properties
            const city = placeCity(p)
            const line = [`${p.housenumber} ${p.street}`, [p.postcode, city].filter(Boolean).join(' ')].filter(Boolean).join(', ')
            // Un commerce connu d'OpenStreetMap (boutique, restaurant…) : son nom aide à le reconnaître.
            const poi = p.name && ['shop', 'amenity', 'craft'].includes(p.osm_key) ? p.name : null
            return { label: line, poi, city, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], key: `${p.osm_type}${p.osm_id}` }
          })
        const seen = new Set()
        setItems(usable.filter((it) => !seen.has(it.poi ? it.key : it.label) && seen.add(it.poi ? it.key : it.label)).slice(0, 5))
        setNoNumber(usable.length === 0 && all.length > 0)
      } catch (e) {
        if (e.name !== 'AbortError') setItems([])
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [value, typing, center, lang])
  return (
    <div className="relative z-30">
      <div className={`flex h-14 items-center gap-2.5 rounded-2xl border-[1.5px] px-[18px] ${invalid ? 'border-[#dc2626] bg-white' : 'border-transparent bg-clair focus-within:border-noir focus-within:bg-white'}`}>
        <MapPin size={18} className="shrink-0 text-gris" />
        <input
          value={value}
          onChange={(e) => {
            setTyping(true)
            onChange(e.target.value)
          }}
          placeholder={t.addressPh}
          aria-label={t.address}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent font-body text-[16px] outline-none placeholder:text-gris"
        />
      </div>
      {items.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1.5 rounded-2xl border border-ligne bg-white p-1.5 shadow-[0_16px_40px_rgba(17,17,17,0.12)]">
          {items.map((it) => (
            <li key={it.key}>
              <button
                type="button"
                onClick={() => {
                  setTyping(false)
                  setItems([])
                  onPick(it)
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left font-body text-[14px] hover:bg-clair"
              >
                <MapPin size={15} className="shrink-0 text-gris" />
                <span className="min-w-0">
                  {it.poi && <span className="block font-semibold">{it.poi}</span>}
                  <span className={it.poi ? 'block text-[13px] text-gris' : ''}>{it.label}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {noNumber && items.length === 0 && <p className="mt-1.5 font-body text-[13px] text-[#9a3412]">{t.needNumber}</p>}
    </div>
  )
}

// Petite carte avec le repère : fixe pour une adresse choisie, déplaçable si on la place à la main.
function PinMap({ point, category, onMove, draggable, t }) {
  const el = useRef(null)
  const mp = useRef(null)
  const mk = useRef(null)
  const drag = useRef(draggable)
  drag.current = draggable
  useEffect(() => {
    const m = createMap(el.current, { center: [point.lat, point.lng], zoom: 16, scrollZoom: false })
    const marker = new maplibregl.Marker({ element: draftElement(category), anchor: 'bottom', draggable }).setLngLat([point.lng, point.lat]).addTo(m)
    marker.on('dragend', () => {
      const p = marker.getLngLat()
      onMove({ lat: p.lat, lng: p.lng })
    })
    m.on('click', (e) => {
      if (!drag.current) return
      marker.setLngLat(e.lngLat)
      onMove({ lat: e.lngLat.lat, lng: e.lngLat.lng })
    })
    mp.current = m
    mk.current = marker
    return () => m.remove()
    // Carte créée une seule fois ; la position est suivie plus bas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    mk.current?.setDraggable(draggable)
  }, [draggable])
  useEffect(() => {
    mk.current?.setLngLat([point.lng, point.lat])
    mp.current?.easeTo({ center: [point.lng, point.lat], duration: 300 })
  }, [point.lat, point.lng])
  useEffect(() => {
    const node = mk.current?.getElement()
    if (node) node.innerHTML = draftElement(category).innerHTML
  }, [category])
  return (
    <div className="relative isolate h-[150px] overflow-hidden rounded-2xl lg:h-[160px]">
      <div ref={el} className="km-map absolute inset-0" style={{ position: 'absolute' }} />
      {draggable && (
        <span className="pointer-events-none absolute bottom-2 left-2 z-10 flex h-7 items-center gap-1.5 rounded-full bg-white/95 px-2.5 font-body text-[12px] text-gris">
          <Move size={13} />
          {t.dragHint}
        </span>
      )}
    </div>
  )
}

// W13 / W13b / M16 / M17 — Proposer un commerce, ou soutenir le doublon trouvé.
// La ville vient de l'adresse et doit être celle du membre (migration 21).
export default function ProposeDialog({ t, lang, city, desktop, onClose, onDone }) {
  const f = t.form
  const home = city
  const [homeRef, setHomeRef] = useState(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState(null)
  const [address, setAddress] = useState('')
  // Adresse choisie dans la liste : { label, city, lat, lng }
  const [picked, setPicked] = useState(null)
  // « Je ne trouve pas mon adresse » : repère placé à la main + description libre
  const [manual, setManual] = useState(false)
  const [manualText, setManualText] = useState('')
  const [manualCity, setManualCity] = useState(null)
  const [pinMoved, setPinMoved] = useState(false)
  const [point, setPoint] = useState({ lat: home.lat, lng: home.lng })
  // Ville de l'adresse : idle | checking | ok | other | unknown
  const [cityState, setCityState] = useState('idle')
  const [details, setDetails] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [dup, setDup] = useState(null)
  const [done, setDone] = useState(null)

  // Identifiant OpenStreetMap de la ville du membre, pour comparer les villes.
  useEffect(() => {
    if (isPreview()) return
    supabase
      .from('cities')
      .select('source_ref')
      .eq('id', home.id)
      .maybeSingle()
      .then(({ data }) => setHomeRef(data?.source_ref || null))
  }, [home.id])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const checkCity = async (addrCity, pt) => {
    setCityState('checking')
    setCityState(await sameCity(addrCity, pt, { name: home.name, ref: homeRef }, lang))
  }

  const pick = (it) => {
    setAddress(it.label)
    setPicked(it)
    setPoint({ lat: it.lat, lng: it.lng })
    if (it.poi && !name.trim()) setName(it.poi)
    checkCity(it.city, it)
  }

  // Repère placé à la main : la ville est déduite de sa position.
  const movePin = async (pt) => {
    setPoint(pt)
    setPinMoved(true)
    setCityState('checking')
    try {
      const res = await fetch(`https://photon.komoot.io/reverse?lat=${pt.lat}&lon=${pt.lng}&lang=${photonLang(lang)}&limit=1`)
      const p = (await res.json()).features?.[0]?.properties
      const c = p ? placeCity(p) || (p.osm_key === 'place' ? p.name : null) : null
      setManualCity(c)
      checkCity(c, pt)
    } catch {
      setManualCity(null)
      setCityState('ok')
    }
  }

  const switchManual = (on) => {
    setManual(on)
    setPicked(null)
    setAddress('')
    setManualText('')
    setManualCity(null)
    setPinMoved(false)
    setCityState('idle')
    setPoint({ lat: home.lat, lng: home.lng })
    setError(null)
  }

  const addrCity = manual ? manualCity : picked?.city
  const missing = {
    name: !name.trim(),
    category: !category,
    address: manual ? manualText.trim().length < 3 || !pinMoved : !picked,
  }
  const invalid = Object.values(missing).some(Boolean) || cityState === 'other' || cityState === 'checking' || (cityState === 'unknown' && !manual)

  const send = async (force = false) => {
    setTried(true)
    setError(null)
    if (invalid) return
    if (isPreview()) {
      if (!force && /awa/i.test(name)) setDup({ id: 's1', name: 'Épicerie Chez Awa', address: '14 rue Myrha, Paris 18e', category: 'grocery', public_status: 'cashback_active', votes: 124, voted: false, cityId: 'paris' })
      else setDone({ kind: 'created', shopId: 's5', cityId: 'paris', name: name.trim() })
      return
    }
    setBusy(true)
    try {
      const res = await rpc('propose_shop', {
        p_name: name.trim(),
        p_category: category,
        p_address: manual ? manualText.trim() : picked.label,
        p_city_id: home.id,
        p_lat: point.lat,
        p_lng: point.lng,
        p_details: details.trim() || null,
        p_force: force,
        p_address_city: addrCity || null,
        p_manual: manual,
      })
      if (res.result === 'duplicate_candidate') setDup({ ...res.shop, cityId: home.id })
      else setDone({ kind: 'created', shopId: res.shop_id, cityId: home.id, name: name.trim() })
    } catch (err) {
      setError(t.errors[err.code] || t.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  const support = async () => {
    setBusy(true)
    try {
      if (!dup.voted) await rpc('toggle_shop_vote', { p_shop_id: dup.id })
      setDone({ kind: 'supported', shopId: dup.id, cityId: dup.cityId, name: dup.name })
    } catch {
      setError(t.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  const label = (text, extra) => (
    <div className="mb-2 flex items-baseline justify-between">
      <span className="font-body text-[14px] font-semibold">{text}</span>
      {extra && <span className="font-body text-[13px] text-gris">{extra}</span>}
    </div>
  )
  const req = (k, text = f.required) => tried && missing[k] && <p className="mt-1.5 font-body text-[13px] text-[#b91c1c]">{text}</p>

  // Message sous le champ Ville
  let cityNote
  if (cityState === 'checking') cityNote = <p className="mt-1.5 font-body text-[13px] text-gris">{f.checkingCity}</p>
  else if (cityState === 'other') cityNote = <p className="mt-1.5 rounded-xl bg-[#fef2f2] px-3 py-2 font-body text-[13px] text-[#b91c1c]">{f.otherCity(addrCity, home.name)}</p>
  else if (cityState === 'unknown' && !manual) cityNote = <p className="mt-1.5 rounded-xl bg-[#fef2f2] px-3 py-2 font-body text-[13px] text-[#b91c1c]">{f.unknownCity}</p>
  else cityNote = <p className="mt-1.5 font-body text-[13px] text-gris">{f.cityRule(home.name)}</p>
  const cityShown = cityState === 'ok' || cityState === 'other' ? addrCity || home.name : null

  let body
  if (done) {
    body = (
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#dcf5e4] text-vert">
          {done.kind === 'created' ? <CircleCheck size={30} /> : <Heart size={28} variant="Bold" />}
        </span>
        <h2 className="font-display text-[26px] font-bold tracking-[-0.8px]">{done.kind === 'created' ? f.doneTitle : f.supportedTitle}</h2>
        <p className="max-w-[440px] font-body text-[15px] leading-[1.55] text-gris">{done.kind === 'created' ? f.doneText(done.name) : f.supportedText(done.name)}</p>
        <div className="mt-2 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => onDone(done)} className="flex h-12 cursor-pointer items-center justify-center rounded-full bg-noir px-6 font-body text-[15px] font-semibold text-white">
            {f.seeIt}
          </button>
          <button
            type="button"
            onClick={() => {
              setDone(null)
              setDup(null)
              setName('')
              setDetails('')
              setCategory(null)
              setTried(false)
              switchManual(false)
            }}
            className="flex h-12 cursor-pointer items-center justify-center rounded-full border border-ligne px-6 font-body text-[15px] font-semibold"
          >
            {f.another}
          </button>
        </div>
      </div>
    )
  } else if (dup) {
    const I = CATEGORY_ICON[dup.category] || Store
    const c = STATUS_COLOR[dup.public_status] || '#111111'
    const ask = !dup.blocked && dup.same_address
    body = (
      <div className="flex flex-col gap-5">
        <div>
          {label(f.name)}
          <div className="flex h-14 items-center gap-2.5 rounded-2xl border-[1.5px] border-[#dc2626] bg-clair px-[18px] font-body text-[16px]">
            <Store size={18} className="text-gris" />
            {name}
          </div>
        </div>
        <div className="flex flex-col gap-3.5 rounded-[20px] border border-[#fdba74] bg-[#fff7ed] p-5">
          <p className="flex items-center gap-2.5 font-body text-[16px] font-semibold text-[#c2410c]">
            <AlertCircle size={19} />
            {ask ? f.dupSameTitle : f.dupTitle}
          </p>
          <div className="flex items-center gap-3.5 rounded-2xl bg-white p-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]" style={{ background: `${c}1f`, color: c }}>
              <I size={19} />
            </span>
            <span className="min-w-0">
              <span className="block font-body text-[15px] font-semibold">{dup.name}</span>
              <span className="block font-body text-[13px] text-gris">{[dup.address, t.status[dup.public_status], f.supports(dup.votes)].join(' · ')}</span>
            </span>
          </div>
          <p className="font-body text-[14px] leading-[1.55] text-[#9a3412]">{dup.blocked ? f.dupBlocked : ask ? f.dupAsk : f.dupText}</p>
        </div>
        {error && <p className="font-body text-[14px] text-[#b91c1c]">{error}</p>}
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          {dup.blocked ? (
            <button type="button" onClick={onClose} disabled={busy} className="flex h-12 cursor-pointer items-center justify-center rounded-full border border-ligne px-5 font-body text-[15px] font-semibold">
              {f.cancel}
            </button>
          ) : (
            <button type="button" onClick={() => send(true)} disabled={busy} className="flex h-12 cursor-pointer items-center justify-center rounded-full border border-ligne px-5 font-body text-[15px] font-semibold">
              {ask ? f.sendAnyway : f.notSame}
            </button>
          )}
          <button type="button" onClick={support} disabled={busy} className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-noir px-5 font-body text-[15px] font-semibold text-white">
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Heart size={16} />}
            {dup.voted ? f.alreadySupported : f.support}
          </button>
        </div>
      </div>
    )
  } else {
    body = (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(false)
        }}
        noValidate
        className="flex flex-col gap-5"
      >
        <div>
          {label(f.name)}
          <div className={`flex h-14 items-center gap-2.5 rounded-2xl border-[1.5px] px-[18px] ${tried && missing.name ? 'border-[#dc2626] bg-white' : 'border-transparent bg-clair focus-within:border-noir focus-within:bg-white'}`}>
            <Store size={18} className="shrink-0 text-gris" />
            <input autoFocus={desktop} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={f.namePh} aria-label={f.name} className="min-w-0 flex-1 bg-transparent font-body text-[16px] outline-none placeholder:text-gris" />
          </div>
          {req('name')}
        </div>
        <div>
          {label(f.category)}
          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            {CATS.map((c) => {
              const I = CATEGORY_ICON[c]
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  className={`flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 font-body text-[14px] font-medium ${category === c ? 'bg-noir text-white' : 'border border-ligne bg-white'}`}
                >
                  <I size={15} className="hidden sm:block" />
                  {t.cat[c]}
                </button>
              )
            })}
          </div>
          {req('category')}
        </div>
        <div>
          {label(f.address)}
          {manual ? (
            <>
              <p className="mb-2 font-body text-[13px] text-gris">{f.manualHint}</p>
              <div className="mb-2.5">
                <PinMap point={point} category={category} t={f} draggable onMove={movePin} />
              </div>
              {req('address', !pinMoved ? f.pinRequiredManual : f.required)}
              <input
                value={manualText}
                maxLength={200}
                onChange={(e) => setManualText(e.target.value)}
                placeholder={f.manualPh}
                aria-label={f.address}
                className={`mt-1 h-14 w-full rounded-2xl border-[1.5px] px-[18px] font-body text-[16px] outline-none placeholder:text-gris ${tried && pinMoved && manualText.trim().length < 3 ? 'border-[#dc2626] bg-white' : 'border-transparent bg-clair focus:border-noir focus:bg-white'}`}
              />
              <button type="button" onClick={() => switchManual(false)} className="mt-2 cursor-pointer font-body text-[13px] font-semibold underline underline-offset-2">
                {f.backToList}
              </button>
            </>
          ) : (
            <>
              <AddressInput
                value={address}
                onChange={(v) => {
                  setAddress(v)
                  if (picked) {
                    setPicked(null)
                    setCityState('idle')
                  }
                }}
                onPick={pick}
                center={{ lat: home.lat, lng: home.lng }}
                lang={lang}
                t={f}
                invalid={tried && missing.address}
              />
              {req('address', f.pickRequired)}
              {picked ? (
                <div className="mt-2.5">
                  <PinMap point={point} category={category} t={f} draggable={false} onMove={() => {}} />
                </div>
              ) : (
                <p className="mt-1.5 font-body text-[13px] text-gris">{f.addressHint}</p>
              )}
              <button type="button" onClick={() => switchManual(true)} className="mt-2 cursor-pointer font-body text-[13px] font-semibold underline underline-offset-2">
                {f.notFound}
              </button>
            </>
          )}
        </div>
        <div>
          {label(f.city)}
          {/* Ville verrouillée : déduite de l'adresse, elle doit être celle du membre. */}
          <div className={`flex h-14 w-full items-center gap-2.5 rounded-2xl px-[18px] font-body text-[16px] ${cityState === 'other' ? 'border-[1.5px] border-[#dc2626] bg-white' : 'bg-clair'}`}>
            <MapPin size={18} className="shrink-0 text-gris" />
            {cityShown ? <span className="truncate">{cityShown}</span> : <span className="truncate text-gris">{f.cityEmpty}</span>}
            {cityState === 'checking' && <LoaderCircle size={16} className="ml-auto shrink-0 animate-spin text-gris" />}
          </div>
          {cityNote}
        </div>
        <div>
          {label(desktop ? f.details : f.detailsShort, f.optional)}
          <input value={details} maxLength={500} onChange={(e) => setDetails(e.target.value)} placeholder={f.detailsPh} aria-label={f.details} className="h-14 w-full rounded-2xl border-[1.5px] border-transparent bg-clair px-[18px] font-body text-[16px] outline-none placeholder:text-gris focus:border-noir focus:bg-white" />
        </div>
        {error && <p className="font-body text-[14px] text-[#b91c1c]">{error}</p>}
        <div className="flex gap-2.5 sm:justify-end">
          <button type="button" onClick={onClose} className="hidden h-12 cursor-pointer items-center rounded-full border border-ligne px-6 font-body text-[15px] font-semibold sm:flex">
            {f.cancel}
          </button>
          <button type="submit" disabled={busy || cityState === 'checking'} className="flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-marque px-6 font-body text-[15px] font-semibold text-white hover:bg-[#f06e1b] disabled:opacity-60 sm:flex-none">
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />}
            {f.submit}
          </button>
        </div>
      </form>
    )
  }

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/45 lg:items-center lg:p-6" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="propose-title"
        initial={desktop ? { opacity: 0, y: 16 } : { y: '100%' }}
        animate={desktop ? { opacity: 1, y: 0 } : { y: 0 }}
        transition={{ type: 'spring', damping: 32, stiffness: 320 }}
        className="km-scroll max-h-[94vh] w-full overflow-y-auto rounded-t-[28px] bg-white px-5 pb-8 pt-3 lg:max-w-[640px] lg:rounded-[32px] lg:px-9 lg:pb-9 lg:pt-9"
      >
        <span className="mx-auto mb-3 block h-1 w-10 rounded-full bg-ligne lg:hidden" />
        {!done && (
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 id="propose-title" className="font-display text-[24px] font-bold tracking-[-0.8px] lg:text-[32px]">
                {f.title}
              </h2>
              <p className="mt-1 font-body text-[14px] text-gris">{desktop ? f.sub : f.subShort}</p>
            </div>
            <button type="button" aria-label={t.close} onClick={onClose} className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-clair">
              <X size={18} />
            </button>
          </div>
        )}
        {body}
      </motion.div>
    </div>
  )
}
