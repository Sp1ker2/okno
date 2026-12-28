import { expect, test } from 'vitest'
import { Finder } from './finder'
import { Net } from './net'
import { feels, readModels, readSpare, week } from './sources'
import type { Place, Snapshot } from './types'

const kyiv: Place = { name: 'Киев', region: '', country: 'Украина', code: 'UA', zone: 'Europe/Kyiv', lat: 50.45, lon: 30.52 }
const now = Date.parse('2026-06-10T09:20:00Z')
const start = Date.parse('2026-06-09T21:00:00Z') / 1000
const time = Array.from({ length: 168 }, (_, i) => start + i * 3600)
const row = (v: number) => time.map(() => v)
const forecast = { utc_offset_seconds: 10800, hourly: {
  time, temperature_2m: row(16), apparent_temperature: row(15), precipitation: row(0), precipitation_probability: row(5), wind_speed_10m: row(2), wind_gusts_10m: row(4), cloud_cover: row(20), visibility: row(30000),
  uv_index: row(3), relative_humidity_2m: row(50), weather_code: row(1), snowfall: row(0),
} }
const met = { properties: { timeseries: time.filter((_, i) => i < 48 || i % 6 === 0).map((t, i) => ({
  time: new Date(t * 1000).toISOString(),
  data: { instant: { details: { air_temperature: 12, wind_speed: 2, cloud_area_fraction: 50, relative_humidity: 60 } }, ...(i < 48 ? { next_1_hours: { details: { precipitation_amount: 0 } } } : { next_6_hours: { details: { precipitation_amount: 6 } } }) },
})) } }

function run(answer: (url: string) => unknown, done: (s: Snapshot) => boolean) {
  return new Promise<Snapshot>((resolve) => {
    const net = new Net({ get: async () => undefined, put: async () => {} }, () => {}, {
      fetch: async (url) => { const a = answer(url); return a === undefined ? new Response('', { status: 404 }) : new Response(JSON.stringify(a)) },
      now: () => now, sleep: async () => {}, random: () => 0,
    })
    new Finder(net, (s) => done(s) && resolve(s), () => now).look(kyiv, 'run')
  })
}

test('the forecast alone is enough for an answer', async () => {
  const s = await run((u) => (u.includes('/v1/forecast') && !u.includes('models') ? forecast : undefined), (x) => x.best.length > 0)
  expect(s.forecast).toBe('main')
  expect(s.hours.at[0]).toBe(start)
  expect(s.best[0]!.from).toBeGreaterThanOrEqual(12) // not in the past: it is 12:20 there
  expect(s.best[0]!.score).toBeGreaterThan(90)
})

test('when the main forecast is down, the spare one answers', async () => {
  const s = await run((u) => (u.includes('met.no') ? met : undefined), (x) => x.best.length > 0)
  expect(s.forecast).toBe('spare')
  expect(s.weather.temp![0]).toBe(12)
  expect(s.weather.temp![100]).toBeCloseTo(12) // between the six-hour points
  expect(s.weather.rain![100]).toBeCloseTo(1) // six millimetres in six hours
})

test('strange answers do not break anything', async () => {
  for (const strange of [null, [], {}, 'x', { hourly: {} }, { features: null }]) {
    const s = await run(() => strange, () => true)
    expect(s.best).toEqual([])
  }
})

test('models that agree are trusted more', () => {
  const hours = week(now / 1000, 10800)
  const answer = (d: number) => ({ utc_offset_seconds: 10800, hourly: { time, ...Object.fromEntries(['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'].flatMap((m, i) => [[`temperature_2m_${m}`, row(10 + i * d)], [`precipitation_${m}`, row(i * d * 0.2)]])) } })
  expect(readModels(answer(0), hours)![5]).toBe(1)
  expect(readModels(answer(3), hours)![5]).toBeLessThan(0.6)
})

test('it feels colder in the wind', () => {
  expect(feels(5, 60, 10)).toBeLessThan(feels(5, 60, 1) - 5)
  expect(readSpare({ properties: {} }, week(0, 0))).toBeNull()
})
