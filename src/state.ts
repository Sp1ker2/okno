import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { activities, activity } from './engine/activities'
import type { Trace } from './engine/net'
import type { Source } from './engine/sources'
import type { Place, Rank, Snapshot } from './engine/types'
import type { Ask, Tell } from './engine/worker'

const worker = new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' })
const ask = (a: Ask) => worker.postMessage(JSON.parse(JSON.stringify(a)))
let counter = 0
const waiting = new Map<number, (t: Tell) => void>()
const question = <T extends Tell>(make: (id: number) => Ask) => new Promise<T>((ok) => {
  const id = ++counter
  waiting.set(id, ok as (t: Tell) => void)
  ask(make(id))
})

function recall<T>(key: string, otherwise: T): T {
  try { return (JSON.parse(localStorage.getItem(`okno-${key}`) ?? 'null') as T | null) ?? otherwise } catch { return otherwise }
}
function remember(key: string, value: unknown) {
  try { localStorage.setItem(`okno-${key}`, JSON.stringify(value)) } catch { /* A private window: remembered until it is closed. */ }
}

/** The address of the page says what is on it, so it can be sent to a friend. */
function fromAddress(): { place: Place | null; wanted: string | null } {
  const q = new URLSearchParams(location.hash.slice(1))
  const [lat, lon] = (q.get('p') ?? '').split(',').map(Number)
  const good = lat !== undefined && lon !== undefined && q.get('p') && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  const wanted = q.get('a')
  return {
    place: good ? { lat, lon, name: (q.get('n') ?? 'Точка на карте').slice(0, 60), region: '', country: '', code: q.get('c')?.slice(0, 2) || undefined } : null,
    wanted: activities.some((a) => a.id === wanted) ? wanted : null,
  }
}

const first = fromAddress()
export const place = shallowRef<Place | null>(first.place ?? recall<Place | null>('place', null))
export const wanted = ref(first.wanted ?? recall('wanted', 'run'))
export const current = computed(() => activity(wanted.value))
export const snapshot = shallowRef<Snapshot | null>(null)
export const traces = reactive(new Map<string, Trace>())
export const off = reactive(new Set<Source>())
/** The hour one looks at; null means the best one. */
export const chosen = ref<number | null>(null)
export const saved = ref<Place[]>(recall<Place[]>('places', []))
export const ranks = shallowRef<Rank[]>([])
/** How long the last search took until the first answer, milliseconds. */
export const quick = ref(0)
export const clockNow = ref(Date.now() / 1000)
setInterval(() => (clockNow.value = Date.now() / 1000), 20_000)

let search = 0
let asked = 0
worker.onmessage = ({ data }: MessageEvent<Tell>) => {
  if (data.is === 'trace') traces.set(data.trace.source, data.trace)
  else if (data.is === 'started') search = data.search
  else if (data.is === 'snapshot') {
    if (data.snapshot.search < search) return
    if (!quick.value && data.snapshot.forecast) quick.value = performance.now() - asked
    snapshot.value = data.snapshot
  } else {
    waiting.get(data.id)?.(data)
    waiting.delete(data.id)
  }
}

export const today = computed(() => {
  const s = snapshot.value
  return s ? Math.max(0, Math.min(167, Math.floor((clockNow.value - s.hours.at[0]!) / 3600))) : 0
})
export const hour = computed(() => chosen.value ?? snapshot.value?.best[0]?.from ?? today.value)

export function link(): string {
  const p = place.value
  const q = new URLSearchParams(p ? { p: `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`, n: p.name, ...(p.code && { c: p.code }), a: wanted.value } : {})
  return `${location.origin}${location.pathname}#${q}`
}
export function go(p: Place) {
  place.value = p
  snapshot.value = null
  chosen.value = null
  traces.clear()
  quick.value = 0
  asked = performance.now()
  remember('place', p)
  history.replaceState(null, '', link())
  ask({ do: 'look', place: p, wanted: wanted.value })
}
export function want(id: string) {
  wanted.value = id
  chosen.value = null
  remember('wanted', id)
  if (place.value) history.replaceState(null, '', link())
  ask({ do: 'want', wanted: id })
}
export function breakSource(source: Source) {
  const broken = !off.has(source)
  if (broken) off.add(source)
  else off.delete(source)
  ask({ do: 'break', source, off: broken })
}
export const findPlaces = async (text: string) => (await question<Extract<Tell, { is: 'places' }>>((id) => ({ do: 'places', id, text }))).places

const same = (a: Place, b: Place) => Math.abs(a.lat - b.lat) < 0.02 && Math.abs(a.lon - b.lon) < 0.02
export const isSaved = computed(() => !!place.value && saved.value.some((p) => same(p, place.value!)))
export function toggleSaved() {
  const p = place.value
  if (!p) return
  saved.value = isSaved.value ? saved.value.filter((x) => !same(x, p)) : [...saved.value, p].slice(-8)
  remember('places', saved.value)
}
let round = 0
watch([saved, wanted], async () => {
  const mine = ++round
  if (!saved.value.length) return void (ranks.value = [])
  const answer = await question<Extract<Tell, { is: 'compare' }>>((id) => ({ do: 'compare', id, places: saved.value, wanted: wanted.value }))
  if (mine === round) ranks.value = answer.ranks
}, { immediate: true })

/** Nobody is asked where they are: the time zone of the computer is a good guess. */
export async function begin() {
  if (place.value) return go(place.value)
  const city = Intl.DateTimeFormat().resolvedOptions().timeZone?.split('/').at(-1)?.replaceAll('_', ' ')
  const found = city && city !== 'UTC' ? await findPlaces(city) : null
  if (!place.value) go(found?.[0] ?? { name: 'Киев', region: '', country: 'Украина', code: 'UA', zone: 'Europe/Kyiv', lat: 50.45, lon: 30.52 })
}
addEventListener('hashchange', () => {
  const { place: p, wanted: w } = fromAddress()
  if (w && w !== wanted.value) want(w)
  if (p && !(place.value && same(p, place.value))) go(p)
})
