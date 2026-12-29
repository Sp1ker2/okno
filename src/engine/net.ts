/**
 * Asks many free services at once and never lets one of them spoil the rest:
 * answers are kept, equal requests are joined, slow ones are cut off, failed
 * ones are repeated, and a service that is down is left alone for a while.
 */
export type State = 'waiting' | 'fresh' | 'cached' | 'stale' | 'failed' | 'off'

export interface Trace {
  source: string
  state: State
  /** Milliseconds since the search began. */
  start: number
  ms: number
  bytes: number
  tries: number
  /** Age of the answer in seconds. */
  age: number
  error: string
}

export interface Saved { at: number; data: unknown; bytes: number }
export interface Store {
  get(key: string): Promise<Saved | undefined>
  put(key: string, value: Saved): Promise<void>
}

export interface Limits {
  /** Seconds while an answer is as good as new. */
  ttl: number
  /** Seconds while an old answer is still better than nothing. */
  keep: number
  timeout: number
}

export interface World {
  fetch: (url: string, init: { signal: AbortSignal }) => Promise<Response>
  now: () => number
  sleep: (ms: number) => Promise<void>
  random: () => number
}

export const real: World = {
  fetch: (url, init) => fetch(url, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer' }),
  now: () => Date.now(),
  sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  random: Math.random,
}

export class Failed extends Error {
  constructor(message: string, readonly retry = true, readonly wait = 0) { super(message) }
}

const TRIES = 3
const PATIENCE = 3 // failures in a row before a service gets a rest
const REST = 60_000

interface Health { failures: number; until: number }

export class Net {
  readonly off = new Set<string>()
  private readonly running = new Map<string, Promise<Saved>>()
  private readonly health = new Map<string, Health>()

  constructor(
    private readonly store: Store,
    private readonly tell: (trace: Trace) => void,
    private readonly world: World = real,
  ) {}

  private began = 0
  begin(): void { this.began = this.world.now() }

  /** A service that failed several times in a row is not asked until this moment. */
  resting(source: string): boolean { return (this.health.get(source)?.until ?? 0) > this.world.now() }
  forgive(source: string): void { this.health.delete(source) }

  /**
   * Gives the best answer at hand. An old one comes at once, and the new one
   * comes later through `newer`.
   */
  async get(source: string, url: string, limits: Limits, newer?: (data: unknown) => void): Promise<unknown> {
    const start = this.world.now()
    const trace = (state: State, more: Partial<Trace> = {}): void =>
      this.tell({ source, state, start: start - this.began, ms: this.world.now() - start, bytes: 0, tries: 0, age: 0, error: '', ...more })
    trace('waiting')

    const saved = await this.store.get(url).catch(() => undefined)
    const age = saved ? (start - saved.at) / 1000 : Infinity
    if (saved && age < limits.ttl && !this.off.has(source)) {
      trace('cached', { age, bytes: saved.bytes })
      return saved.data
    }
    const usable = saved && age < limits.keep ? saved : undefined
    if (this.off.has(source) || this.resting(source)) {
      const error = this.off.has(source) ? 'вимкнено вами' : 'відпочиває після помилок'
      if (!usable) {
        trace('off', { error })
        throw new Failed(error, false)
      }
      trace('stale', { age, bytes: usable.bytes, error })
      return usable.data
    }

    const work = this.join(source, url, limits)
    const report = work.then(
      ({ saved: s, tries }) => { trace('fresh', { bytes: s.bytes, tries }); return s },
      (e: Failed) => { trace(usable ? 'stale' : 'failed', { error: e.message, tries: TRIES, age: usable ? age : 0 }); throw e },
    )
    if (!usable) return (await report).data
    trace('stale', { age, bytes: usable.bytes })
    report.then((s) => newer?.(s.data), () => {})
    return usable.data
  }

  /** Two parts of the site that need one address share one request. */
  private join(source: string, url: string, limits: Limits): Promise<{ saved: Saved; tries: number }> {
    let tries = 0
    let work = this.running.get(url)
    if (!work) {
      work = this.persist(source, url, limits, () => tries++).finally(() => this.running.delete(url))
      this.running.set(url, work)
    }
    return work.then((saved) => ({ saved, tries }))
  }

  private async persist(source: string, url: string, limits: Limits, count: () => void): Promise<Saved> {
    for (let n = 1; ; n++) {
      count()
      try {
        const saved = await this.once(url, limits.timeout)
        this.health.delete(source)
        void this.store.put(url, saved).catch(() => {})
        return saved
      } catch (e) {
        const problem = e instanceof Failed ? e : new Failed('немає зв’язку')
        const h = this.health.get(source) ?? { failures: 0, until: 0 }
        h.failures++
        if (h.failures >= PATIENCE) h.until = this.world.now() + REST
        this.health.set(source, h)
        if (!problem.retry || n >= TRIES || this.resting(source)) throw problem
        // Not everybody at the same moment: the service may be just waking up.
        await this.world.sleep(Math.max(problem.wait, 300 * 2 ** n * (0.5 + this.world.random() / 2)))
      }
    }
  }

  private async once(url: string, timeout: number): Promise<Saved> {
    const cut = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<never>((_, no) => {
      timer = setTimeout(() => { cut.abort(); no(new Failed(`не відповів за ${timeout / 1000} с`)) }, timeout)
    })
    try {
      return await Promise.race([late, (async () => {
        const response = await this.world.fetch(url, { signal: cut.signal })
        if (!response.ok) {
          const busy = response.status === 429 || response.status >= 500
          const wait = Math.min(5, Number(response.headers.get('Retry-After')) || 0) * 1000
          throw new Failed(response.status === 429 ? 'просить зачекати' : `помилка ${response.status}`, busy, wait)
        }
        const text = await response.text()
        let data: unknown
        try { data = JSON.parse(text) } catch { throw new Failed('незрозуміла відповідь') }
        return { at: this.world.now(), data, bytes: text.length }
      })()])
    } finally {
      clearTimeout(timer)
    }
  }
}

/** Answers survive a reload. Without IndexedDB (a private window) memory is enough. */
export class Memory implements Store {
  private readonly map = new Map<string, Saved>()
  private readonly db: Promise<IDBDatabase | null>

  constructor(name = 'okno') {
    this.db = typeof indexedDB === 'undefined' ? Promise.resolve(null) : new Promise((ok) => {
      const open = indexedDB.open(name, 1)
      open.onupgradeneeded = () => open.result.createObjectStore('answers')
      open.onsuccess = () => ok(open.result)
      open.onerror = open.onblocked = () => ok(null)
    })
  }

  async get(key: string): Promise<Saved | undefined> {
    const here = this.map.get(key)
    if (here) return here
    const db = await this.db
    return db ? wait<Saved | undefined>(db.transaction('answers').objectStore('answers').get(key)) : undefined
  }

  async put(key: string, value: Saved): Promise<void> {
    this.map.set(key, value)
    const db = await this.db
    if (!db) return
    const store = db.transaction('answers', 'readwrite').objectStore('answers')
    await wait(store.put(value, key))
    if (this.map.size % 20 === 0) await sweep(db)
  }
}

function wait<T>(request: IDBRequest): Promise<T> {
  return new Promise((ok, no) => {
    request.onsuccess = () => ok(request.result as T)
    request.onerror = () => no(request.error)
  })
}

/** Throws away what is older than two weeks. */
async function sweep(db: IDBDatabase): Promise<void> {
  const old = Date.now() - 14 * 86400_000
  const store = db.transaction('answers', 'readwrite').objectStore('answers')
  const cursor = store.openCursor()
  cursor.onsuccess = () => {
    const c = cursor.result
    if (!c) return
    if ((c.value as Saved).at < old) c.delete()
    c.continue()
  }
}
