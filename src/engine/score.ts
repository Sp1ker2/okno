import type { Activity, Rule } from './activities'
import type { Factor, Found, Weather } from './types'

/** From 1, nothing to complain about, down to the floor of the rule. */
export function judge(rule: Rule, value: number): number {
  const [a, d] = rule.ok
  const [b, c] = rule.good
  const s = value < b ? (value <= a ? 0 : (value - a) / (b - a)) : value > c ? (value >= d ? 0 : (d - value) / (d - c)) : 1
  return rule.floor + (1 - rule.floor) * s
}

/** Without these there is nothing to say about an activity. */
const vital = new Set<Factor>(['feels', 'temp', 'wind', 'cloud', 'water', 'rain'])

export interface Judged { score: number | null; known: number }

/**
 * Multiplies what every factor leaves: a storm is not made up for by warmth.
 * An unknown factor does not count, but it is told about.
 */
export function scoreHour(a: Activity, weather: Weather, i: number): Judged {
  let score = 1
  let known = 0
  let blind = false
  for (const rule of a.rules) {
    const value = weather[rule.factor]?.[i]
    if (value === null || value === undefined) {
      blind ||= vital.has(rule.factor)
      continue
    }
    known++
    score *= judge(rule, value)
  }
  return { score: blind ? null : 100 * score, known: known / a.rules.length }
}

/**
 * The best windows, which do not cross each other: first the best one, then the
 * best of the rest. A longer one wins if it is nearly as good, a sooner one too.
 */
export function windows(a: Activity, scores: (number | null)[], from: number, count = 3): Found[] {
  const [short, long] = a.length
  const all: (Found & { value: number })[] = []
  for (let i = from; i < scores.length; i++) {
    let sum = 0
    let low = Infinity
    for (let n = 1; n <= long && i + n <= scores.length; n++) {
      const s = scores[i + n - 1]
      if (s === null || s === undefined) break
      sum += s
      low = Math.min(low, s)
      if (n >= short) all.push({ from: i, to: i + n, score: sum / n, value: (sum / n) * 0.5 + low * 0.5 + n * 1.2 - (i - from) * 0.03 })
    }
  }
  all.sort((x, y) => y.value - x.value)
  const best: Found[] = []
  for (const w of all) {
    if (best.length === count) break
    // Not the evening next to the same evening: at least six hours apart.
    if (w.score >= 1 && best.every((b) => w.to + 6 <= b.from || b.to + 6 <= w.from)) best.push({ from: w.from, to: w.to, score: w.score })
  }
  return best
}

export const word = (score: number) => (score >= 80 ? 'отлично' : score >= 60 ? 'хорошо' : score >= 40 ? 'терпимо' : score >= 20 ? 'плохо' : 'не стоит')
