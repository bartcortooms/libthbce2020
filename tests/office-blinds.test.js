// Shutters and blinds of offices: the cells of Annexe III Figures 36, 39, 42, 45 and 47 (pp. 197 to 206), read from the pages row by row.
import { describe, expect, it } from 'vitest'
import { occupancyForShutters } from '../dist/method/core/internal-gains/conventional-scenario.js'
import { computeAutoRprot, computeAutoVenetianRprot, computeManualRprot } from '../dist/method/core/solar/gpm-control.js'
import { secondBlindLimit } from '../dist/method/core/solar/gpm-families.js'

const OFFICE = 3, TEACHING = 7
// The four rows of a season: winter, between seasons, summer after a day below 26.5 °C, and after a day from 26.5 °C.
const ROWS = [['winter', 20], ['mid', 20], ['summer', 26.4], ['summer', 26.5]]
const KEYS = ['winter', 'mid', 'summer_below', 'summer_below']
const percent = value => Math.round(value * 1000) / 10
/** A light that is next to nothing gives Rprot0, and the light that closes everything is where the ratio reaches 1. */
const FAINT = 1e-9
const closesAt = ratio => [20000, 30000, 40000, 50000, 60000, 70000, 80000, 100000].find(lux => ratio(lux) === 1)

/** One printed row: Rprot0, Ecl1, Rprot with a second protection, Ecl2, Rprot at night. */
const row = (ratio, night, ecl2) => [percent(ratio(FAINT, false)), closesAt(lux => ratio(lux, false)), percent(ratio(FAINT, true)), ecl2, percent(night)]
const common = { usage: OFFICE, storeIsExterior: false, poccZ: 0.5 }

function byHand (pmType, motorized, usage = OFFICE) {
  const at = (season, max, etpLux, hasSecondPM, ioccGpm = 1) =>
    computeManualRprot({ ...common, usage, pmType, motorized, hasSecondPM, etpLux, ioccGpm, saisonGpm: season, prevDayMaxOperativeC: max })
  return {
    occupied: ROWS.map(([season, max], i) => row((lux, second) => at(season, max, lux, second).rprotOccupiedShare, at(season, max, 0, false).rprotOccupiedShare,
      secondBlindLimit(usage, { pmType, gpmControl: 'manual', pmMotorized: motorized }, KEYS[i]))),
    empty: ROWS.map(([season, max]) => [0, -1].map(ioccGpm => percent(at(season, max, FAINT, false, ioccGpm).rprotUnoccupiedShare)))
  }
}

function overruled (pmType, detecPres, usage = OFFICE) {
  const at = (season, max, etpLux, hasSecondPM) => computeAutoRprot({ ...common, usage, pmType, detecPres, hasSecondPM, typeHorl: 1, etpLux, ioccZone: true, saisonGpm: season,
    prevDayMaxOperativeC: max, prevHourOperativeC: 20, pderogZ: 0.25, eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25 }).rprotDerogationShare
  return ROWS.map(([season, max], i) => row((lux, second) => at(season, max, lux, second), at(season, max, 0, false),
    secondBlindLimit(usage, { pmType, gpmControl: 'auto', pmDetecPres: detecPres }, KEYS[i])))
}

function venetians (usage) {
  const at = (saisonGpm, etpLux, ioccGpm) => computeManualRprot({ pmType: 'store_venitien', mode: 0, usage, hasSecondPM: false, etpLux, ioccGpm, saisonGpm, storeIsExterior: false })
  return ['winter', 'mid', 'summer'].map(season => [at(season, 14999, 1).rprotOccupiedShare, at(season, 15000, 1).rprotOccupiedShare, at(season, 0, 1).rprotOccupiedShare,
    at(season, 20000, 0).rprotUnoccupiedShare, at(season, 0, -1).rprotUnoccupiedShare].map(percent))
}

describe('shutters and blinds of offices (Annexe III §5.9.3.3)', () => {
  it('has the shutters of Figure 36', () => {
    expect(overruled('volet', false)).toEqual([[5, 80000, 5, 80000, 90], [5, 100000, 5, 80000, 90], [15, 80000, 30, 20000, 90], [20, 60000, 30, 20000, 90]])
    expect(overruled('volet', true)).toEqual([[5, 80000, 5, 80000, 90], [5, 100000, 5, 80000, 90], [15, 70000, 30, 20000, 90], [20, 50000, 30, 20000, 90]])
    expect(byHand('volet', false)).toEqual({
      occupied: [[10, 80000, 10, 60000, 30], [10, 100000, 10, 80000, 30], [10, 80000, 20, 40000, 30], [15, 60000, 20, 40000, 30]],
      empty: [[10, 30], [10, 30], [20, 30], [30, 30]]
    })
    expect(byHand('volet', true)).toEqual({
      occupied: [[5, 80000, 5, 60000, 70], [5, 100000, 5, 80000, 70], [15, 80000, 30, 30000, 70], [20, 60000, 30, 30000, 70]],
      empty: [[10, 70], [10, 70], [30, 70], [40, 70]]
    })
  })

  it('has the roller blinds of Figure 39, whose nights differ by season', () => {
    expect(overruled('store_enroulable', false)).toEqual([[10, 60000, 10, 80000, 15], [10, 80000, 20, 80000, 15], [25, 30000, 45, 20000, 20], [30, 30000, 50, 20000, 20]])
    expect(overruled('store_enroulable', true)).toEqual([[10, 60000, 10, 80000, 10], [10, 80000, 20, 80000, 10], [25, 20000, 45, 20000, 15], [30, 20000, 50, 20000, 15]])
    expect(byHand('store_enroulable', false)).toEqual({
      occupied: [[15, 60000, 10, 60000, 10], [15, 80000, 15, 80000, 10], [20, 40000, 35, 40000, 10], [25, 40000, 40, 40000, 10]],
      empty: [[15, 15], [15, 15], [25, 20], [30, 20]]
    })
    expect(byHand('store_enroulable', true)).toEqual({
      occupied: [[10, 60000, 10, 60000, 10], [10, 80000, 20, 80000, 10], [25, 30000, 45, 30000, 10], [30, 30000, 50, 30000, 10]],
      empty: [[10, 10], [10, 10], [30, 15], [40, 15]]
    })
  })

  it('has the Venetian blinds of Figure 42', () => {
    expect(venetians(OFFICE)).toEqual([[20, 60, 20, 40, 40], [10, 40, 10, 20, 20], [20, 70, 20, 40, 40]])
  })

  it('opens automatic shutters and blinds in summer nights (Figures 45 and 47)', () => {
    const hour = { ...common, pderogZ: 0.25, eclimAutoLux: 20000 }
    const shutter = (saisonGpm, etpLux, ioccZone, prevHourOperativeC) => percent(computeAutoRprot({ ...hour, pmType: 'volet', detecPres: false, hasSecondPM: false, typeHorl: 1,
      etpLux, ioccZone, saisonGpm, prevDayMaxOperativeC: 20, prevHourOperativeC, tophLimHighC: 26, tophLimLowC: 25 }).rprotAutoShare)
    const cells = (season, ioccZone) => [19999, 20000, 0].flatMap(lux => [27, 24].map(warm => shutter(season, lux, ioccZone, warm)))
    expect(['winter', 'mid', 'summer'].map(season => cells(season, true))).toEqual([[0, 0, 0, 0, 100, 100], [0, 0, 50, 0, 100, 100], [50, 0, 100, 75, 0, 0]])
    expect(['winter', 'mid', 'summer'].map(season => cells(season, false))).toEqual([[0, 0, 0, 0, 100, 100], [0, 0, 50, 0, 100, 100], [100, 75, 100, 75, 0, 0]])
    const venetian = (saisonGpm, etpLux, ioccZone) => percent(computeAutoVenetianRprot({ ...hour, typeHorl: 1, etpLux, ioccZone, saisonGpm }).rprotAutoShare)
    for (const occupied of [true, false]) {
      expect(['winter', 'mid', 'summer'].map(season => [19999, 20000, 0].map(lux => venetian(season, lux, occupied)))).toEqual([[0, 0, 100], [0, 50, 100], [100, 100, 0]])
    }
  })

  it('has the shutters and blinds of teaching (Figures 37, 40 and 43, pp. 198, 201 and 203)', () => {
    expect(overruled('volet', false, TEACHING)).toEqual([[5, 80000, 5, 80000, 20], [5, 100000, 5, 80000, 20], [15, 80000, 30, 20000, 20], [20, 60000, 30, 20000, 20]])
    expect(overruled('volet', true, TEACHING)).toEqual([[5, 80000, 5, 80000, 20], [5, 100000, 5, 80000, 20], [15, 70000, 30, 20000, 20], [20, 50000, 30, 20000, 20]])
    expect(byHand('volet', false, TEACHING)).toEqual({
      occupied: [[10, 80000, 10, 60000, 90], [10, 100000, 10, 80000, 90], [10, 80000, 20, 40000, 90], [15, 60000, 20, 40000, 90]],
      empty: [[10, 60], [10, 60], [20, 60], [30, 60]]
    })
    expect(byHand('volet', true, TEACHING)).toEqual({
      occupied: [[5, 80000, 5, 60000, 90], [5, 100000, 5, 80000, 90], [15, 80000, 30, 30000, 90], [20, 60000, 30, 30000, 90]],
      empty: [[10, 90], [10, 90], [30, 90], [40, 90]]
    })
    expect(overruled('store_enroulable', false, TEACHING)).toEqual([[10, 60000, 10, 80000, 15], [10, 80000, 20, 80000, 15], [25, 30000, 45, 20000, 15], [30, 30000, 50, 20000, 15]])
    expect(overruled('store_enroulable', true, TEACHING)).toEqual([[10, 60000, 10, 80000, 10], [10, 80000, 20, 80000, 10], [25, 20000, 45, 20000, 10], [30, 20000, 50, 20000, 10]])
    expect(byHand('store_enroulable', false, TEACHING)).toEqual({
      occupied: [[15, 60000, 10, 60000, 10], [15, 80000, 15, 80000, 10], [20, 40000, 35, 40000, 10], [25, 40000, 40, 40000, 10]],
      empty: [[15, 10], [15, 10], [25, 10], [30, 10]]
    })
    expect(byHand('store_enroulable', true, TEACHING)).toEqual({
      occupied: [[10, 60000, 10, 60000, 10], [10, 80000, 20, 80000, 10], [25, 30000, 45, 30000, 10], [30, 30000, 50, 30000, 10]],
      empty: [[10, 10], [10, 10], [30, 10], [40, 10]]
    })
    expect(venetians(TEACHING)).toEqual([[20, 60, 20, 40, 90], [10, 40, 10, 20, 90], [20, 70, 20, 40, 90]])
  })

  it('refuses a use whose tables it does not have', () => {
    expect(() => computeManualRprot({ ...common, usage: 29, pmType: 'volet', motorized: false, hasSecondPM: false, etpLux: 0, ioccGpm: 1, saisonGpm: 'winter' })).toThrow(/usage 29/)
  })

  it('counts an empty office as empty at night, also in the evening light and at weekends (Eqs. 50 to 53)', () => {
    // Day 1 is a Monday. The table of p. 1755 has people in hours 9 to 18, so from 8:00 to 18:00. Homes keep their absence by day.
    const day = (usage, d) => Array.from({ length: 24 }, (_, hour) => occupancyForShutters(usage, d, hour))
    expect(day(OFFICE, 1)).toEqual([...Array(8).fill(-1), ...Array(10).fill(1), ...Array(6).fill(-1)])
    expect(day(OFFICE, 6)).toEqual(Array(24).fill(-1))
    expect(day(1, 1).filter(value => value === 0).length).toBe(8)
    expect(day(1, 360)).toEqual(Array(24).fill(-1))
  })
})
