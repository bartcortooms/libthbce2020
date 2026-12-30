// The energy and the Cep of teaching (uses 4, 5 and 7), and of several groups of one zone (AMB-489 and AMB-490). Everything is invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { iterationAtLegalHourOfYear } from '../dist/method/core/calendar/conventional-calendar.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { lampFactorsOf } from '../dist/method/core/lighting/office-lamps.js'
import { liftYear, OFFICE_LIFT_NIGHT_S, tripsOf } from '../dist/method/core/lifts.js'
import { calculateOfficeCep } from '../dist/method/indicators/cep/office-cep.js'
import { prepareLiftsOfOffices } from '../dist/method/simulation/office-lifts.js'
import { officeTimetable } from '../dist/method/simulation/office-thc.js'
import { equipment, groupId, office } from './office-of-the-specification.js'

const copy = value => globalThis.structuredClone(value), weather = teachingClimate(siteOf(office)), all = ['dh', 'finalEnergy', 'cep', 'cepNr']
const kinds = { 3: undefined, 4: ['CLASSROOM', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'], 5: ['CLASSROOM', 'LIBRARY', 'CIRCULATION', 'SANITARY'], 7: ['CLASSROOM', 'LECTURE_HALL', 'CIRCULATION', 'SANITARY'] }
const surfaces = ['walls', 'roofs', 'floors', 'windows', 'linearThermalBridges']
/** The offices of the specification in this use, `factor` times as large with heaters and a tank `factor` times as large. The fans of a shared unit stay those of the whole. */
function part(usage, { id = groupId, factor = 1, sharedAs, change = {} } = {}) {
  const { building, bbio, ...rest } = copy(office), [{ groups: [own], ...zone }] = building.zones, { hotWater, ...others } = copy(equipment)
  if (kinds[usage]) own.roomLighting.locals.forEach((room, i) => { room.type = kinds[usage][i]; delete room.lamps.desk })
  const { unit } = others.ventilation, side = ({ terminals, ducts }) => ({ ducts, terminals: terminals.map(one => ({ ...one, flowInUse: factor * one.flowInUse })) })
  others.ventilation.unit = { ...unit, supply: side(unit.supply), extract: side(unit.extract), ...(sharedAs ? { sharedAs } : {}), ...change.unit }
  others.heating.nominalPowerW *= factor
  const tank = { ...hotWater, volumeL: factor * hotWater.volumeL, nominalPowerW: factor * hotWater.nominalPowerW, loss: { status: 'CERTIFIED', wattsPerKelvin: factor }, pipes: { ...hotWater.pipes, lengthM: 20 * factor } }
  const piece = item => ({ ...item, ...(item.groupId ? { groupId: id } : { groupIds: [id] }), ...(item.area ? { area: factor * item.area } : { length: factor * item.length }) })
  return { ...rest, dhFiling: { permitDepositDate: '2026-06-01', category: 1 }, officeEquipment: { ...others, hotWater: tank, ...change.equipment },
    bbio: { ...bbio, initialHumidity: bbio.initialHumidity.map(start => ({ ...start, groupId: id })) },
    building: { ...building, regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: factor * building.regulatoryReferenceSurface.value },
      envelope: { ...building.envelope, ...Object.fromEntries(surfaces.map(name => [name, building.envelope[name].map(piece)])) },
      zones: [{ ...zone, usage, groups: [{ ...own, id, area: factor * own.area, volume: factor * own.volume }] }] } }
}
const study = declaration => compileBioclimatic(declaration, weather), together = (declarations, options) => simulateGroups(declarations.map(study), options)
const uses = ['heating', 'cooling', 'hotWater', 'lighting', 'ventilation', 'pumps', 'lifts']

describe('the timetable of the energy', () => {
  it.each([4, 5, 7])('of use %i has the setpoints of its sheet, each with its own state', usage => {
    const use = useScenario(usage), { at, heatingC, coolingC } = officeTimetable(usage), cold = officeTimetable(usage, 'coolingState'), heating = { 1: heatingC, 0: 16, [-1]: 7 }, cooling = { 1: coolingC, 0: 30, [-1]: 30 }
    expect([heatingC, coolingC]).toEqual([19, 26])
    for (let i = 0; i < 8760; i++) {
      const hour = at(i)
      expect([hour.heating, hour.cooling]).toEqual([heating[hour.selector], cooling[cold.at(i).selector]])
    }
    expect(use.occupiedHoursOfWeek()).toBe(officeTimetable(usage).referenceWeekOccupiedHours)
  })
  it('of higher education has people on Saturday morning, when offices have none', () => {
    // Saturday 6 January, 10 h: the first day of the conventional year is a Monday.
    const saturday = iterationAtLegalHourOfYear(5 * 24 + 10)
    expect([officeTimetable(7).at(saturday).occupied, officeTimetable().at(saturday).occupied]).toEqual([true, false])
  })
})

describe('the lifts of teaching', () => {
  const plain = { id: 'a', kind: 'GEARLESS', loadKg: 630, speedMPerS: 1, travelM: 6, floors: 2, balance: 0.5, standby: { powerW: 100 } }
  const most = usage => Math.max(...Array.from({ length: 8760 }, (_, i) => useScenario(usage).people(1 + Math.floor(i / 24), i % 24)))
  it.each([[4, 804], [5, 1206], [7, 1608]])('of use %i make %d trips a year for each person (Table 310)', (usage, trips) => {
    const hour = prepareLiftsOfOffices([plain], 1000, usage), year = liftYear({ ...plain, zones: ['z'] }, trips * 1000 * most(usage), OFFICE_LIFT_NIGHT_S)
    const total = Array.from({ length: 8760 }, (_, i) => hour(i)).reduce((sum, value) => sum + value, 0)
    // The moves outside the 364 days with a week, and the difference between a day of the clock and one of the timetable, are small.
    expect(Math.abs(total / (year.movingWh + year.stillWh) - 1)).toBeLessThan(0.02)
  })
})

it('has the lump sum of its use for cooling (Table 335)', () => {
  // By hand, from 350 to 750 °C·h: 0.016 × 400 for primary schools and 0.009 × 400 for the others.
  const cep = usage => calculateOfficeCep({ usage, electricityWh: { heating: 0, cooling: 0, hotWater: 0, lighting: 0, ventilation: 0, pumps: 0 }, usefulAreaM2: 200, degreeHours: 750, highestDegreeHours: 900, climateZone: 'H1b', altitude: 100 }).cep
  expect([4, 5, 7].map(cep)).toEqual([expect.closeTo(6.4, 12), expect.closeTo(3.6, 12), expect.closeTo(3.6, 12)])
})

describe('a school with a permit from before 1 May 2026 (AMB-491)', () => {
  const lift = { id: 'a', kind: 'GEARLESS', loadKg: 630, speedMPerS: 1, travelM: 6, floors: 2, balance: 0.5, standby: { powerW: 100 } }
  const of = async (usage, permitDepositDate) => {
    const declaration = part(usage, { change: { equipment: { lifts: [lift] } } })
    declaration.dhFiling.permitDepositDate = permitDepositDate
    return (await simulate(study(declaration), { indicators: ['cep', 'finalEnergy'] })).office
  }
  it.each([[4, 0.016, 0.016], [5, 0.016, 0.009]])('of use %i has the lump sum and the lifts of the edition before', async (usage, before, after) => {
    const [old, last, first] = await Promise.all(['2025-03-01', '2026-04-30', '2026-05-01'].map(date => of(usage, date)))
    expect(old.cep.value).toBe(last.cep.value)
    expect([last, first].map(({ cep }) => cep.detail.coolingLumpSum.primaryPerDegreeHour)).toEqual([before, after])
    // By hand: 800 and 1200 trips instead of 804 and 1206. Fewer trips use less, and a waiting lift hides the most of it.
    const lifts = [last, first].map(({ finalEnergy }) => finalEnergy.detail.uses.lifts)
    expect(lifts[0]).toBeLessThan(lifts[1])
    expect(lifts[0] / lifts[1]).toBeGreaterThan(800 / 804 - 1e-9)
  }, 90000)
  it('has the lamps of a rest room in a primary school at 0.80 and not at 0.60', () => {
    expect(['BEFORE_MAY_2026', 'FROM_MAY_2026', undefined].map(edition => lampFactorsOf(4, 'REST_ROOM', edition)[1])).toEqual([0.8, 0.6, 0.6])
    expect(lampFactorsOf(4, 'CLASSROOM', 'BEFORE_MAY_2026')).toEqual(lampFactorsOf(4, 'CLASSROOM'))
  })
  it('follows the date in the rooms too', async () => {
    const lit = async date => {
      const declaration = part(4), [, room] = declaration.building.zones[0].groups[0].roomLighting.locals
      declaration.dhFiling.permitDepositDate = date
      room.type = 'REST_ROOM'
      room.lamps.presenceControl = 1
      return (await simulate(study(declaration), { indicators: ['finalEnergy'] })).office.finalEnergy.detail.uses.lighting
    }
    expect(await lit('2026-04-30')).toBeGreaterThan(await lit('2026-05-01'))
  }, 60000)
  it('has the trips of its edition, and offices those of 2026', () => expect([4, 5, 7, 3].map(usage => tripsOf(usage, 'BEFORE_MAY_2026'))).toEqual([800, 1200, 1608, 1731.9]))
})

describe.each([4, 5, 7])('teaching of use %i', usage => {
  it('has the energy of all uses and a Cep', async () => {
    const { office: found, dh } = await simulate(study(part(usage)), { indicators: all }), { detail } = found.finalEnergy
    for (const use of ['heating', 'hotWater', 'lighting', 'ventilation']) expect(detail.uses[use], use).toBeGreaterThan(0)
    const lump = (usage === 4 ? 0.016 : 0.009) * Math.max(0, Math.min(dh.value, 900) - 350), { climateAltitudeFactor = 1 } = found.cep.detail.coolingLumpSum
    const area = office.building.zones[0].groups[0].area
    expect(found.cep.value).toBeCloseTo(2.3 * uses.reduce((sum, use) => sum + detail.uses[use], 0) / area + lump * climateAltitudeFactor, 6)
  }, 60000)
})

describe.each([3, 7])('several groups of use %i', usage => {
  let whole
  beforeAll(async () => { whole = await simulate(study(part(usage)), { indicators: all }) }, 60000)

  it('have the energy of the whole in two alike parts of 30 and 70 % on one unit', async () => {
    // By hand: both parts are always as warm as each other, so each asks for its share of everything, and the fans of the unit are shared by the air (Eq. 570).
    const report = await together([['a', 0.3], ['b', 0.7]].map(([id, factor]) => part(usage, { id, factor, sharedAs: 'unit' })), { indicators: all })
    report.groups.forEach(({ office: found }, i) => {
      for (const use of uses) expect(found.finalEnergy.detail.uses[use], use).toBeCloseTo([0.3, 0.7][i] * whole.office.finalEnergy.detail.uses[use], 3)
      expect(found.cep.value).toBeCloseTo(whole.office.cep.value, 5)
    })
    expect(report.finalEnergy.value).toBeCloseTo(whole.office.finalEnergy.value, 2)
    expect(report.cep.value).toBeCloseTo(whole.office.cep.value, 5)
    expect(report.cepNr.value).toBeCloseTo(whole.office.cepNr.value, 5)
  }, 90000)

  it('have the energy of a study alone when there is one group', async () => {
    const { groups: [one], cep } = await together([part(usage)], { indicators: all })
    expect(one.office).toEqual(whole.office)
    expect(cep).toEqual({ status: 'computed', value: whole.office.cep.value, unit: 'kWhep/m²/year' })
  }, 60000)
})

it('weighs the Cep of unlike groups by their floor area (Eqs. 2412 to 2414)', async () => {
  const report = await together([part(7, { id: 'a', factor: 0.25 }), part(7, { id: 'b', factor: 0.75, change: { equipment: { ventilation: { unit: 'NONE', extractOnly: [], airingByHand: 'NONE' } } } })], { indicators: ['cep', 'finalEnergy'] })
  const [a, b] = report.groups.map(({ office: { cep } }) => cep.value)
  expect(Math.abs(a - b)).toBeGreaterThan(1)
  expect(report.cep.value).toBeCloseTo(0.25 * a + 0.75 * b, 9)
  expect(report.finalEnergy.value).toBeCloseTo(report.groups.reduce((sum, { office: { finalEnergy } }) => sum + finalEnergy.value, 0), 6)
}, 90000)

it('refuses what several groups do not share yet, for their consumption and not for their DH', async () => {
  const lifts = [{ id: 'a', kind: 'GEARLESS', loadKg: 630, speedMPerS: 1, travelM: 6, floors: 2, balance: 0.5, standby: 'DEFAULT' }], pair = change => ['a', 'b'].map(id => part(7, { id, factor: 0.5, change }))
  await expect(together(pair({ equipment: { lifts } }), { indicators: ['cep'] })).rejects.toThrow(/lifts of several groups/)
  await expect(together(pair({ equipment: { hotWater: { kind: 'NONE_IN_THE_PROJECT' } } }), { indicators: ['cep'] })).rejects.toThrow(/one tank for a building/)
  await expect(together(pair({}), { indicators: ['bbio'] })).rejects.toThrow(/Select from dh/)
  const coil = ['a', 'b'].map(id => part(7, { id, factor: 0.5, sharedAs: 'unit', change: { unit: { preheating: { outdoorBelowC: 15, supplyC: 18 } } } }))
  const { groups, cep } = await together(coil, { indicators: ['finalEnergy', 'cep'] })
  expect(cep).toMatchObject({ status: 'unsupported', reasons: [{ inputPaths: ['officeEquipment.ventilation.unit'] }] })
  expect(groups[0].office).toBeUndefined()
}, 60000)

it('needs the other groups of a shared unit', async () => {
  const { office: { finalEnergy } } = await simulate(study(part(7, { sharedAs: 'unit' })), { indicators: ['finalEnergy'] })
  expect(finalEnergy).toMatchObject({ status: 'unsupported', reasons: [{ inputPaths: ['officeEquipment.ventilation.unit.sharedAs'] }] })
})
