import type { OMMJsonObject } from 'satellite.js'
import { activity } from './activities'
import type { Net } from './net'
import { scoreHour, windows } from './score'
import { moon, sun } from './sky'
import {
  address, guessOffset, offsetOf, readAir, readBikes, readEvents, readForecast, readHolidays, readMagnet, readModels, readQuakes, readSea, readSights, readSpare, sourceIds, sources, week, type Source,
} from './sources'
import { passes } from './station'
import type { Note, Pass, Place, Rank, Snapshot, Weather } from './types'

/** How long to wait for the main forecast before asking the spare one too. */
const HEDGE = 1500

/** Collects the answers about one place and tells what follows from them, better and better. */
export class Finder {
  private search = 0
  private place: Place | null = null
  private wanted = 'run'
  private raw = new Map<Source, unknown>()
  private orbit: Pass[] | null = null
  private queued = false

  constructor(private readonly net: Net, private readonly show: (s: Snapshot) => void, private readonly now: () => number = Date.now) {}

  look(place: Place, wanted: string): number {
    this.search++
    this.place = place
    this.wanted = wanted
    this.raw.clear()
    this.orbit = null
    this.net.begin()
    for (const s of sourceIds) if (s !== 'spare') void this.ask(s)
    const mine = this.search
    setTimeout(() => { if (mine === this.search && !this.raw.has('forecast')) void this.ask('spare') }, HEDGE)
    return this.search
  }

  want(id: string): void {
    this.wanted = id
    this.later()
  }

  async ask(source: Source): Promise<void> {
    const mine = this.search
    const url = this.place && address(source, this.place, new Date(this.now()))
    if (!url) return
    const accept = (data: unknown) => {
      if (mine !== this.search) return // an answer about the place before
      this.raw.set(source, data)
      if (source === 'station') this.orbit = null
      this.later()
    }
    try {
      accept(await this.net.get(source, url, sources[source], accept))
    } catch {
      if (mine !== this.search) return
      if (this.raw.delete(source)) this.later()
      if (source === 'forecast') await this.ask('spare')
    }
  }

  /** Ten answers in one moment make one calculation. */
  private later(): void {
    if (this.queued) return
    this.queued = true
    setTimeout(() => {
      this.queued = false
      if (this.place) this.show(this.result(this.place))
    }, 12)
  }

  private result(place: Place): Snapshot {
    const began = performance.now()
    const now = this.now() / 1000
    const main = this.raw.get('forecast')
    const hours = week(now, offsetOf(main) ?? offsetOf(this.raw.get('air')) ?? guessOffset(place, now))
    const first = readForecast(main, hours)
    const second = first ? null : readSpare(this.raw.get('spare'), hours)
    const weather: Weather = {
      ...sky(place, hours.at, hours.offset), ...(first ?? second), ...readAir(this.raw.get('air'), hours), ...readSea(this.raw.get('sea'), hours), ...readMagnet(this.raw.get('magnet'), hours),
    }
    const a = activity(this.wanted)
    const judged = hours.at.map((_, i) => scoreHour(a, weather, i))
    const scores = judged.map((j) => j.score)
    const agree = readModels(this.raw.get('models'), hours)
    const today = Math.max(0, Math.floor((now - hours.at[0]!) / 3600))
    // The further the day, the less any forecast knows.
    const trust = judged.map((j, i) => j.known * (agree?.[i] ?? 0.7) * (1 - Math.max(0, i - today) / 480))

    const orbit = this.raw.get('station')
    if (!this.orbit && Array.isArray(orbit) && orbit[0]) {
      try { this.orbit = passes(orbit[0] as OMMJsonObject, place.lat, place.lon, now) } catch { this.orbit = [] }
    }
    const notes: Note[] = [
      ...readEvents(this.raw.get('events'), place), ...readQuakes(this.raw.get('quakes')), ...readHolidays(this.raw.get('holidays'), hours), ...readBikes(this.raw.get('bikes'), place),
    ]
    return {
      search: this.search, place, hours, weather, scores, trust, best: windows(a, scores, today), passes: this.orbit ?? [], notes,
      sights: readSights(this.raw.get('sights')), forecast: first ? 'main' : second ? 'spare' : null, took: performance.now() - began,
    }
  }

  /** The best window of every place, the best place first. */
  async compare(places: Place[], wanted: string): Promise<Rank[]> {
    const a = activity(wanted)
    const all = await Promise.all(places.map(async (place): Promise<Rank | null> => {
      try {
        const now = this.now() / 1000
        const data = await this.net.get('forecast', address('forecast', place, new Date(this.now()))!, sources.forecast)
        const hours = week(now, offsetOf(data) ?? 0)
        const weather = { ...sky(place, hours.at, hours.offset), ...readForecast(data, hours) }
        const best = windows(a, hours.at.map((_, i) => scoreHour(a, weather, i).score), Math.max(0, Math.floor((now - hours.at[0]!) / 3600)), 1)[0]
        return best ? { place, offset: hours.offset, best: { ...best, from: hours.at[best.from]!, to: hours.at[best.to - 1]! + 3600 } } : null
      } catch {
        return null
      }
    }))
    return all.filter((r) => r !== null).sort((x, y) => y.best.score - x.best.score)
  }
}

/** What needs no service at all: the sun, the moon and the clock. */
function sky(place: Place, at: number[], offset: number): Weather {
  const middle = at.map((t) => t + 1800)
  return {
    sun: middle.map((t) => sun(t, place.lat, place.lon).altitude),
    dark: middle.map((t) => { const m = moon(t, place.lat, place.lon); return m.light * Math.min(1, Math.max(0, m.altitude / 15)) }),
    hour: at.map((t) => ((t + offset) / 3600) % 24),
  }
}
