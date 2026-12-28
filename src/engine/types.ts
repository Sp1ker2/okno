export interface Place { name: string; region: string; country: string; lat: number; lon: number; code?: string; zone?: string }

export const factors = [
  'feels', 'temp', 'rain', 'chance', 'wind', 'gust', 'cloud', 'sight', 'uv', 'damp', 'storm', 'snow',
  'air', 'pollen', 'wave', 'water', 'magnet', 'sun', 'dark', 'hour',
] as const
export type Factor = (typeof factors)[number]
export type Series = (number | null)[]
export type Weather = Partial<Record<Factor, Series>>

/** Hours of a week, the same for all sources. */
export interface Hours {
  /** Unix seconds of every hour. */
  at: number[]
  /** Seconds to add for the clock on the wall of the place. */
  offset: number
}

export interface Pass { from: number; to: number; top: number; azimuth: number }
export interface Note { kind: 'holiday' | 'quake' | 'fire' | 'bikes' | 'iss'; text: string; day?: number }
export interface Sight { title: string; about: string; image: string; url: string; far: number }
export interface Found { from: number; to: number; score: number }

export interface Snapshot {
  search: number
  place: Place
  hours: Hours
  weather: Weather
  /** 0…100 for every hour, null when there is nothing to judge by. */
  scores: (number | null)[]
  /** 0…1 for every hour: how much is known and whether the forecasts agree. */
  trust: number[]
  best: Found[]
  passes: Pass[]
  notes: Note[]
  sights: Sight[]
  /** Which forecast is shown: the main one or the spare one. */
  forecast: 'main' | 'spare' | null
  /** Milliseconds of the last calculation. */
  took: number
}

export interface Rank { place: Place; best: Found; offset: number }
