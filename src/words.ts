import type { Activity } from './engine/activities'
import { judge } from './engine/score'
import type { Factor, Hours, Weather } from './engine/types'

const n = (v: number, digits = 0) => new Intl.NumberFormat('ru', { maximumFractionDigits: digits }).format(v).replace('-', '−')
export const number = n
const sign = (v: number) => (Math.round(v) > 0 ? '+' : '') + n(Math.round(v))

/** The clock on the wall of the place, whatever the visitor's own zone is. */
export const local = (unix: number, offset: number) => new Date((unix + offset) * 1000)
export const clock = (unix: number, offset: number) => local(unix, offset).toISOString().slice(11, 16)
const day = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const short = new Intl.DateTimeFormat('ru', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
export const shortDay = (unix: number, offset: number) => short.format(local(unix, offset))
export function dayName(unix: number, offset: number, now: number): string {
  const days = Math.floor((unix + offset) / 86400) - Math.floor((now + offset) / 86400)
  return days === 0 ? 'сегодня' : days === 1 ? 'завтра' : day.format(local(unix, offset))
}
export const span = (hours: Hours, from: number, to: number) => `${clock(hours.at[from]!, hours.offset)}–${clock(hours.at[from]! + (to - from) * 3600, hours.offset)}`
export const side = (azimuth: number) => ['на севере', 'на северо-востоке', 'на востоке', 'на юго-востоке', 'на юге', 'на юго-западе', 'на западе', 'на северо-западе'][Math.round(azimuth / 45) % 8]!

/** What a factor is like, in the words of a person. */
export const say: Record<Factor, (v: number) => string> = {
  feels: (v) => `ощущается как ${sign(v)}°`, temp: (v) => `${sign(v)}°`,
  rain: (v) => (v < 0.05 ? 'сухо' : v < 0.5 ? 'морось' : v < 2.5 ? `дождь или снег, ${n(v, 1)} мм` : `ливень, ${n(v, 1)} мм`),
  chance: (v) => `вероятность осадков ${n(v)}%`,
  wind: (v) => (v < 1 ? 'почти нет ветра' : `ветер ${n(v)} м/с`), gust: (v) => `порывы ${n(v)} м/с`,
  cloud: (v) => (v < 15 ? 'ясно' : v < 60 ? `облака, ${n(v)}% неба` : v < 90 ? 'облачно' : 'всё небо в облаках'),
  sight: (v) => (v < 1 ? 'туман' : `видно на ${n(v)} км`), uv: (v) => `солнце жжёт на ${n(v)} из 11`, damp: (v) => `влажность ${n(v)}%`,
  storm: (v) => (v ? 'гроза' : 'грозы нет'), snow: (v) => (v > 0.01 ? `снег, ${n(v, 1)} см за час` : 'снега нет'),
  air: (v) => (v < 25 ? 'чистый воздух' : v < 60 ? 'воздух так себе' : 'грязный воздух'), pollen: (v) => (v < 10 ? 'пыльцы мало' : 'много пыльцы'),
  wave: (v) => `волна ${n(v, 1)} м`, water: (v) => `вода ${sign(v)}°`, magnet: (v) => (v < 4 ? 'магнитное поле спокойно' : `магнитная буря, Kp ${n(v, 1)}`),
  sun: (v) => (v > 0 ? `солнце на высоте ${n(v)}°` : v > -7 ? 'сумерки' : 'темно'), dark: (v) => (v < 0.15 ? 'луна не мешает' : 'светит луна'), hour: () => 'неудобный час',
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
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//okno//RU', 'BEGIN:VEVENT', `UID:${from}-${encodeURIComponent(place)}@okno`, `DTSTAMP:${stamp(Date.now() / 1000)}`, `DTSTART:${stamp(from)}`, `DTEND:${stamp(to)}`,
    `SUMMARY:${safe(title)}`, `LOCATION:${safe(place)}`, `URL:${url}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
}
