// Automatically managed shutters and roller blinds in the summer comfort and the whole-year calculations.
import { describe, expect, it } from 'vitest'
import { compile, exampleHouse, exampleShading, simulate, siteOf, teachingClimate, tryCompile } from 'libthbce2020'
import { ModuleIntegrator } from '../dist/method/simulation/module-integrator.js'
import { computeAutoRprot } from '../dist/method/core/solar/gpm-control.js'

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
    const hour = { pmType: 'volet', detecPres: false, hasSecondPM: false, typeHorl: 1, etpLux: 20000, ioccZone: false, saisonGpm: 'mid', poccZ: 0.5, pderogZ: 0.25, ...settings }
    expect(computeAutoRprot({ ...hour, startsYear: true }).rprot).toBe(0)
    expect(computeAutoRprot({ ...hour, startsYear: true, prevHourOperativeC: 24 }).rprot).toBe(0)
    expect(computeAutoRprot({ ...hour, startsYear: true, prevHourOperativeC: 26 }).rprot).toBe(0.5)
    expect(() => computeAutoRprot(hour)).toThrow(/startup/)
    expect(() => computeAutoRprot({ ...hour, prevHourOperativeC: 24 })).toThrow(/middle band/)
  })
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

describe('the settings of the control', () => {
  it.each([
    ['light limit', { gpmAutoController: { tophLimHighC: 25, tophLimLowC: 23 } }, 'gpmAutoController.eclimAutoLux'],
    ['temperature limits', { gpmAutoController: { eclimAutoLux: 15000 } }, 'gpmAutoController'],
    ['order of the limits', { gpmAutoController: { eclimAutoLux: 15000, tophLimHighC: 22, tophLimLowC: 23 } }, 'gpmAutoController'],
    ['clock', { gpmClockType: 3 }, 'gpmClockType'],
    ['set times', { gpmClockType: 2 }, 'gpmDaySchedule'],
    ['wind limit of an exterior blind', { pmType: 'store_enroulable', pmStoreIsExterior: true }, 'gpmAutoController.vventlimAutoMs']
  ])('are never assumed: %s', (_, change, path) => {
    const found = tryCompile(house('electric', change), weather)
    expect(found.status).toBe('invalid')
    expect(found.issues.map(issue => issue.path)).toContain('envelope.windowTypes.clear.' + path)
  })
})
