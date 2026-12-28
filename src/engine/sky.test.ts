import { expect, test } from 'vitest'
import { moon, sun } from './sky'
import { passes } from './station'

const at = (iso: string) => Date.parse(iso) / 1000

test('the sun stands where the almanac says', () => {
  // Greenwich, the summer solstice, noon: 90 - 51.48 + 23.44.
  const noon = sun(at('2024-06-20T12:02:00Z'), 51.48, 0)
  expect(noon.altitude).toBeCloseTo(61.96, 0)
  expect(noon.azimuth).toBeCloseTo(180, -1)
  // Sunrise in London on 20 March 2024 was at 06:03.
  expect(Math.abs(sun(at('2024-03-20T06:03:00Z'), 51.5, -0.12).altitude)).toBeLessThan(1.2)
  // The other half of the Earth looks at the noon sun in the north.
  const sydney = sun(at('2024-06-20T01:57:00Z'), -33.87, 151.2)
  expect(Math.min(sydney.azimuth, 360 - sydney.azimuth)).toBeLessThan(3)
})

test('full and new moon come on their days', () => {
  expect(moon(at('2024-09-18T02:34:00Z'), 50, 30).light).toBeGreaterThan(0.99)
  expect(moon(at('2024-10-02T18:49:00Z'), 50, 30).light).toBeLessThan(0.01)
  expect(moon(at('2024-10-10T18:00:00Z'), 50, 30).growing).toBe(true)
  expect(moon(at('2024-10-24T18:00:00Z'), 50, 30).growing).toBe(false)
})

test('the station is shown only in the dark and high enough', () => {
  const orbit = {
    OBJECT_NAME: 'ISS (ZARYA)', OBJECT_ID: '1998-067A', EPOCH: '2026-12-27T13:44:07.012896', MEAN_MOTION: 15.50017779, ECCENTRICITY: 0.0006527, INCLINATION: 51.6325, RA_OF_ASC_NODE: 62.9168,
    ARG_OF_PERICENTER: 173.3983, MEAN_ANOMALY: 186.7093, EPHEMERIS_TYPE: 0 as const, CLASSIFICATION_TYPE: 'U' as const, NORAD_CAT_ID: 25544, ELEMENT_SET_NO: 999, REV_AT_EPOCH: 60173, BSTAR: 9.499575e-5, MEAN_MOTION_DOT: 4.973e-5, MEAN_MOTION_DDOT: 0,
  }
  const from = at('2026-12-28T00:00:00Z')
  const list = passes(orbit, 50.45, 30.52, from, 240)
  expect(list.length).toBeGreaterThan(0)
  for (const p of list) {
    expect(sun((p.from + p.to) / 2, 50.45, 30.52).altitude).toBeLessThan(-4)
    expect(p.top).toBeGreaterThanOrEqual(12)
    expect(p.to - p.from).toBeLessThan(8 * 60)
  }
  // It never comes so far to the north.
  expect(passes(orbit, 80, 20, from, 48)).toEqual([])
})
