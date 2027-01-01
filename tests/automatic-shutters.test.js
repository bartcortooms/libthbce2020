// Automatically managed shutters and roller blinds in the summer comfort and the whole-year calculations.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import {
  compile, compileDeclaration, compileShape, declaration, exampleHouse, exampleShading, simulate, siteOf, teachingClimate, tryCompile,
  withBbioProfile, withComfortProfile, withEnergyProfile
} from 'libthbce2020'
import { ModuleIntegrator } from '../dist/method/simulation/module-integrator.js'
import { shutterTemperatures } from '../dist/method/core/solar/assumed-shutter-limits.js'
import { computeAutoRprot, computeJourAuto } from '../dist/method/core/solar/gpm-control.js'

/** Invented settings for these tests. The method gives none (Table 33). */
const settings = { eclimAutoLux: 15000, tophLimHighC: 25, tophLimLowC: 23 }

function house (kind, { blind = false, ...more } = {}) {
  const found = exampleHouse(kind)
  const product = exampleShading().envelope.windowTypes.clear
  delete product.pmMotorized
  Object.assign(found.envelope.windowTypes.clear, product, {
    gpmControl: 'auto', gpmClockType: 1, pmDetecPres: false, gpmAutoController: { ...settings, ...(blind ? { vventlimAutoMs: 3 } : {}) },
    ...(blind ? { pmType: 'store_enroulable', pmStoreIsExterior: true } : {}), ...more
  })
  return found
}
const weather = teachingClimate(siteOf(exampleHouse('electric')))
const allHours = Array.from({ length: 8760 }, (_, hour) => hour)

/**
 * Figure 44, homes. In winter and between seasons: at night closed, by day half closed if it is bright and the room is warm,
 * between seasons only. In summer it closes by day, and less so for people at home in a dim or cool room.
 */
function figure44 (season, occupied, lux, warm) {
  const bright = lux >= settings.eclimAutoLux
  if (season !== 'summer') return lux === 0 ? 1 : season === 'mid' && bright && warm ? 0.5 : 0
  if (lux === 0) return occupied && !warm ? 0.9 : 0.5
  if (occupied && !bright) return warm ? 0.5 : 0
  return warm ? 1 : 0.75
}

/** Figures 35 and 38 without a detector, and Table 34 after a hot day. The spec vectors check the ordinary rows by day. */
function byHand (blind, lux, hot, wind, season) {
  if (wind >= 10) return 0
  if (season === 'summer' && !hot) return undefined
  const full = season === 'summer' ? (blind ? 30000 : 40000) : blind ? 60000 : 100000
  if (lux > 0) return hot ? 0.7 + 0.3 * Math.min(lux / full, 1) : undefined
  if (hot) return blind ? 0.5 : 0.7
  return blind ? 0.1 : 0.8
}

it('refuses a control with another name, and does not take the shutter as one that never moves', async () => {
  const wrong = JSON.parse(JSON.stringify(declaration(compile(house('electric'), weather))))
  for (const bay of wrong.building.envelope.windows) bay.gpmControl = 'automatic'
  const { bbio } = await simulate(compileDeclaration(wrong, weather), { indicators: ['bbio'] })
  expect(bbio.error.message).toMatch(/requires gpmControl/)
})

describe('automatic shutters in summer comfort (Th-D)', () => {
  it.each([[false], [true]])('closes them every hour as Figures 35, 38 and 44 and Table 34 say, roller blind %s', async blind => {
    const report = await simulate(compile(house('electric', { blind }), weather), { indicators: ['dh'], hours: allHours })
    expect(report.dh.status).toBe('computed')
    const seen = { hot: 0, wind: 0, half: 0, kept: 0, summer: 0 }
    let warm = false
    for (const [hour, row] of report.hours.comfort.entries()) {
      const before = hour === 0 ? undefined : report.hours.comfort[hour - 1].end.operativeC
      if (before > settings.tophLimHighC) warm = true
      else if (before < settings.tophLimLowC) warm = false
      else if (warm) seen.kept++
      const hot = row.adaptiveComfortPeriod && row.previousDayMaxOperativeC >= 26.5
      const wind = blind ? 0.9 * row.windMPerS : 0
      for (const { illuminanceLux: lux, shade } of row.bays) {
        const automatic = wind >= 3 ? 0 : figure44(row.season, row.occupied, lux, warm)
        const hand = byHand(blind, lux, hot, wind, row.season)
        if (row.occupied && hand === undefined) continue // The spec vectors check the ordinary rows by day.
        // The half of the windows in occupied rooms, and a quarter of those (Figure 34).
        const share = row.occupied ? 0.5 * 0.25 : 0
        expect(shade.rprot, `hour ${hour}`).toBeCloseTo(share * (hand ?? 0) + (1 - share) * automatic, 10)
        if (row.occupied && hot) seen.hot++
        if (row.season === 'summer') seen.summer++
        if (wind >= 3) seen.wind++
        if (automatic === 0.5) seen.half++
      }
    }
    expect(seen.hot).toBeGreaterThan(100)
    expect(seen.half).toBeGreaterThan(100)
    expect(seen.summer).toBeGreaterThan(1000)
    expect(seen.kept).toBeGreaterThan(20)
    if (blind) expect(seen.wind).toBeGreaterThan(20)
  }, 120000)

  it('counts the room as cool in the first hour of the year, and nowhere else', () => {
    const hour = { pmType: 'volet', usage: 1, detecPres: false, hasSecondPM: false, typeHorl: 1, etpLux: 20000, ioccZone: false, saisonGpm: 'mid', poccZ: 0.5, pderogZ: 0.25, ...settings }
    expect(computeAutoRprot({ ...hour, startsYear: true }).rprot).toBe(0)
    expect(computeAutoRprot({ ...hour, startsYear: true, prevHourOperativeC: 24 }).rprot).toBe(0)
    expect(computeAutoRprot({ ...hour, startsYear: true, prevHourOperativeC: 26 }).rprot).toBe(0.5)
    expect(() => computeAutoRprot(hour)).toThrow(/startup/)
    expect(() => computeAutoRprot({ ...hour, prevHourOperativeC: 24 })).toThrow(/middle band/)
  })
})

describe('a room exactly at a limit of the control', () => {
  // Between seasons, bright, by day: 0.5 for a warm room and 0 for a cool one (Figure 44). Nobody at home.
  const hour = { pmType: 'volet', usage: 1, detecPres: false, hasSecondPM: false, typeHorl: 1, etpLux: 20000, ioccZone: false, saisonGpm: 'mid', poccZ: 0.5, pderogZ: 0.25, ...settings }
  const after = (...temperatures) => temperatures.reduce((last, prevHourOperativeC) =>
    computeAutoRprot({ ...hour, prevHourOperativeC, previousThermalState: last?.thermalState }), undefined).rprot
  it('keeps what it had, since both columns of Figure 44 have a strict sign', () => {
    expect(after(22, 25)).toBe(0)
    expect(after(26, 25)).toBe(0.5)
    expect(after(26, 23)).toBe(0.5)
    expect(after(22, 23)).toBe(0)
    expect(after(26, 23, 22)).toBe(0)
  })
  it('counts as cool in the first hour of the year', () => expect(computeAutoRprot({ ...hour, startsYear: true, prevHourOperativeC: 25 }).rprot).toBe(0))
})

describe('one hour of an automatic control in Th-D, worked out by hand', () => {
  // A summer evening after a day that reached 28 °C in the room, with a presence detector. People operate 0.5 × 0.25 of the windows (Figure 34).
  const hour = { pmType: 'volet', usage: 1, detecPres: true, hasSecondPM: false, typeHorl: 1, etpLux: 15000, ioccZone: true, saisonGpm: 'summer', poccZ: 0.5, pderogZ: 0.25,
    eclimAutoLux: 20000, tophLimHighC: 25, tophLimLowC: 23, prevHourOperativeC: 26, prevDayMaxOperativeC: 28, adaptiveComfortPeriod: true }
  const blind = { ...hour, pmType: 'store_enroulable', storeIsExterior: true, vventlimAutoMs: 4 }
  it.each([
    // By hand 0.7 + 0.3 × 15000 / 30000 = 0.85 (Table 34, Figure 35). The control: dim and warm, 0.5 (Figure 44).
    ['a warm room, below the light limit', hour, 0.125 * 0.85 + 0.875 * 0.5],
    // By hand 0.85 again. The control: bright and cool, 0.75.
    ['a cool room, above the light limit', { ...hour, eclimAutoLux: 15000, prevHourOperativeC: 22 }, 0.125 * 0.85 + 0.875 * 0.75],
    // By hand min(0.7, 0.9). The control: cool at night, 0.9.
    ['a cool night', { ...hour, etpLux: 0, prevHourOperativeC: 22 }, 0.125 * 0.7 + 0.875 * 0.9],
    ['nobody at home by day', { ...hour, ioccZone: false }, 1],
    ['nobody at home at night', { ...hour, ioccZone: false, etpLux: 0 }, 0.5],
    // After an ordinary day Table 34 is out of use: 0.2 + 0.8 × 15000 / 50000 = 0.44.
    ['after an ordinary day', { ...hour, prevDayMaxOperativeC: 26 }, 0.125 * 0.44 + 0.875 * 0.5],
    // The control raises its share from 4 m/s, people raise theirs from 10 m/s (Eqs. 190 and 191).
    ['a blind outside in wind', { ...blind, windSpeedMs: 4 }, 0.125 * 0.85],
    ['a blind outside in strong wind', { ...blind, windSpeedMs: 10 }, 0],
    ['a blind outside in wind, nobody at home', { ...blind, windSpeedMs: 4, ioccZone: false }, 0]
  ])('%s', (_, input, ratio) => expect(computeAutoRprot(input).rprot).toBeCloseTo(ratio, 12))
})

describe('day and night of the windows where people overrule the control (AMB-219)', () => {
  // A dark winter hour in a cool house with people at home, who work 0.5 × 0.25 of the windows (Figure 34). No presence detector.
  const hour = { pmType: 'volet', usage: 1, detecPres: false, hasSecondPM: false, typeHorl: 0, etpLux: 0, ioccZone: true, saisonGpm: 'winter', poccZ: 0.5, pderogZ: 0.25,
    ...settings, prevHourOperativeC: 19 }
  const times = { startHour: 9, endHour: 20 }
  const late = { typeHorl: 2, daySchedule: { winter: times, mid: times, summer: times }, legalHour: 8 }
  it.each([
    // Without a clock the control has day: open (Figure 44). People have night: 0.8 (Figure 35), and 0.9 with a detector.
    ['a dark hour without a clock', {}, 0.125 * 0.8],
    ['the same with a presence detector', { detecPres: true }, 0.125 * 0.9],
    ['the same with a roller blind, 0.1 in Figure 38', { pmType: 'store_enroulable', storeIsExterior: false }, 0.125 * 0.1],
    ['the same with nobody at home', { ioccZone: false }, 0],
    // The twilight clock says night when the light does. The control closes all of its share.
    ['a dark hour with a twilight clock', { typeHorl: 1 }, 0.125 * 0.8 + 0.875],
    // The first light: 0.1 + 0.9 × 10000 / 100000 = 0.19 (Eq. 177).
    ['daylight without a clock', { etpLux: 10000 }, 0.125 * 0.19],
    // The day of this clock starts at 9:00. The control has night and stays closed, people have day.
    ['daylight before the day of the clock', { ...late, etpLux: 10000 }, 0.125 * 0.19 + 0.875],
    // In Th-D after a hot day: at most 0.7 at night (Table 34). The control has a cool summer day in dim light: open.
    ['a dark summer hour after a hot day', { saisonGpm: 'summer', adaptiveComfortPeriod: true, prevDayMaxOperativeC: 28 }, 0.125 * 0.7]
  ])('%s', (_, change, ratio) => expect(computeAutoRprot({ ...hour, ...change }).rprot).toBeCloseTo(ratio, 12))
})

describe('a clock with set times (Eq. 182, Figure 29)', () => {
  /** The legal hours, named by their start, which the clock takes for day. */
  const hoursOfDay = (startHour, endHour) => {
    const times = { startHour, endHour }
    return Array.from({ length: 24 }, (_, legalHour) => legalHour).filter(legalHour =>
      computeJourAuto(2, 0, { daySchedule: { winter: times, mid: times, summer: times }, legalHour, saisonGpm: 'mid' }))
  }
  const from = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i)
  it('has a day from 8:00 to 20:00 for 8 and 20', () => expect(hoursOfDay(8, 20)).toEqual(from(8, 19)))
  it('has a day until midnight for an end at 24', () => expect(hoursOfDay(8, 24)).toEqual(from(8, 23)))
  it('starts at 1:00 at the earliest', () => expect(hoursOfDay(1, 24)).toEqual(from(1, 23)))
  it('is always night when the day would run over midnight or have no length', () => {
    expect(hoursOfDay(7, 1)).toEqual([])
    expect(hoursOfDay(8, 8)).toEqual([])
  })
  it.each([[0, 20], [8, 25]])('refuses a day from %s to %s: Table 33 has 1 to 24', (startHour, endHour) => {
    const times = { startHour, endHour }
    const found = tryCompile(house('electric', { gpmClockType: 2, gpmDaySchedule: { winter: times, mid: times, summer: times } }), weather)
    expect(found.issues.map(issue => issue.path)).toContain('envelope.windowTypes.clear.gpmDaySchedule')
  })
})

/** The house of examples/combined-house.json with an automatic shutter on every window. */
function shapeWithShutters (control) {
  const found = JSON.parse(readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8'))
  const { pmType, pmAirPassageClass, uValueWithPM, protectedAssembledSolarFactors, protectedLightTransmission } = exampleShading().envelope.windowTypes.clear
  for (const type of Object.values(found.envelope.windowTypes)) {
    // One of them has a Venetian blind.
    for (const key of ['manualVenetianOptics', 'manualVenetianOpticsThC', 'manualVenetianOpticsThD', 'pmStoreIsExterior']) delete type[key]
    Object.assign(type, { pmType, pmAirPassageClass, uValueWithPM, protectedAssembledSolarFactors, protectedLightTransmission, gpmControl: 'auto', gpmAutoController: settings, ...control })
  }
  return found
}

describe('automatic shutters of a house described by its shape', () => {
  it('follow a clock with set times, and give the same results from the full declaration', async () => {
    // In summer the house is empty by day only, so the day of this clock ends at noon.
    const times = { startHour: 8, endHour: 12 }
    const found = shapeWithShutters({ gpmClockType: 2, gpmDaySchedule: { winter: times, mid: times, summer: times }, pmDetecPres: true })
    const climate = teachingClimate(siteOf(found)), study = compileShape(found, climate)
    const report = await simulate(study, { hours: allHours })
    const empty = report.hours.comfort.filter(row => !row.occupied && row.season === 'summer')
    const seen = { day: 0, night: 0 }
    for (const { legalHour, bays } of empty) {
      const day = legalHour >= 8 && legalHour < 12 // The hours from 8:00 to 12:00 (Eq. 182, AMB-158).
      seen[day ? 'day' : 'night']++
      // Figure 44, nobody at home in summer: 75 or 100 % by day whatever the light, 50 % at night.
      for (const { shade } of bays) expect(day ? [0.75, 1] : [0.5], 'legal hour ' + legalHour).toContain(shade.rprot)
    }
    expect(Math.min(seen.day, seen.night)).toBeGreaterThan(100)

    const again = await simulate(compileDeclaration(JSON.parse(JSON.stringify(declaration(study))), climate))
    for (const name of ['bbio', 'dh', 'cep']) {
      expect(report[name].status).toBe('computed')
      expect(again[name].value, name).toBe(report[name].value)
    }
  }, 180000)
})

describe('a shutter that changes nothing when it closes', () => {
  // The windows do not open and the values with and without the shutter are equal, so the control may do what it likes.
  it('gives the results of the house without shutters, with manual and with automatic control', async () => {
    const fixed = target => { target.envelope.windowTypes.clear.aouvMaxFraction = 0; return target }
    const neutral = target => {
      const type = target.envelope.windowTypes.clear
      Object.assign(type, { uValueWithPM: type.uValue, protectedAssembledSolarFactors: type.assembledSolarFactors,
        protectedLightTransmission: { global: type.bareLight.tliSp, diffuse: type.bareLight.tlidSp } })
      return fixed(target)
    }
    const bare = await simulate(compile(fixed(exampleHouse('electric')), weather))
    const manual = await simulate(compile(neutral(exampleShading()), weather))
    const automatic = await simulate(compile(neutral(house('electric')), weather))
    for (const name of ['bbio', 'dh', 'cep']) {
      expect(bare[name].status, name).toBe('computed')
      expect(manual[name].value / bare[name].value, name).toBeCloseTo(1, 9)
      expect(automatic[name].value / bare[name].value, name).toBeCloseTo(1, 9)
    }
  }, 180000)

  it('is not what limits out of reach give: the control still closes in summer and at night', async () => {
    const out = { eclimAutoLux: 1e9, tophLimHighC: 90, tophLimLowC: 80 }
    const { hours } = await simulate(compile(house('electric', { gpmAutoController: out }), weather), { indicators: ['dh'], hours: allHours })
    const empty = hours.comfort.filter(row => !row.occupied).flatMap(({ season, bays }) => bays.map(({ illuminanceLux, shade }) => [season, illuminanceLux > 0, shade.rprot]))
    // Figure 44, cool room and dim light: open by day outside summer only.
    for (const [season, day, ratio] of empty) expect(ratio).toBe(season === 'summer' ? (day ? 0.75 : 0.5) : day ? 0 : 1)
  }, 120000)
})

describe('automatic shutters in the whole year (Th-C)', () => {
  it.each([['electric', false], ['electric', true], ['air-water', false]])('calculates %s, roller blind %s', async (kind, blind) => {
    const report = await simulate(compile(house(kind, { blind }), weather))
    for (const name of ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']) expect(report[name].status, JSON.stringify(report[name].error)).toBe('computed')
  }, 120000)

  it('continues from a checkpoint with the branch of each window', () => {
    const windows = [{ id: 'south', gpmControl: 'auto' }, { id: 'north', gpmControl: 'manual' }]
    const fresh = Object.assign(Object.create(ModuleIntegrator.prototype), { building: { envelope: { windows } } })
    const south = { situation: 'inocc/mid/etpAbove', controller: '[]', limb: 'high' }
    fresh.restoreAutomaticShutterBranches(100, { south })
    expect(fresh.automaticShutterBranches()).toEqual({ south })
    expect(() => fresh.restoreAutomaticShutterBranches(100, { north: south })).toThrow(/north/)
  })
})

describe('our hypothesis for temperature limits that are assumed (AMB-267)', () => {
  const rule = 'hypotheses:shutter-limits', assumed = { ...settings, temperaturesAssumed: true }
  it('goes by the temperature of two hours before, and between the limits by its direction', () => {
    // Between seasons, bright, by day, nobody at home: 0.5 for a warm room and 0 for a cool one (Figure 44).
    const hour = { pmType: 'volet', usage: 1, detecPres: false, hasSecondPM: false, typeHorl: 1, etpLux: 20000, ioccZone: false, saisonGpm: 'mid', poccZ: 0.5, pderogZ: 0.25,
      ...shutterTemperatures(assumed, true), eclimAutoLux: 15000 }
    let last
    const ratios = [26, 24.5, 24.6, 23, 24.2, 24.2, 24.1, 30].map((prevHourOperativeC, i) => {
      last = computeAutoRprot({ ...hour, prevHourOperativeC, startsYear: i === 0, previousThermalState: last?.thermalState })
      return last.rprot
    })
    // Each hour sees the list one place late: nothing, 26 (warm), 24.5 (falls), 24.6 (rises), 23 (cool), 24.2 (rises), 24.2 (stays), 24.1 (falls).
    expect(ratios).toEqual([0, 0.5, 0.5, 0, 0, 0, 0, 0.5])
  })

  it('has limits of its own, and leaves those that were declared', () => {
    expect(shutterTemperatures(assumed, true)).toEqual({ tophLimHighC: 25, tophLimLowC: 24, switchesByDirection: true })
    for (const [controller, hypothesis] of [[assumed, false], [settings, true]]) expect(shutterTemperatures(controller, hypothesis)).toEqual({ tophLimHighC: 25, tophLimLowC: 23 })
  })

  it('changes nothing that is published, and nothing where the limits are declared', async () => {
    const profiled = { bbio: withBbioProfile, dh: withComfortProfile, cep: withEnergyProfile }
    const figure = async (gpmAutoController, key, profile) => {
      const report = await simulate(profiled[key](compile(house('electric', { gpmAutoController }), weather), profile), { indicators: [key === 'cep' ? 'finalEnergy' : key] })
      return key === 'cep' ? report.finalEnergy.detail.annual : report[key].value
    }
    for (const key of ['bbio', 'dh', 'cep']) {
      const published = await figure(settings, key, 'published')
      expect(await figure(assumed, key, 'published'), key).toEqual(published)
      expect(await figure(settings, key, rule), key).toEqual(published)
      expect(await figure(assumed, key, rule), key).not.toEqual(published)
    }
  }, 180000)

  it('closes the shutters of a whole summer by it', async () => {
    const { hours } = await simulate(withComfortProfile(compile(house('electric', { gpmAutoController: assumed }), weather), rule), { indicators: ['dh'], hours: allHours })
    let between = 0
    hours.comfort.forEach((row, i, all) => {
      if (row.occupied || i < 3) return
      const [now, before] = [all[i - 2].end.operativeC, all[i - 3].end.operativeC], warm = now > 25 || (now >= 24 && now < before)
      if (now >= 24 && now <= 25) between++
      for (const { illuminanceLux, shade } of row.bays) expect(shade.rprot, `hour ${i}`).toBeCloseTo(figure44(row.season, false, illuminanceLux, warm), 10)
    })
    expect(between).toBeGreaterThan(50)
  }, 120000)
})

describe('the settings of the control', () => {
  it.each([
    ['light limit', { gpmAutoController: { tophLimHighC: 25, tophLimLowC: 23 } }, 'gpmAutoController.eclimAutoLux'],
    ['temperature limits', { gpmAutoController: { eclimAutoLux: 15000 } }, 'gpmAutoController'],
    ['order of the limits', { gpmAutoController: { eclimAutoLux: 15000, tophLimHighC: 22, tophLimLowC: 23 } }, 'gpmAutoController'],
    ['a mark that says no', { gpmAutoController: { ...settings, temperaturesAssumed: false } }, 'gpmAutoController.temperaturesAssumed'],
    ['clock', { gpmClockType: 3 }, 'gpmClockType'],
    ['set times', { gpmClockType: 2 }, 'gpmDaySchedule'],
    ['wind limit of an exterior blind', { pmType: 'store_enroulable', pmStoreIsExterior: true }, 'gpmAutoController.vventlimAutoMs']
  ])('are never assumed: %s', (_, change, path) => {
    const found = tryCompile(house('electric', change), weather)
    expect(found.status).toBe('invalid')
    expect(found.issues.map(issue => issue.path)).toContain('envelope.windowTypes.clear.' + path)
  })
})
