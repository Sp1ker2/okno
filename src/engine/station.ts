import { degreesToRadians, ecfToLookAngles, eciToEcf, geodeticToEcf, gstime, json2satrec, propagate, type OMMJsonObject } from 'satellite.js'
import { sun, sunPlace } from './sky'
import type { Pass } from './types'

const RAD = Math.PI / 180
const EARTH = 6378

/**
 * When the space station can be seen with bare eyes: it is above the
 * roofs, the sky here is dark and the sun still shines up there.
 */
export function passes(orbit: OMMJsonObject, lat: number, lon: number, from: number, hours = 96): Pass[] {
  const satellite = json2satrec(orbit)
  const here = { latitude: degreesToRadians(lat), longitude: degreesToRadians(lon), height: 0.1 }
  const ground = geodeticToEcf(here)
  const found: Pass[] = []
  let now: Pass | null = null
  let far = 0
  for (let t = from; t < from + hours * 3600; t += far > 4000 ? 120 : 20) {
    const date = new Date(t * 1000)
    const p = propagate(satellite, date)?.position
    if (!p || typeof p === 'boolean') break
    const place = eciToEcf(p, gstime(date))
    far = Math.hypot(place.x - ground.x, place.y - ground.y, place.z - ground.z)
    const { elevation, azimuth } = ecfToLookAngles(here, place)
    const height = elevation / RAD
    const visible = height > 12 && sun(t, lat, lon).altitude < -5 && lit(p, t)
    if (visible) {
      now ??= { from: t, to: t, top: 0, azimuth: 0 }
      now.to = t
      if (height > now.top) Object.assign(now, { top: height, azimuth: ((azimuth / RAD) + 360) % 360 })
    } else if (now) {
      if (now.to - now.from >= 60) found.push(now)
      now = null
    }
  }
  return found
}

/** Not in the shadow, which goes behind the Earth like a pipe. */
function lit(p: { x: number; y: number; z: number }, t: number): boolean {
  const s = sunPlace(t)
  const d = [Math.cos(s.dec * RAD) * Math.cos(s.ra * RAD), Math.cos(s.dec * RAD) * Math.sin(s.ra * RAD), Math.sin(s.dec * RAD)] as const
  const along = p.x * d[0] + p.y * d[1] + p.z * d[2]
  return along > 0 || Math.hypot(p.x - along * d[0], p.y - along * d[1], p.z - along * d[2]) > EARTH
}
