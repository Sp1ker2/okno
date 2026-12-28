/** Where the sun and the moon are. Exact to a fraction of a degree, which is enough to go outside. */
const RAD = Math.PI / 180
const sin = (x: number) => Math.sin(x * RAD)
const cos = (x: number) => Math.cos(x * RAD)
const tan = (x: number) => Math.tan(x * RAD)
const asin = (x: number) => Math.asin(x) / RAD
const atan2 = (y: number, x: number) => Math.atan2(y, x) / RAD
const TILT = 23.4397

export interface Spot { altitude: number; azimuth: number }
interface Star { ra: number; dec: number; lon: number }

/** Days since noon of 1 January 2000. */
const days = (unix: number) => unix / 86400 - 10957.5

export function sunPlace(unix: number): Star {
  const d = days(unix)
  const m = 357.5291 + 0.98560028 * d
  const lon = m + 1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m) + 282.9372
  return { lon, ra: atan2(sin(lon) * cos(TILT), cos(lon)), dec: asin(sin(lon) * sin(TILT)) }
}

function moonPlace(unix: number): Star {
  const d = days(unix)
  const lon = 218.316 + 13.176396 * d + 6.289 * sin(134.963 + 13.064993 * d)
  const lat = 5.128 * sin(93.272 + 13.22935 * d)
  return {
    lon,
    ra: atan2(sin(lon) * cos(TILT) - tan(lat) * sin(TILT), cos(lon)),
    dec: asin(sin(lat) * cos(TILT) + cos(lat) * sin(TILT) * sin(lon)),
  }
}

function look(s: Star, unix: number, lat: number, lon: number): Spot {
  const h = 280.46 + 360.9856474 * days(unix) + lon - s.ra
  return {
    altitude: asin(sin(lat) * sin(s.dec) + cos(lat) * cos(s.dec) * cos(h)),
    azimuth: (atan2(sin(h), cos(h) * sin(lat) - tan(s.dec) * cos(lat)) + 180 + 360) % 360,
  }
}

export const sun = (unix: number, lat: number, lon: number): Spot => look(sunPlace(unix), unix, lat, lon)

export interface Moon extends Spot {
  /** From 0, a new moon, to 1, a full one. */
  light: number
  growing: boolean
}

export function moon(unix: number, lat: number, lon: number): Moon {
  const [s, m] = [sunPlace(unix), moonPlace(unix)]
  const apart = sin(s.dec) * sin(m.dec) + cos(s.dec) * cos(m.dec) * cos(s.ra - m.ra)
  return { ...look(m, unix, lat, lon), light: (1 - apart) / 2, growing: sin(m.lon - s.lon) > 0 }
}
