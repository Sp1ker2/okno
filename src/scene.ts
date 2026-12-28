/** The view from the window: drawn from the numbers of one hour. */
export interface View {
  sun: number; sunAt: number // altitude and azimuth, degrees
  moon: number; moonAt: number; light: number; growing: number
  cloud: number; rain: number; snow: number; storm: number; wind: number; fog: number; aurora: number; cold: number
  south: number // 1 when the noon sun stands in the south
}
export const calmView: View = { sun: 20, sunAt: 150, moon: -20, moonAt: 0, light: 0.5, growing: 1, cloud: 25, rain: 0, snow: 0, storm: 0, wind: 2, fog: 0, aurora: 0, cold: 0, south: 1 }

type RGB = [number, number, number]
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB
const mix = (a: RGB, b: RGB, k: number): RGB => a.map((v, i) => v + (b[i]! - v) * k) as RGB
const css = (c: RGB, a = 1) => `rgb(${c.map(Math.round).join(' ')} / ${a})`
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

/** Sky colours at the top and at the horizon for the height of the sun. */
const skies: [number, RGB, RGB][] = [
  [-18, hex('#070b2b'), hex('#141c4f')], [-9, hex('#101a52'), hex('#4b3f86')], [-3, hex('#33479c'), hex('#ff8d6b')],
  [3, hex('#5f94dd'), hex('#ffc98a')], [12, hex('#4a97ea'), hex('#c6e6fb')], [50, hex('#2f86e6'), hex('#b4defc')],
]
function skyAt(sun: number): [RGB, RGB] {
  const i = skies.findIndex(([h]) => h >= sun)
  if (i === 0) return [skies[0]![1], skies[0]![2]]
  if (i < 0) return [skies.at(-1)![1], skies.at(-1)![2]]
  const [a, b] = [skies[i - 1]!, skies[i]!]
  const k = (sun - a[0]) / (b[0] - a[0])
  return [mix(a[1], b[1], k), mix(a[2], b[2], k)]
}

/** The same "random" numbers every time: the town must not jump. */
function seeded(n: number) {
  return () => {
    n = (n * 1664525 + 1013904223) >>> 0
    return n / 4294967296
  }
}
const random = seeded(7)
const stars = Array.from({ length: 170 }, () => ({ x: random(), y: random() * 0.72, r: 0.5 + random() * 1.1, p: random() * 7 }))
const drops = Array.from({ length: 420 }, () => ({ x: random(), y: random(), z: 0.5 + random() * 0.5, p: random() * 7 }))
const glass = Array.from({ length: 46 }, () => ({ x: random(), y: random(), r: 1 + random() * 2.6, v: random() < 0.3 ? 0.02 + random() * 0.05 : 0 }))
const clouds = Array.from({ length: 13 }, (_, i) => ({ x: random(), y: 0.05 + random() * 0.38, s: 0.5 + random() * 0.8, kind: i % 3, v: 0.5 + random() * 0.6 }))
const houses = Array.from({ length: 17 }, (_, i) => ({
  x: (i + random() * 0.4) / 17, w: 0.045 + random() * 0.03, h: 0.07 + random() * 0.17, roof: random(), hue: Math.floor(random() * 5), lit: Array.from({ length: 24 }, () => random()),
}))
const trees = Array.from({ length: 11 }, () => ({ x: random(), s: 0.6 + random() * 0.7, p: random() * 7 }))
const walls = ['#f2b880', '#e98a6c', '#f6dfae', '#9fb7c9', '#c9a7b8'].map(hex)

export class Scene {
  private readonly g: CanvasRenderingContext2D
  private readonly puffs: HTMLCanvasElement[]
  private view: View = { ...calmView }
  private flash = 0
  private drift = 0

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!
    this.puffs = [3, 11, 29].map(puff)
  }

  /** One picture. The numbers come to the wanted ones little by little. */
  draw(wanted: View, seconds: number, step: number, instantly = false): void {
    const v = this.view
    const k = instantly ? 1 : 1 - Math.exp(-step * 5)
    for (const key of Object.keys(v) as (keyof View)[]) {
      let d = wanted[key] - v[key]
      if (key === 'sunAt' || key === 'moonAt') d = ((d + 540) % 360) - 180 // the short way round
      v[key] += d * k
    }
    const { canvas, g } = this
    const ratio = Math.min(devicePixelRatio || 1, 2)
    const [w, h] = [canvas.clientWidth, canvas.clientHeight]
    if (!w || !h) return
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
    }
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.drift += step * (0.3 + v.wind * 0.35)
    const horizon = h * 0.74
    const grey = clamp((v.cloud - 45) / 55) * 0.75 + clamp(v.rain / 3) * 0.2
    const day = clamp((v.sun + 9) / 15)
    let [top, low] = skyAt(v.sun)
    const dull = mix(hex('#12162e'), hex('#a9b4c2'), day)
    top = mix(top, dull, grey * 0.9)
    low = mix(low, mix(dull, hex('#dfe5ea'), 0.35 * day), grey * 0.85)
    const back = g.createLinearGradient(0, 0, 0, horizon)
    back.addColorStop(0, css(top))
    back.addColorStop(1, css(low))
    g.fillStyle = back
    g.fillRect(0, 0, w, h)

    const night = clamp((-v.sun - 5) / 9)
    if (night > 0.02) this.night(w, h, night * (1 - grey), seconds)
    if (v.aurora > 0.03 && night > 0.1) this.aurora(w, h, v.aurora * night * (1 - grey * 0.8), seconds)
    const spot = (altitude: number, azimuth: number): [number, number] => {
      const facing = v.south > 0.5 ? 180 : 0
      const side = ((azimuth - facing + 540) % 360) - 180
      return [w / 2 + (side / 105) * (w / 2), horizon - (altitude / 72) * horizon * 0.95]
    }
    this.moon(spot(v.moon, v.moonAt), h, clamp((v.moon + 2) / 5) * (0.25 + 0.75 * night) * (1 - grey * 0.8), css(top))
    this.sun(spot(v.sun, v.sunAt), h, clamp((v.sun + 5) / 4) * (1 - grey))
    this.clouds(w, h, day, grey)
    if (v.storm > 0.4 && Math.random() < step * 0.35) this.flash = 1
    if (this.flash > 0.02) {
      g.fillStyle = `rgb(235 240 255 / ${this.flash * 0.6})`
      g.fillRect(0, 0, w, horizon)
      this.flash *= Math.exp(-step * 7)
    }
    this.town(w, h, horizon, day, low, seconds)
    if (v.fog > 0.02) {
      const mist = g.createLinearGradient(0, h * 0.25, 0, h)
      const c = mix(hex('#3a4060'), hex('#eef2f5'), day)
      mist.addColorStop(0, css(c, 0))
      mist.addColorStop(0.55, css(c, v.fog * 0.85))
      mist.addColorStop(1, css(c, v.fog * 0.6))
      g.fillStyle = mist
      g.fillRect(0, 0, w, h)
    }
    if (v.snow > 0.02) this.snowfall(w, h, seconds)
    if (v.rain - v.snow > 0.05) this.rainfall(w, h, day, seconds)
  }

  private night(w: number, h: number, power: number, t: number): void {
    const g = this.g
    g.fillStyle = '#fff'
    for (const s of stars) {
      g.globalAlpha = power * (0.55 + 0.45 * Math.sin(t * 1.3 + s.p * 9))
      g.fillRect(s.x * w, s.y * h, s.r * 1.5, s.r * 1.5)
    }
    g.globalAlpha = 1
  }

  private aurora(w: number, h: number, power: number, t: number): void {
    const g = this.g
    g.save()
    g.globalCompositeOperation = 'lighter'
    for (let x = 0; x < w; x += 5) {
      const y = h * (0.3 + 0.07 * Math.sin(x / 90 + t * 0.25) + 0.04 * Math.sin(x / 31 - t * 0.4))
      const tall = h * (0.2 + 0.08 * Math.sin(x / 47 + t * 0.6))
      const c = g.createLinearGradient(0, y - tall, 0, y)
      c.addColorStop(0, 'rgb(150 60 220 / 0)')
      c.addColorStop(0.5, `rgb(80 200 190 / ${0.2 * power})`)
      c.addColorStop(1, `rgb(90 255 150 / ${0.42 * power * (0.7 + 0.3 * Math.sin(x / 13 + t))})`)
      g.fillStyle = c
      g.fillRect(x, y - tall, 5, tall)
    }
    g.restore()
  }

  private sun([x, y]: [number, number], h: number, power: number): void {
    if (power <= 0.01) return
    const g = this.g
    const r = h * 0.052
    const warm = clamp(1 - this.view.sun / 14)
    const color = mix(hex('#fff6c9'), hex('#ff9d4f'), warm)
    const glow = g.createRadialGradient(x, y, r * 0.6, x, y, r * 7)
    glow.addColorStop(0, css(color, 0.6 * power))
    glow.addColorStop(1, css(color, 0))
    g.fillStyle = glow
    g.fillRect(x - r * 7, y - r * 7, r * 14, r * 14)
    g.fillStyle = css(color, power)
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
  }

  private moon([x, y]: [number, number], h: number, power: number, dark: string): void {
    if (power <= 0.01) return
    const g = this.g
    const r = h * 0.043
    const { light, growing } = this.view
    g.save()
    g.globalAlpha = power
    g.translate(x, y)
    if ((growing > 0.5) !== (this.view.south > 0.5)) g.scale(-1, 1)
    g.fillStyle = dark
    g.globalAlpha = power * 0.35
    g.beginPath()
    g.arc(0, 0, r, 0, 7)
    g.fill()
    g.globalAlpha = power
    g.fillStyle = '#fbf6e3'
    g.shadowColor = '#fbf6e3'
    g.shadowBlur = r * light
    g.beginPath() // the lit half and the terminator, which is half an ellipse
    g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2)
    g.ellipse(0, 0, r * Math.abs(1 - 2 * light), r, 0, Math.PI / 2, (Math.PI * 3) / 2, light < 0.5)
    g.fill()
    g.restore()
  }

  private clouds(w: number, h: number, day: number, grey: number): void {
    const g = this.g
    const many = (this.view.cloud / 100) * clouds.length
    clouds.forEach((c, i) => {
      const seen = clamp(many - i)
      if (!seen) return
      const size = w * 0.42 * c.s
      const x = ((((c.x * w * 1.6 + this.drift * 9 * c.v) % (w + size)) + w + size) % (w + size)) - size
      g.globalAlpha = seen * (0.35 + 0.6 * day)
      g.filter = 'none'
      g.drawImage(this.puffs[c.kind]!, x, c.y * h, size, size * 0.42)
    })
    g.globalAlpha = 1
    if (grey > 0.3) {
      const lid = g.createLinearGradient(0, 0, 0, h * 0.55)
      const c = mix(hex('#0c1024'), hex('#77839a'), day)
      lid.addColorStop(0, css(c, (grey - 0.3) * 0.9))
      lid.addColorStop(1, css(c, 0))
      g.fillStyle = lid
      g.fillRect(0, 0, w, h * 0.55)
    }
  }

  private town(w: number, h: number, horizon: number, day: number, low: RGB, t: number): void {
    const g = this.g
    const white = clamp(this.view.snow * 3 + this.view.cold * 0.6)
    const shade = (c: RGB, k = 0.16): RGB => mix(mix(c, hex('#0b1030'), (1 - day) * 0.84), low, k)
    // Far hills.
    const hill = (base: number, tall: number, wave: number, c: RGB, k: number) => {
      g.fillStyle = css(shade(mix(c, hex('#f3f7fb'), white), k))
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, base - tall * (0.5 + 0.5 * Math.sin((x / w) * wave + base)) - tall * 0.3 * Math.sin((x / w) * wave * 2.7))
      g.lineTo(w, h)
      g.fill()
    }
    hill(horizon, h * 0.13, 5, hex('#6e8fb0'), 0.5)
    hill(horizon + h * 0.03, h * 0.07, 8, hex('#5a9c74'), 0.28)
    const dusk = 1 - day
    for (const b of houses) {
      const [x, wide, tall] = [b.x * w, b.w * w, b.h * h]
      const y = h * 0.9 - tall
      g.fillStyle = css(shade(walls[b.hue]!))
      g.fillRect(x, y, wide, h * 0.92 - y)
      const roof = shade(mix(hex(b.roof > 0.5 ? '#b5493a' : '#4a5a78'), hex('#ffffff'), white))
      g.fillStyle = css(roof)
      g.beginPath()
      g.moveTo(x - 2, y + 1)
      g.lineTo(x + wide * (b.roof > 0.3 ? 0.5 : 0.2), y - h * 0.045)
      g.lineTo(x + wide * (b.roof > 0.3 ? 0.5 : 0.8), y - h * 0.045)
      g.lineTo(x + wide + 2, y + 1)
      g.fill()
      const size = Math.max(2, wide / 7)
      for (let i = 0, wy = y + size; wy < h * 0.88; wy += size * 2.1) {
        for (let n = 0; n < 3; n++, i++) {
          const on = b.lit[i % 24]! < dusk * 0.62
          g.fillStyle = on ? '#ffd76a' : css(shade(hex('#40506b')), 0.55)
          g.fillRect(x + size * (0.9 + n * 2), wy, size * 1.1, size * 1.3)
        }
      }
    }
    // Trees bend in the wind.
    const bend = clamp(this.view.wind / 16)
    for (const tree of trees) {
      const [x, y, s] = [tree.x * w, h * 0.93, h * 0.075 * tree.s]
      const lean = bend * (0.35 + 0.25 * Math.sin(t * (2 + bend * 3) + tree.p)) + 0.02 * Math.sin(t + tree.p)
      g.save()
      g.translate(x, y)
      g.transform(1, 0, -lean, 1, 0, 0)
      g.fillStyle = css(shade(hex('#6b4a35')))
      g.fillRect(-s * 0.07, -s * 0.9, s * 0.14, s)
      g.fillStyle = css(shade(mix(hex('#3f8a55'), hex('#eef5f8'), white * 0.8)))
      g.beginPath()
      g.arc(0, -s * 1.25, s * 0.52, 0, 7)
      g.arc(-s * 0.33, -s * 0.95, s * 0.38, 0, 7)
      g.arc(s * 0.33, -s * 0.95, s * 0.38, 0, 7)
      g.fill()
      g.restore()
    }
    g.fillStyle = css(shade(mix(hex('#4f9a5f'), hex('#f5f9fc'), white)))
    g.fillRect(0, h * 0.915, w, h * 0.1)
  }

  private rainfall(w: number, h: number, day: number, t: number): void {
    const g = this.g
    const v = this.view
    const n = Math.min(drops.length, 50 + (v.rain - v.snow) * 130)
    const slant = clamp(v.wind / 14) * 0.5
    g.strokeStyle = day > 0.4 ? 'rgb(240 247 255 / .55)' : 'rgb(170 190 235 / .4)'
    g.lineWidth = 1.2
    g.beginPath()
    for (let i = 0; i < n; i++) {
      const d = drops[i]!
      const y = ((d.y + t * 1.5 * d.z) % 1) * (h + 40) - 20
      const x = ((((d.x + (y / h) * slant * 0.6) % 1) + 1) % 1) * w
      g.moveTo(x, y)
      g.lineTo(x + slant * 16 * d.z, y + 16 * d.z)
    }
    g.stroke()
    // Drops on the glass; some of them run down.
    g.globalAlpha = clamp((v.rain - v.snow) * 1.5)
    for (const p of glass) {
      const y = ((p.y + t * p.v) % 1) * h
      g.fillStyle = 'rgb(255 255 255 / .5)'
      g.beginPath()
      g.ellipse(p.x * w, y, p.r, p.r * 1.35, 0, 0, 7)
      g.fill()
      if (p.v) {
        g.fillStyle = 'rgb(255 255 255 / .13)'
        g.fillRect(p.x * w - p.r * 0.5, y - h * 0.09, p.r, h * 0.09)
      }
    }
    g.globalAlpha = 1
  }

  private snowfall(w: number, h: number, t: number): void {
    const g = this.g
    const v = this.view
    g.fillStyle = '#fff'
    const n = Math.min(drops.length, 60 + v.snow * 300)
    for (let i = 0; i < n; i++) {
      const d = drops[i]!
      const y = ((d.y + t * 0.09 * d.z) % 1) * (h + 20) - 10
      const x = ((((d.x + t * 0.012 * v.wind * d.z + Math.sin(t * 0.8 + d.p) * 0.012) % 1) + 1) % 1) * w
      g.globalAlpha = 0.5 + d.z * 0.45
      g.beginPath()
      g.arc(x, y, 1 + d.z * 2, 0, 7)
      g.fill()
    }
    g.globalAlpha = 1
  }
}

/** A cloud, drawn once and then only moved. */
function puff(seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 420
  c.height = 176
  const g = c.getContext('2d')!
  const r = seeded(seed)
  for (let i = 0; i < 26; i++) {
    const x = 60 + r() * 300
    const size = 26 + r() * 40 * (1 - Math.abs(x - 210) / 240)
    const y = 125 - size * 0.6 - r() * 34 * (1 - Math.abs(x - 210) / 190)
    const fill = g.createRadialGradient(x, y - size * 0.3, 0, x, y, size)
    fill.addColorStop(0, 'rgb(255 255 255 / .95)')
    fill.addColorStop(0.6, 'rgb(244 248 253 / .55)')
    fill.addColorStop(1, 'rgb(226 234 245 / 0)')
    g.fillStyle = fill
    g.beginPath()
    g.arc(x, y, size, 0, 7)
    g.fill()
  }
  return c
}
