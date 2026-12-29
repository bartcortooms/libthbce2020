// Venetian blinds with an automatic control (AMB-212): how far they go down, where their slats stand, and what follows for Bbio, DH and Cep.
// The figures of the blinds are invented. The expected values are worked out here from the pages named beside them.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { compileShape, simulate, siteOf, teachingClimate, withBbioProfile, withComfortProfile } from 'libthbce2020'
import { computeAutoVenetianRprot } from '../dist/method/core/solar/gpm-control.js'
import { prepareSunTrackingOptics, resolveSunTrackingOptics, slatProfileDegrees } from '../dist/method/core/solar/manual-venetian-optics.js'

const text = readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8')
/** The house that combines every part, with a change of its one Venetian blind, in the window of the landing. */
const house = change => {
  const found = JSON.parse(text)
  change?.(found.envelope.windowTypes.landing, found)
  return found
}
const climate = teachingClimate(siteOf(house()))
const limits = { eclimAutoLux: 32000, vventlimAutoMs: 5 }
const origin = { contourIntegration: 'SEPARATE_HOURLY', source: 'Invented for this test', basis: 'Invented' }
/** A window that lets in `share` of the sun as short waves, and as much of the light, whatever its direction. */
const letting = share => {
  const solar = { sw1: share, sw2: 0, sw3: 0 }, light = { global: share, diffuse: 0 }
  return { directSolar: solar, diffuseSolar: solar, reflectedSolar: solar, directLight: light, diffuseLight: share, reflectedLight: light }
}
/** With the sun at 0°, 15°, … 75° a tenth, two tenths, … six tenths of the sun comes in. */
const steps = { ...origin, kind: 'SUN_TRACKING_BAY', heights: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map(letting) }
const south = 0

describe('one hour of the control, worked out by hand', () => {
  // A house with people in it: they work 0.5 × 0.25 of the windows (Figure 34). A bright summer afternoon.
  const lateDay = Object.fromEntries(['winter', 'mid', 'summer'].map(season => [season, { startHour: 10, endHour: 20 }]))
  const hour = { usage: 1, typeHorl: 1, etpLux: 40000, ioccZone: true, saisonGpm: 'summer', storeIsExterior: true, windSpeedMs: 2, poccZ: 0.5, pderogZ: 0.25, ...limits }
  it.each([
    // The control: down on every summer day (Figure 46). By hand 0.7 (Figure 41).
    ['a bright summer day', {}, 0.125 * 0.7 + 0.875],
    ['a dull summer day', { etpLux: 9000 }, 0.125 * 0.2 + 0.875],
    ['a summer night', { etpLux: 0 }, 0.125 * 0.8 + 0.875 * 0.5],
    ['a summer night with nobody at home', { etpLux: 0, ioccZone: false }, 0.5],
    // In winter the control lets the sun in, however bright. By hand 0.6 from 15,000 lux.
    ['a bright winter day', { saisonGpm: 'winter' }, 0.125 * 0.6],
    ['a winter night', { saisonGpm: 'winter', etpLux: 0 }, 0.125 * 0.8 + 0.875],
    // Between seasons the limit of 32,000 lux counts, also with nobody at home. By hand 0.4 from 15,000 lux.
    ['spring below the light limit', { saisonGpm: 'mid', etpLux: 31999 }, 0.125 * 0.4],
    ['spring at the light limit', { saisonGpm: 'mid', etpLux: 32000 }, 0.125 * 0.4 + 0.875 * 0.5],
    ['spring at the light limit with nobody at home', { saisonGpm: 'mid', etpLux: 32000, ioccZone: false }, 0.5],
    // The control raises its blinds from its own 5 m/s, people theirs from 10 m/s (Table 33).
    ['wind at the limit of the control', { windSpeedMs: 5 }, 0.125 * 0.7],
    ['wind at the limit of both', { windSpeedMs: 10 }, 0],
    ['wind and nobody at home', { windSpeedMs: 5, ioccZone: false }, 0],
    ['a blind inside, in the same wind', { windSpeedMs: 10, storeIsExterior: false }, 0.125 * 0.7 + 0.875],
    // Table 34 (p. 218): 0.9 for people at home in bright light by day. It leaves the control alone.
    ['the adaptive period of Th-D', { adaptiveComfortPeriod: true }, 0.125 * 0.9 + 0.875],
    ['the adaptive period of Th-D, below 15,000 lux', { adaptiveComfortPeriod: true, etpLux: 14999 }, 0.125 * 0.2 + 0.875],
    // Without a clock it is always day for the control (Eq. 184). People go by the light: night, 0.8 (Eq. 185, AMB-219).
    ['darkness without a clock', { typeHorl: 0, etpLux: 0 }, 0.125 * 0.8 + 0.875],
    ['darkness without a clock, nobody at home', { typeHorl: 0, etpLux: 0, ioccZone: false }, 1],
    // The clock says night in bright light: 0.5 for the control, and for people the day, 0.7.
    ['daylight in the night of the clock', { typeHorl: 2, daySchedule: lateDay, legalHour: 8 }, 0.125 * 0.7 + 0.875 * 0.5]
  ])('%s', (_name, change, expected) => expect(computeAutoVenetianRprot({ ...hour, ...change }).rprot).toBeCloseTo(expected, 12))

  it('asks for the limits of the control, and for the wind only outside', () => {
    expect(() => computeAutoVenetianRprot({ ...hour, eclimAutoLux: undefined })).toThrow(/Table 33/)
    expect(() => computeAutoVenetianRprot({ ...hour, vventlimAutoMs: undefined })).toThrow(/Table 33/)
    expect(computeAutoVenetianRprot({ ...hour, vventlimAutoMs: undefined, windSpeedMs: undefined, storeIsExterior: false }).rprot).toBeCloseTo(0.9625, 12)
  })
})

describe('slats that follow the sun', () => {
  const degrees = value => value * Math.PI / 180
  it('stand by the height of the sun in the plane at right angles to the window (Eqs. 4 to 6)', () => {
    expect(slatProfileDegrees(degrees(40), south, south)).toBeCloseTo(40, 10)
    // tan 30° / cos 60° = 1.1547, the tangent of 49.107°.
    expect(slatProfileDegrees(degrees(30), degrees(60), south)).toBeCloseTo(49.1066, 4)
    expect(slatProfileDegrees(degrees(30), degrees(120), south)).toBe(90)
    expect(slatProfileDegrees(degrees(-5), south, south)).toBe(0)
  })
  it('have factors on a straight line between two heights, for all light, and those of 75° above it', () => {
    const at = profile => resolveSunTrackingOptics(prepareSunTrackingOptics(steps), profile)
    // A third of the way from 15° to 30°: 0.2 + 0.1 / 3.
    for (const stream of ['directSolar', 'diffuseSolar', 'reflectedSolar']) expect(at(20)[stream].sw1).toBeCloseTo(0.2 + 0.1 / 3, 12)
    expect(at(20).light.tldApDif).toBeCloseTo(0.2 + 0.1 / 3, 12)
    expect([at(0), at(45), at(75), at(90)].map(({ diffuseSolar }) => diffuseSolar.sw1)).toEqual([0.1, 0.4, 0.6, 0.6])
  })
})

/** The invented weather is calm, so the blind of the year goes up from 3 m/s. */
const calm = { eclimAutoLux: 20000, vventlimAutoMs: 3 }
/** Figure 46 and, for people at home, Figure 41. Bright means 15,000 lux for them. */
function expected (season, occupied, lux, wind, adaptive) {
  const night = lux === 0, bright = lux >= 15000
  const control = wind >= calm.vventlimAutoMs ? 0 : night ? (season === 'summer' ? 0.5 : 1) : season === 'summer' ? 1 : season === 'mid' && lux >= calm.eclimAutoLux ? 0.5 : 0
  if (!occupied) return control
  const people = wind >= 10 ? 0 : night ? 0.8 : !bright ? (season === 'mid' ? 0.1 : 0.2) : adaptive ? 0.9 : { winter: 0.6, mid: 0.4, summer: 0.7 }[season]
  return 0.125 * people + 0.875 * control
}

describe('a year with an automatic Venetian blind', () => {
  const landing = row => row.bays.find(({ bayIndex }) => bayIndex === 8)
  it('goes down in every hour of Bbio and DH as Figures 41 and 46 say, and lets in the sun of its slats', async () => {
    const target = house(type => Object.assign(type, { gpmAutoController: calm, manualVenetianOptics: steps, manualVenetianOpticsThD: { ...origin, kind: 'ASSEMBLED_BAY', ...letting(0.05) } }))
    const { bbio, dh, hours } = await simulate(compileShape(target, climate), { indicators: ['bbio', 'dh'], hours: 'all' })
    expect([bbio.status, dh.status]).toEqual(['computed', 'computed'])
    expect([hours.bbio.length, hours.comfort.length]).toEqual([8760, 8760])
    const seen = { behind: 0, before: 0, wind: 0, half: 0, adaptive: 0 }
    for (const { hour, groups: [group] } of hours.bbio) {
      const { orientation, areaM2, irradianceWm2: sun, illuminanceLux: lux, fs1W, shade: { rprot } } = landing(group), weather = climate.hour('Th-BC', hour)
      const season = group.heatingAuthorized ? 'winter' : group.coolingAuthorized ? 'summer' : 'mid', wind = 0.9 * weather.windMs
      expect(rprot, 'hour ' + hour).toBeCloseTo(expected(season, group.occupied, lux, wind, false), 10)
      if (wind >= calm.vventlimAutoMs) seen.wind++
      if (season === 'mid' && lux >= calm.eclimAutoLux && wind < calm.vventlimAutoMs) seen.half++
      if (!(sun > 1) || rprot < 0.4) continue
      // The bare glass lets 0.45 through (Eq. 219).
      const share = (fs1W / areaM2 / sun - (1 - rprot) * 0.45) / rprot
      const { solarElevationRad: height, solarAzimuthRad: azimuth } = weather, across = azimuth - orientation * Math.PI / 180
      const profile = Math.cos(across) <= 0 ? 90 : Math.max(0, Math.atan(Math.tan(height) / Math.cos(across)) * 180 / Math.PI)
      expect(share, 'hour ' + hour).toBeCloseTo(0.1 + Math.min(profile, 75) / 150, 8)
      seen[profile === 90 ? 'behind' : 'before']++
    }
    for (const row of hours.comfort) {
      const { areaM2, irradianceWm2: sun, illuminanceLux: lux, fs1W, shade: { rprot } } = landing(row)
      expect(rprot, 'hour ' + row.hour).toBeCloseTo(expected(row.season, row.occupied, lux, 0.9 * row.windMPerS, row.adaptiveComfortPeriod), 10)
      // Closed slats all year, and the summer factor 0.4 of the glass.
      expect(fs1W, 'hour ' + row.hour).toBeCloseTo(areaM2 * sun * ((1 - rprot) * 0.4 + rprot * 0.05), 8)
      if (row.adaptiveComfortPeriod && row.occupied && lux >= 15000) seen.adaptive++
    }
    for (const [name, count] of Object.entries(seen)) expect(count, name).toBeGreaterThan(50)
  }, 180000)

  const results = async target => {
    const report = await simulate(compileShape(target, climate))
    return ['bbio', 'dh', 'cep'].map(name => { expect(report[name].status).toBe('computed'); return report[name].value })
  }
  it('works in DH as in Bbio and keeps the U-value of the window with our two rules for blinds, which leave one worked by hand alone', async () => {
    // Slats at 45° let in 0.25 of the direct sun, 0.15 of the diffuse and 0.1 of the reflected. Closed ones 0.05 of all.
    const streams = { direct: 0.25, diffuse: 0.15, reflected: 0.1 }
    const fixed = { ...origin, kind: 'ASSEMBLED_BAY', coefficients: { direct: Array(6).fill({ solar: letting(streams.direct).directSolar, light: letting(streams.direct).directLight }),
      diffuseSolar: letting(streams.diffuse).diffuseSolar, reflectedSolar: letting(streams.reflected).reflectedSolar, diffuseLight: 0.15, reflectedLight: letting(streams.reflected).reflectedLight } }
    const closed = { ...origin, kind: 'ASSEMBLED_BAY', ...letting(0.05) }
    const factors = { manualVenetianOptics: fixed, manualVenetianOpticsThC: fixed, manualVenetianOpticsThD: closed }
    const auto = house(type => Object.assign(type, factors, { gpmAutoController: calm })), { uValue } = auto.envelope.windowTypes.landing
    const compared = target => withBbioProfile(withComfortProfile(compileShape(target, climate), 'hypotheses:blind-u-value+blind-as-in-bbio'), 'hypotheses:blind-u-value')
    const run = study => simulate(study, { indicators: ['bbio', 'dh'], hours: 'all' })
    const { hours } = await run(compared(auto))
    let down = 0, adaptive = 0
    for (const { groups: [group] } of hours.bbio) expect(landing(group).transmissionWK).toBeCloseTo(landing(group).areaM2 * uValue, 10)
    for (const row of hours.comfort) {
      const { areaM2, irradianceWm2: sun, illuminanceLux: lux, fs1W, transmissionWK, shade: { rprot } } = landing(row)
      expect(rprot, 'hour ' + row.hour).toBeCloseTo(expected(row.season, row.occupied, lux, 0.9 * row.windMPerS, false), 10)
      expect(transmissionWK).toBeCloseTo(areaM2 * uValue, 10)
      if (row.adaptiveComfortPeriod && row.occupied && lux >= 15000) adaptive++
      if (!(sun > 1) || rprot < 0.4) continue
      // The bare glass lets 0.4 through in DH. What the slats let in is a mean of the three streams, never the 0.05 of closed ones.
      const share = (fs1W / areaM2 / sun - (1 - rprot) * 0.4) / rprot
      expect(share).toBeGreaterThan(0.1 - 1e-9)
      expect(share).toBeLessThan(0.25 + 1e-9)
      down++
    }
    expect([down, adaptive].every(count => count > 50)).toBe(true)
    const byHand = house(type => {
      Object.assign(type, factors, { gpmControl: 'manual' })
      for (const key of ['gpmClockType', 'gpmAutoController']) delete type[key]
    })
    const [published, same] = [await run(compileShape(byHand, climate)), await run(compared(byHand))]
    expect([same.bbio.value, same.dh.value]).toEqual([published.bbio.value, published.dh.value])
  }, 180000)

  it('changes nothing in Bbio, DH and Cep when the blind has the values of the bare window', async () => {
    const glass = part => {
      const solar = { c: { sw1: 0.45, sw2: 0.09, sw3: 0 }, e: { sw1: 0.4, sw2: 0.08, sw3: 0 } }[part], light = { global: 0.62, diffuse: 0.08 }
      return { directSolar: solar, diffuseSolar: solar, reflectedSolar: solar, directLight: light, diffuseLight: 0.62, reflectedLight: light }
    }
    const following = { ...origin, kind: 'SUN_TRACKING_BAY', heights: Array(6).fill(glass('c')) }
    const neutral = await results(house(type => Object.assign(type, { uValueWithPM: type.uValue, manualVenetianOptics: following, manualVenetianOpticsThC: following,
      manualVenetianOpticsThD: { ...origin, kind: 'ASSEMBLED_BAY', ...glass('e') } })))
    const bare = await results(house(type => {
      for (const key of ['pmType', 'pmAirPassageClass', 'pmStoreIsExterior', 'uValueWithPM', 'gpmControl', 'gpmClockType', 'gpmAutoController', 'manualVenetianOptics', 'manualVenetianOpticsThC', 'manualVenetianOpticsThD']) delete type[key]
    }))
    for (const [i, value] of neutral.entries()) expect(value).toBeCloseTo(bare[i], 6)
  }, 180000)

  it('gives slats at 45° the same results as slats that follow the sun with one set of factors', async () => {
    const same = letting(0.3), { directSolar: solar, directLight: light } = same
    const fixed = { ...origin, kind: 'ASSEMBLED_BAY', coefficients: { direct: Array(6).fill({ solar, light }), diffuseSolar: solar, reflectedSolar: solar, diffuseLight: 0.3, reflectedLight: light } }
    const following = { ...origin, kind: 'SUN_TRACKING_BAY', heights: Array(6).fill(same) }
    const [one, other] = [await results(house(type => Object.assign(type, { manualVenetianOptics: fixed, manualVenetianOpticsThC: fixed }))),
      await results(house(type => Object.assign(type, { manualVenetianOptics: following, manualVenetianOpticsThC: following })))]
    for (const [i, value] of one.entries()) expect(value).toBeCloseTo(other[i], 8)
  }, 180000)
})
