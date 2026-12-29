import type { Limits } from './net'
import type { Factor, Hours, Note, Place, Series, Sight, Weather } from './types'

/** Everything the site asks. All of it is free and needs no key. */
export const sources = {
  forecast: { name: 'Open-Meteo', gives: 'погода на тиждень', host: 'api.open-meteo.com', ttl: 1200, keep: 2 * 86400, timeout: 6000 },
  spare: { name: 'MET Norway', gives: 'запасний прогноз', host: 'api.met.no', ttl: 1800, keep: 2 * 86400, timeout: 6000 },
  models: { name: 'ECMWF, GFS, ICON', gives: 'згода трьох моделей', host: 'api.open-meteo.com', ttl: 3600, keep: 86400, timeout: 7000 },
  air: { name: 'CAMS', gives: 'повітря й пилок', host: 'air-quality-api.open-meteo.com', ttl: 3600, keep: 86400, timeout: 6000 },
  sea: { name: 'Open-Meteo Marine', gives: 'хвилі й вода', host: 'marine-api.open-meteo.com', ttl: 3600, keep: 86400, timeout: 6000 },
  magnet: { name: 'NOAA SWPC', gives: 'магнітні бурі', host: 'services.swpc.noaa.gov', ttl: 3600, keep: 86400, timeout: 6000 },
  station: { name: 'CelesTrak', gives: 'орбіта МКС', host: 'celestrak.org', ttl: 7200, keep: 3 * 86400, timeout: 7000 },
  quakes: { name: 'USGS', gives: 'землетруси', host: 'earthquake.usgs.gov', ttl: 1800, keep: 86400, timeout: 7000 },
  events: { name: 'NASA EONET', gives: 'пожежі та шторми', host: 'eonet.gsfc.nasa.gov', ttl: 7200, keep: 2 * 86400, timeout: 9000 },
  holidays: { name: 'Nager.Date', gives: 'свята', host: 'date.nager.at', ttl: 86400, keep: 30 * 86400, timeout: 6000 },
  bikes: { name: 'CityBikes', gives: 'прокат велосипедів', host: 'api.citybik.es', ttl: 7 * 86400, keep: 30 * 86400, timeout: 8000 },
  sights: { name: 'Вікіпедія', gives: 'місця поруч', host: 'uk.wikipedia.org', ttl: 86400, keep: 30 * 86400, timeout: 6000 },
} satisfies Record<string, Limits & { name: string; gives: string; host: string }>
export type Source = keyof typeof sources
export const sourceIds = Object.keys(sources) as Source[]

/** About a kilometre: enough for the weather, and nobody learns the house. */
const at = (p: Place) => `latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}`
const common = 'timeformat=unixtime&timezone=auto&forecast_days=7'

export function address(source: Source, p: Place, now: Date): string | null {
  const host = `https://${sources[source].host}`
  switch (source) {
    case 'forecast':
      return `${host}/v1/forecast?${at(p)}&hourly=temperature_2m,apparent_temperature,precipitation,precipitation_probability,wind_speed_10m,wind_gusts_10m,cloud_cover,visibility,uv_index,relative_humidity_2m,weather_code,snowfall&wind_speed_unit=ms&${common}`
    case 'models':
      return `${host}/v1/forecast?${at(p)}&hourly=temperature_2m,precipitation,cloud_cover&models=ecmwf_ifs025,gfs_seamless,icon_seamless&${common}`
    case 'spare': return `${host}/weatherapi/locationforecast/2.0/compact?lat=${p.lat.toFixed(2)}&lon=${p.lon.toFixed(2)}`
    case 'air': return `${host}/v1/air-quality?${at(p)}&hourly=european_aqi,alder_pollen,birch_pollen,grass_pollen,ragweed_pollen&${common}`
    case 'sea': return `${host}/v1/marine?${at(p)}&hourly=wave_height,sea_surface_temperature&${common}`
    case 'magnet': return `${host}/products/noaa-planetary-k-index-forecast.json`
    case 'station': return `${host}/NORAD/elements/gp.php?CATNR=25544&FORMAT=JSON`
    case 'quakes': {
      const week = new Date(now.getTime() - 7 * 86400_000).toISOString().slice(0, 10)
      return `${host}/fdsnws/event/1/query?format=geojson&${at(p)}&maxradiuskm=400&minmagnitude=4&orderby=magnitude&limit=3&starttime=${week}`
    }
    case 'events': return `${host}/api/v3/events?status=open&days=14&limit=300`
    case 'holidays': return p.code ? `${host}/api/v3/PublicHolidays/${now.getFullYear()}/${p.code}` : null
    case 'bikes': return `${host}/v2/networks?fields=name,location`
    case 'sights':
      return `${host}/w/api.php?action=query&generator=geosearch&ggscoord=${p.lat.toFixed(2)}%7C${p.lon.toFixed(2)}&ggsradius=9000&ggslimit=40&prop=pageimages%7Cdescription%7Ccoordinates&colimit=40&codistancefrompoint=${p.lat.toFixed(2)}%7C${p.lon.toFixed(2)}&piprop=thumbnail&pilimit=40&pithumbsize=330&format=json&origin=*`
  }
}

type Hourly = { utc_offset_seconds: number; hourly: Record<string, Series> & { time: number[] } }
const isHourly = (d: unknown): d is Hourly => Array.isArray((d as Hourly | null)?.hourly?.time)

/** Hours of the week from the local midnight. */
export function week(now: number, offset: number): Hours {
  const start = Math.floor((now + offset) / 86400) * 86400 - offset
  return { at: Array.from({ length: 168 }, (_, i) => start + i * 3600), offset }
}

/** The clock of a place, when no answer has told it yet. */
export function guessOffset(p: Place, now: number): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: p.zone, timeZoneName: 'longOffset' }).formatToParts(now * 1000)
    const m = /GMT([+-])(\d\d):(\d\d)/.exec(parts.find((x) => x.type === 'timeZoneName')?.value ?? '')
    if (p.zone) return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3]) * 60) : 0
  } catch {
    // An unknown zone.
  }
  return Math.round(p.lon / 15) * 3600
}

/** Puts a row of an answer onto the hours of the site. */
function onto(hours: Hours, time: number[], row: Series | undefined, k = 1): Series {
  const known = new Map(time.map((t, i) => [Math.round(t / 3600), row?.[i] ?? null]))
  return hours.at.map((t) => {
    const v = known.get(Math.round(t / 3600))
    return typeof v === 'number' && Number.isFinite(v) ? v * k : null
  })
}

export const offsetOf = (data: unknown): number | null => (isHourly(data) ? data.utc_offset_seconds : null)

export function readForecast(data: unknown, hours: Hours): Weather | null {
  if (!isHourly(data)) return null
  const h = data.hourly
  const get = (name: string, k?: number) => onto(hours, h.time, h[name], k)
  return {
    temp: get('temperature_2m'), feels: get('apparent_temperature'), rain: get('precipitation'), chance: get('precipitation_probability'),
    wind: get('wind_speed_10m'), gust: get('wind_gusts_10m'), cloud: get('cloud_cover'), sight: get('visibility', 0.001), uv: get('uv_index'),
    damp: get('relative_humidity_2m'), snow: get('snowfall'), storm: get('weather_code').map((c) => (c === null ? null : c >= 95 ? 1 : 0)),
  }
}

/** The way a person feels it, by Steadman: wind cools, damp air warms. */
export function feels(temp: number, damp: number, wind: number): number {
  const steam = (damp / 100) * 6.105 * Math.exp((17.27 * temp) / (237.7 + temp))
  return temp + 0.33 * steam - 0.7 * wind - 4
}

type Met = { properties: { timeseries: { time: string; data: {
  instant: { details: Record<string, number> }
  next_1_hours?: { details: Record<string, number> }; next_6_hours?: { details: Record<string, number> }
} }[] } }

/** Later days come every six hours there: in between there is a straight line. */
export function readSpare(data: unknown, hours: Hours): Weather | null {
  const list = (data as Met | null)?.properties?.timeseries
  if (!Array.isArray(list) || !list.length) return null
  const times = list.map((x) => Date.parse(x.time) / 1000)
  const line = (value: (d: Met['properties']['timeseries'][number]['data']) => number | undefined): Series =>
    hours.at.map((t) => {
      const j = times.findIndex((x) => x >= t)
      if (j < 0) return null
      const b = value(list[j]!.data)
      if (times[j] === t || j === 0) return times[j] === t ? (b ?? null) : null
      const a = value(list[j - 1]!.data)
      const [t1, t2] = [times[j - 1]!, times[j]!]
      return a === undefined || b === undefined || t2 - t1 > 6 * 3600 ? null : a + ((b - a) * (t - t1)) / (t2 - t1)
    })
  const now = (name: string) => line((d) => d.instant.details[name])
  const [temp, wind, damp] = [now('air_temperature'), now('wind_speed'), now('relative_humidity')]
  const rain = line((d) => {
    const six = d.next_6_hours?.details['precipitation_amount']
    return d.next_1_hours?.details['precipitation_amount'] ?? (six === undefined ? undefined : six / 6)
  })
  return {
    temp, wind, damp, rain, cloud: now('cloud_area_fraction'),
    feels: temp.map((t, i) => (t === null || damp[i] == null || wind[i] == null ? null : feels(t, damp[i]!, wind[i]!))),
    snow: rain.map((r, i) => (r === null || temp[i] == null ? null : temp[i]! < 0.5 ? r * 0.8 : 0)),
  }
}

export function readAir(data: unknown, hours: Hours): Weather | null {
  if (!isHourly(data)) return null
  const h = data.hourly
  const plants = ['alder_pollen', 'birch_pollen', 'grass_pollen', 'ragweed_pollen'].map((n) => onto(hours, h.time, h[n]))
  return {
    air: onto(hours, h.time, h['european_aqi']),
    pollen: hours.at.map((_, i) => {
      const known = plants.map((p) => p[i]).filter((v) => v != null)
      return known.length ? Math.max(...known) : null
    }),
  }
}

export function readSea(data: unknown, hours: Hours): Weather | null {
  if (!isHourly(data)) return null
  return { wave: onto(hours, data.hourly.time, data.hourly['wave_height']), water: onto(hours, data.hourly.time, data.hourly['sea_surface_temperature']) }
}

/** One number stands for three hours. */
export function readMagnet(data: unknown, hours: Hours): Weather | null {
  if (!Array.isArray(data)) return null
  const known = new Map((data as { time_tag: string; kp: number | string }[]).map((x) => [Date.parse(x.time_tag + 'Z') / 1000, Number(x.kp)]))
  return { magnet: hours.at.map((t) => known.get(Math.floor(t / 10800) * 10800) ?? null) }
}

/** How well three independent models agree about every hour, 0…1. */
export function readModels(data: unknown, hours: Hours): Series | null {
  if (!isHourly(data)) return null
  const rows = (name: string) => ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'].map((m) => onto(hours, data.hourly.time, data.hourly[`${name}_${m}`]))
  const [temp, rain, cloud] = [rows('temperature_2m'), rows('precipitation'), rows('cloud_cover')]
  const spread = (list: Series[], i: number) => {
    const known = list.map((r) => r[i]).filter((v) => v != null)
    return known.length < 2 ? null : Math.max(...known) - Math.min(...known)
  }
  return hours.at.map((_, i) => {
    const [t, r, c] = [spread(temp, i), spread(rain, i), spread(cloud, i)]
    if (t === null) return null
    return 1 - Math.min(1, 0.45 * Math.min(1, t / 7) + 0.4 * Math.min(1, (r ?? 0) / 1.5) + 0.25 * Math.min(1, (c ?? 0) / 90))
  })
}

const RAD = Math.PI / 180
export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(a))
}

const magnitude = new Intl.NumberFormat('uk', { maximumFractionDigits: 1 })

export function readQuakes(data: unknown): Note[] {
  const list = (data as { features?: { properties: { mag: number; place: string; time: number } }[] } | null)?.features ?? []
  const q = list[0]?.properties
  if (!q) return []
  const day = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'long' }).format(q.time)
  return [{ kind: 'quake', text: `${day} у межах 400 км був землетрус силою ${magnitude.format(q.mag)}` }]
}

const eventNames: Record<string, string> = { wildfires: 'Пожежа', severeStorms: 'Шторм', volcanoes: 'Виверження вулкана', floods: 'Повінь', dustHaze: 'Пилова буря' }
export function readEvents(data: unknown, p: Place): Note[] {
  type Event = { categories: { id: string }[]; geometry: { type: string; coordinates: number[] }[] }
  const near = ((data as { events?: Event[] } | null)?.events ?? []).flatMap((e) => {
    const last = e.geometry.at(-1)
    const name = eventNames[e.categories[0]?.id ?? '']
    if (!name || last?.type !== 'Point') return []
    const far = distance(p.lat, p.lon, last.coordinates[1]!, last.coordinates[0]!)
    return far < 300 ? [{ name, far }] : []
  }).sort((a, b) => a.far - b.far)
  const e = near[0]
  return e ? [{ kind: 'fire', text: `${e.name} за ${Math.round(e.far)} км звідси, за даними супутників` }] : []
}

export function readHolidays(data: unknown, hours: Hours): Note[] {
  if (!Array.isArray(data)) return []
  const days = new Map((data as { date: string; localName: string }[]).map((h) => [h.date, h.localName]))
  return Array.from({ length: 7 }, (_, day) => {
    const name = days.get(new Date((hours.at[day * 24]! + hours.offset) * 1000).toISOString().slice(0, 10))
    return name ? [{ kind: 'holiday' as const, text: name, day }] : []
  }).flat()
}

export function readBikes(data: unknown, p: Place): Note[] {
  type Network = { name: string; location: { latitude: number; longitude: number } }
  const near = ((data as { networks?: Network[] } | null)?.networks ?? [])
    .map((n) => ({ name: n.name, far: distance(p.lat, p.lon, n.location.latitude, n.location.longitude) }))
    .filter((n) => n.far < 15).sort((a, b) => a.far - b.far)[0]
  return near ? [{ kind: 'bikes', text: `Велосипед можна взяти напрокат: ${near.name}` }] : []
}

export function readSights(data: unknown): Sight[] {
  type Page = { pageid: number; title: string; description?: string; thumbnail?: { source: string }; coordinates?: { dist: number }[] }
  return Object.values((data as { query?: { pages?: Record<string, Page> } } | null)?.query?.pages ?? {})
    .filter((x) => x.thumbnail?.source.startsWith('https://'))
    .map((x) => ({ title: x.title, about: x.description ?? '', image: x.thumbnail!.source, url: `https://uk.wikipedia.org/?curid=${x.pageid}`, far: x.coordinates?.[0]?.dist ?? 0 }))
    .sort((a, b) => a.far - b.far).slice(0, 6)
}

export function readPlaces(data: unknown): Place[] {
  type Row = { name: string; admin1?: string; country?: string; country_code?: string; latitude: number; longitude: number; timezone?: string }
  return ((data as { results?: Row[] } | null)?.results ?? []).map((r) => ({
    name: r.name, region: r.admin1 && r.admin1 !== r.name ? r.admin1.replace(' Область', ' область') : '', country: r.country ?? '', code: r.country_code, zone: r.timezone, lat: r.latitude, lon: r.longitude,
  }))
}
export const searchPlaces = (text: string) => `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(text)}&count=6&language=uk`
export const factorOf = (w: Weather, f: Factor, i: number): number | null => w[f]?.[i] ?? null
