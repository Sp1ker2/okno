import type { Page } from '@playwright/test'

/** A made-up planet: every service answers the same thing every time. */
const start = Math.floor(Date.now() / 86400_000) * 86400
const time = Array.from({ length: 24 * 9 }, (_, i) => start - 86400 + i * 3600)
const row = (f: (hour: number, day: number) => number) => time.map((t) => f(((t % 86400) / 3600 + 2) % 24, Math.floor((t + 7200 - start) / 86400)))
const forecast = (rainy: boolean) => ({ utc_offset_seconds: 7200, hourly: {
  time, temperature_2m: row((h) => (h > 9 && h < 18 ? 14 : 3)), apparent_temperature: row((h) => (h > 9 && h < 18 ? 13 : 1)), precipitation: row((_, d) => (rainy || d === 1 ? 3 : 0)),
  precipitation_probability: row((_, d) => (rainy || d === 1 ? 95 : 0)), wind_speed_10m: row(() => 2), wind_gusts_10m: row(() => 4), cloud_cover: row((_, d) => (d === 1 ? 100 : 20)), visibility: row(() => 30000), uv_index: row(() => 1),
  relative_humidity_2m: row(() => 50), weather_code: row(() => 1), snowfall: row(() => 0),
} })
const met = { properties: { timeseries: time.map((t) => ({ time: new Date(t * 1000).toISOString(), data: { instant: { details: { air_temperature: 12, wind_speed: 2, cloud_area_fraction: 10, relative_humidity: 50 } }, next_1_hours: { details: { precipitation_amount: 0 } } } })) } }
const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

export interface World { down: Set<string>; asked: string[]; delay: number }
export async function world(page: Page): Promise<World> {
  const w: World = { down: new Set(), asked: [], delay: 0 }
  await page.context().route((u) => u.hostname !== 'localhost', async (route) => {
    const url = new URL(route.request().url())
    w.asked.push(url.hostname)
    if (w.delay) await new Promise((ok) => setTimeout(ok, w.delay))
    const answer = (json: unknown) => route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } })
    if (w.down.has(url.hostname) || w.down.has('*')) return route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '' })
    switch (url.hostname) {
      case 'api.open-meteo.com': return answer(url.search.includes('models=') ? { utc_offset_seconds: 7200, hourly: { time } } : forecast(url.search.includes('latitude=60')))
      case 'air-quality-api.open-meteo.com': return answer({ utc_offset_seconds: 7200, hourly: { time, european_aqi: row(() => 20) } })
      case 'marine-api.open-meteo.com': return answer({ utc_offset_seconds: 7200, hourly: { time, wave_height: time.map(() => null) } })
      case 'geocoding-api.open-meteo.com': return answer({ results: [
        { name: 'Одесса', admin1: 'Одесская область', country: 'Украина', country_code: 'UA', latitude: 46.48, longitude: 30.73, timezone: 'Europe/Kyiv' },
        { name: 'Одесса', admin1: 'Техас', country: 'США', country_code: 'US', latitude: 31.85, longitude: -102.37, timezone: 'America/Chicago' }] })
      case 'api.met.no': return answer(met)
      case 'services.swpc.noaa.gov': return answer(time.filter((t) => t % 10800 === 0).map((t) => ({ time_tag: new Date(t * 1000).toISOString().slice(0, 19), kp: 2 })))
      case 'ru.wikipedia.org': return answer({ query: { pages: { 1: { pageid: 1, title: 'Маяк', description: 'маяк у моря', thumbnail: { source: 'https://upload.wikimedia.org/a.png' }, coordinates: [{ dist: 500 }] } } } })
      case 'upload.wikimedia.org': return route.fulfill({ body: picture, contentType: 'image/png' })
      case 'api.citybik.es': return answer({ networks: [{ name: 'Велик', location: { latitude: 46.48, longitude: 30.73 } }] })
      default: return answer([])
    }
  })
  return w
}
export const odesa = '/#p=46.48,30.73&n=Одесса&c=UA&a=run'
