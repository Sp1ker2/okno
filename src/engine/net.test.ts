import { beforeEach, expect, test } from 'vitest'
import { Net, type Saved, type Store, type Trace, type World } from './net'

const limits = { ttl: 60, keep: 3600, timeout: 1000 }
let clock = 0
let saved: Map<string, Saved>
let traces: Trace[]
let asked: number
beforeEach(() => { clock = 1_000_000; saved = new Map(); traces = []; asked = 0 })

/** A world without waiting: sleeping moves the clock. */
function make(answer: (n: number) => Promise<Response> | Response) {
  const world: World = {
    fetch: async () => answer(++asked), now: () => clock, sleep: async (ms) => { clock += ms }, random: () => 0.5,
  }
  const store: Store = { get: async (k) => saved.get(k), put: async (k, v) => void saved.set(k, v) }
  return new Net(store, (t) => traces.push(t), world)
}
const ok = (data: unknown) => new Response(JSON.stringify(data))
const last = () => traces.at(-1)!.state

test('an answer is kept and not asked again while it is fresh', async () => {
  const net = make((n) => ok(n))
  expect(await net.get('a', 'u', limits)).toBe(1)
  expect(await net.get('a', 'u', limits)).toBe(1)
  expect(asked).toBe(1)
  expect(last()).toBe('cached')
})

test('an old answer comes at once, the new one follows', async () => {
  const net = make((n) => ok(n))
  await net.get('a', 'u', limits)
  clock += 120_000
  const newer = new Promise((done) => void net.get('a', 'u', limits, done).then((old) => expect(old).toBe(1)))
  expect(await newer).toBe(2)
})

test('two equal requests are one', async () => {
  const net = make(() => ok('x'))
  await Promise.all([net.get('a', 'u', limits), net.get('b', 'u', limits)])
  expect(asked).toBe(1)
})

test('a stumble is repeated, a refusal is not', async () => {
  const net = make((n) => (n < 3 ? new Response('', { status: 503 }) : ok('at last')))
  expect(await net.get('a', 'u', limits)).toBe('at last')
  expect(traces.at(-1)!.tries).toBe(3)
  asked = 0
  await expect(make(() => new Response('', { status: 404 })).get('a', 'v', limits)).rejects.toThrow('404')
  expect(asked).toBe(1)
})

test('the pause a service asks for is respected', async () => {
  const net = make((n) => (n === 1 ? new Response('', { status: 429, headers: { 'Retry-After': '4' } }) : ok(1)))
  const before = clock
  await net.get('a', 'u', limits)
  expect(clock - before).toBeGreaterThanOrEqual(4000)
})

test('a service that is down is left alone, then tried again', async () => {
  let down = true
  const net = make(() => (down ? new Response('', { status: 500 }) : ok('up')))
  await expect(net.get('a', 'u', limits)).rejects.toThrow()
  asked = 0
  await expect(net.get('a', 'u2', limits)).rejects.toThrow('відпочиває')
  expect(asked).toBe(0)
  down = false
  clock += 61_000
  expect(await net.get('a', 'u2', limits)).toBe('up')
})

test('when everything fails, yesterday is better than nothing', async () => {
  let down = false
  const net = make(() => (down ? Promise.reject(new TypeError('offline')) : ok('yesterday')))
  await net.get('a', 'u', limits)
  down = true
  clock += 1000_000
  expect(await net.get('a', 'u', limits)).toBe('yesterday')
  clock += 3600_000
  await expect(net.get('a', 'u', limits)).rejects.toThrow()
})

test('a silent service is cut off', async () => {
  const net = make(() => new Promise<Response>(() => {}))
  await expect(net.get('a', 'u', { ...limits, timeout: 20 })).rejects.toThrow('не відповів')
})

test('a service switched off by hand is not asked', async () => {
  const net = make(() => ok(1))
  net.off.add('a')
  await expect(net.get('a', 'u', limits)).rejects.toThrow('вимкнено')
  expect(asked).toBe(0)
})
