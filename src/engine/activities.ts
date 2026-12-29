import type { Factor } from './types'

/**
 * How a factor spoils the fun: inside `good` it does not, outside of `ok` the
 * score falls to `floor`, in between it goes down in a straight line.
 */
export interface Rule { factor: Factor; ok: [number, number]; good: [number, number]; floor: number }
export interface Activity {
  id: string
  name: string
  /** "The best time for …" */
  goal: string
  /** Hours: the shortest and the longest window. */
  length: [number, number]
  rules: Rule[]
}

const INF = Infinity
/** Less is better. */
const below = (factor: Factor, good: number, ok: number, floor = 0): Rule => ({ factor, good: [-INF, good], ok: [-INF, ok], floor })
const above = (factor: Factor, ok: number, good: number, floor = 0): Rule => ({ factor, good: [good, INF], ok: [ok, INF], floor })
const range = (factor: Factor, a: number, b: number, c: number, d: number, floor = 0): Rule => ({ factor, ok: [a, d], good: [b, c], floor })

const dry = [below('rain', 0.05, 1.2), below('chance', 15, 90, 0.35), below('storm', 0, 1)]
const daylight = above('sun', -7, 2)

export const activities: Activity[] = [
  { id: 'run', name: 'Пробіжка', goal: 'пробіжки', length: [1, 3], rules: [
    range('feels', -14, 5, 17, 32), below('rain', 0.1, 2.5), below('chance', 30, 100, 0.5), below('storm', 0, 1), below('wind', 5, 14, 0.1),
    below('air', 40, 110), below('pollen', 30, 250, 0.4), below('uv', 5, 10, 0.4), below('damp', 80, 100, 0.7), below('snow', 0.01, 0.15, 0.3),
    above('sun', -9, 0, 0.55), range('hour', 4, 7, 21, 24, 0.05)] },
  { id: 'bike', name: 'Велосипед', goal: 'поїздки велосипедом', length: [2, 5], rules: [
    range('feels', -4, 12, 25, 36), ...dry, below('wind', 4, 11), below('gust', 8, 17), below('air', 50, 120), below('uv', 6, 11, 0.5),
    below('snow', 0, 0.03), daylight, range('hour', 5, 8, 20, 23, 0.1)] },
  { id: 'picnic', name: 'Пікнік', goal: 'пікніка', length: [2, 5], rules: [
    range('feels', 9, 18, 26, 35), ...dry, below('wind', 4, 10), below('cloud', 50, 100, 0.5), below('uv', 6, 10, 0.4), below('air', 50, 130, 0.2),
    below('pollen', 50, 300, 0.4), below('snow', 0, 0.01), daylight, range('hour', 9, 11, 20, 23, 0.1)] },
  { id: 'sunset', name: 'Захід сонця', goal: 'фото на заході сонця', length: [1, 2], rules: [
    range('sun', -7, -3, 7, 13), range('cloud', -60, 15, 60, 100), below('rain', 0.1, 1.5), below('storm', 0, 1, 0.3), above('sight', 3, 15, 0.1),
    below('wind', 8, 18, 0.3), below('damp', 88, 100, 0.6), range('hour', 11, 14, 24, 25)] },
  { id: 'stars', name: 'Зорі', goal: 'спостереження за зорями', length: [1, 5], rules: [
    below('sun', -13, -7), below('cloud', 12, 75), below('dark', 0.12, 0.95, 0.25), below('rain', 0, 0.3), above('sight', 4, 18, 0.2),
    below('damp', 82, 100, 0.5), below('wind', 6, 15, 0.3), above('feels', -28, -6, 0.3)] },
  { id: 'drone', name: 'Дрон', goal: 'польоту дрона', length: [1, 4], rules: [
    below('wind', 4, 9), below('gust', 7, 12), below('rain', 0, 0.2), below('chance', 15, 80, 0.3), below('storm', 0, 1), above('sight', 2, 8),
    range('temp', -12, 5, 32, 42), below('magnet', 4, 7, 0.1), below('damp', 90, 100, 0.6), above('sun', -4, 3)] },
  { id: 'sea', name: 'Море', goal: 'купання', length: [2, 5], rules: [
    range('water', 15, 22, 31, 36), below('wave', 0.7, 2), range('feels', 17, 24, 32, 41), ...dry, below('wind', 6, 13), below('uv', 6, 12, 0.3),
    above('sun', 0, 12)] },
  { id: 'laundry', name: 'Прання', goal: 'сушіння білизни надворі', length: [3, 7], rules: [
    range('temp', -2, 14, 60, 70), below('damp', 55, 97), below('rain', 0, 0.2), below('chance', 10, 60), range('wind', -1, 2, 9, 16, 0.4),
    below('cloud', 60, 140, 0.6), below('air', 60, 150, 0.2), above('sun', -8, 5, 0.3)] },
  { id: 'air', name: 'Провітрити', goal: 'того, щоб відчинити вікна', length: [1, 3], rules: [
    range('temp', -22, 12, 24, 36, 0.05), below('air', 25, 90), below('pollen', 10, 120, 0.1), below('wind', 7, 16, 0.2), below('rain', 0.3, 4, 0.2),
    below('damp', 75, 100, 0.6), range('hour', 5, 7, 23, 25, 0.2)] },
]

export const activity = (id: string): Activity => activities.find((a) => a.id === id) ?? activities[0]!
