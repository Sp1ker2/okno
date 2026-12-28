import { expect, test } from 'vitest'
import { activities, activity } from './activities'
import { judge, scoreHour, windows } from './score'
import type { Weather } from './types'

const fine: Weather = {
  feels: [14], temp: [15], rain: [0], chance: [0], wind: [3], gust: [5], cloud: [30], sight: [30], uv: [3], damp: [50], storm: [0], snow: [0], air: [20], pollen: [0], magnet: [2], sun: [30], dark: [0], hour: [12],
}

test('a rule goes down in a straight line and stops at its floor', () => {
  const rule = { factor: 'wind' as const, good: [-Infinity, 4] as [number, number], ok: [-Infinity, 8] as [number, number], floor: 0.2 }
  expect([2, 4, 6, 8, 20].map((v) => Math.round(judge(rule, v) * 100))).toEqual([100, 100, 60, 20, 20])
})

test('a storm is not made up for by warmth', () => {
  const run = activity('run')
  expect(scoreHour(run, fine, 0).score).toBeGreaterThan(90)
  expect(scoreHour(run, { ...fine, storm: [1] }, 0).score).toBe(0)
})

test('without the main thing there is no verdict, without a small one there is', () => {
  const run = activity('run')
  expect(scoreHour(run, { ...fine, feels: [null] }, 0).score).toBeNull()
  const less = scoreHour(run, { ...fine, pollen: [null] }, 0)
  expect(less.score).toBeGreaterThan(90)
  expect(less.known).toBeLessThan(1)
  expect(scoreHour(activity('sea'), fine, 0).score).toBeNull()
})

test('windows: the best first, of the right length, apart from each other', () => {
  const run = activity('run')
  const scores: number[] = Array(72).fill(10)
  scores.splice(30, 2, 95, 95)
  scores.splice(54, 3, 70, 70, 70)
  const best = windows(run, scores, 0)
  expect(best[0]).toMatchObject({ from: 30, to: 32 })
  expect(best[1]).toMatchObject({ from: 54, to: 57 })
  for (const [i, a] of best.entries()) for (const b of best.slice(i + 1)) expect(a.to <= b.from || b.to <= a.from).toBe(true)
  expect(windows(run, Array(24).fill(0), 0)).toEqual([])
  expect(windows(run, Array(24).fill(null), 0)).toEqual([])
})

test('every activity has sane rules', () => {
  for (const a of activities) {
    expect(a.length[0]).toBeLessThanOrEqual(a.length[1])
    for (const r of a.rules) {
      expect(r.ok[0], `${a.id} ${r.factor}`).toBeLessThanOrEqual(r.good[0])
      expect(r.good[0]).toBeLessThanOrEqual(r.good[1])
      expect(r.good[1]).toBeLessThanOrEqual(r.ok[1])
    }
  }
})
