import type { Activity } from './engine/activities'
import { judge } from './engine/score'
import type { Factor, Hours, Weather } from './engine/types'

const n = (v: number, digits = 0) => new Intl.NumberFormat('uk', { maximumFractionDigits: digits }).format(v).replace('-', '−')
export const number = n
const sign = (v: number) => (Math.round(v) > 0 ? '+' : '') + n(Math.round(v))

/** The clock on the wall of the place, whatever the visitor's own zone is. */
export const local = (unix: number, offset: number) => new Date((unix + offset) * 1000)
export const clock = (unix: number, offset: number) => local(unix, offset).toISOString().slice(11, 16)
const day = new Intl.DateTimeFormat('uk', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const short = new Intl.DateTimeFormat('uk', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
export const shortDay = (unix: number, offset: number) => short.format(local(unix, offset))
export function dayName(unix: number, offset: number, now: number): string {
  const days = Math.floor((unix + offset) / 86400) - Math.floor((now + offset) / 86400)
  return days === 0 ? 'сьогодні' : days === 1 ? 'завтра' : day.format(local(unix, offset))
}
export const span = (hours: Hours, from: number, to: number) => `${clock(hours.at[from]!, hours.offset)}–${clock(hours.at[from]! + (to - from) * 3600, hours.offset)}`
export const side = (azimuth: number) => ['на півночі', 'на північному сході', 'на сході', 'на південному сході', 'на півдні', 'на південному заході', 'на заході', 'на північному заході'][Math.round(azimuth / 45) % 8]!

/** What a factor is like, in the words of a person. */
export const say: Record<Factor, (v: number) => string> = {
  feels: (v) => `відчувається як ${sign(v)}°`, temp: (v) => `${sign(v)}°`,
  rain: (v) => (v < 0.05 ? 'сухо' : v < 0.5 ? 'мряка' : v < 2.5 ? `дощ або сніг, ${n(v, 1)} мм` : `злива, ${n(v, 1)} мм`),
  chance: (v) => `імовірність опадів ${n(v)}%`,
  wind: (v) => (v < 1 ? 'майже немає вітру' : `вітер ${n(v)} м/с`), gust: (v) => `пориви ${n(v)} м/с`,
  cloud: (v) => (v < 15 ? 'ясно' : v < 60 ? `хмари, ${n(v)}% неба` : v < 90 ? 'хмарно' : 'усе небо в хмарах'),
  sight: (v) => (v < 1 ? 'туман' : `видно на ${n(v)} км`), uv: (v) => `сонце пече на ${n(v)} з 11`, damp: (v) => `вологість ${n(v)}%`,
  storm: (v) => (v ? 'гроза' : 'грози немає'), snow: (v) => (v > 0.01 ? `сніг, ${n(v, 1)} см за годину` : 'снігу немає'),
  air: (v) => (v < 25 ? 'чисте повітря' : v < 60 ? 'повітря так собі' : 'брудне повітря'), pollen: (v) => (v < 10 ? 'пилку мало' : 'багато пилку'),
  wave: (v) => `хвиля ${n(v, 1)} м`, water: (v) => `вода ${sign(v)}°`, magnet: (v) => (v < 4 ? 'магнітне поле спокійне' : `магнітна буря, Kp ${n(v, 1)}`),
  sun: (v) => (v > 0 ? `сонце на висоті ${n(v)}°` : v > -7 ? 'сутінки' : 'темно'), dark: (v) => (v < 0.15 ? 'місяць не заважає' : 'світить місяць'), hour: () => 'незручна година',
}

export interface Reason { factor: Factor; text: string; loss: number }
/** Why the hour is as good as it is: what spoils it most comes first. */
export function reasons(a: Activity, weather: Weather, i: number): Reason[] {
  return a.rules.flatMap((rule) => {
    const v = weather[rule.factor]?.[i]
    return v == null ? [] : [{ factor: rule.factor, text: say[rule.factor](v), loss: 1 - judge(rule, v) }]
  }).sort((x, y) => y.loss - x.loss)
}

/** A calendar file with one event. */
export function calendar(title: string, place: string, from: number, to: number, url: string): string {
  const stamp = (t: number) => new Date(t * 1000).toISOString().replace(/[-:]|\.\d+/g, '')
  const safe = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//okno//UK', 'BEGIN:VEVENT', `UID:${from}-${encodeURIComponent(place)}@okno`, `DTSTAMP:${stamp(Date.now() / 1000)}`, `DTSTART:${stamp(from)}`, `DTEND:${stamp(to)}`,
    `SUMMARY:${safe(title)}`, `LOCATION:${safe(place)}`, `URL:${url}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
}
