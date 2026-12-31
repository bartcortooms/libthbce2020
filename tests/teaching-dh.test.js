// The summer comfort (DH) of teaching (uses 4, 5 and 7), and one ventilation unit for several groups (AMB-485 to AMB-487). Everything is invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { prepareOfficeVentilation } from '../dist/method/core/ventilation/office-ventilation.js'
import { equipment, groupId, office } from './office-of-the-specification.js'

const copy = value => globalThis.structuredClone(value), weather = teachingClimate(siteOf(office))
const kinds = { 4: ['CLASSROOM', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'], 5: ['CLASSROOM', 'LIBRARY', 'CIRCULATION', 'SANITARY'], 7: ['CLASSROOM', 'LECTURE_HALL', 'CIRCULATION', 'SANITARY'] }
const surfaces = ['walls', 'roofs', 'floors', 'windows', 'linearThermalBridges']
/** The offices of the specification as teaching, `factor` times as large. The fans stay those of the whole. */
function teaching(usage, { id = groupId, factor = 1, sharedAs, change = {}, water = true } = {}) {
  const { building, bbio, ...rest } = copy(office), [{ groups: [own], ...zone }] = building.zones, { hotWater, ...others } = copy(equipment)
  own.roomLighting.locals.forEach((room, i) => { room.type = kinds[usage][i]; delete room.lamps.desk })
  const { unit } = others.ventilation, side = ({ terminals, ducts }) => ({ ducts, terminals: terminals.map(one => ({ ...one, flowInUse: factor * one.flowInUse })) })
  others.ventilation.unit = { ...unit, supply: side(unit.supply), extract: side(unit.extract), ...(sharedAs ? { sharedAs } : {}), ...change.unit }
  const part = item => ({ ...item, ...(item.groupId ? { groupId: id } : { groupIds: [id] }), ...(item.area ? { area: factor * item.area } : { length: factor * item.length }) })
  return { ...rest, dhFiling: { permitDepositDate: '2026-06-01', category: 1 }, officeEquipment: { ...others, ...(water ? { hotWater } : {}), ...change.equipment },
    bbio: { ...bbio, initialHumidity: bbio.initialHumidity.map(start => ({ ...start, groupId: id })) },
    building: { ...building, regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: factor * building.regulatoryReferenceSurface.value },
      envelope: { ...building.envelope, ...Object.fromEntries(surfaces.map(name => [name, building.envelope[name].map(part)])) },
      zones: [{ ...zone, usage, groups: [{ ...own, id, area: factor * own.area, volume: factor * own.volume }] }] } }
}
const study = declaration => compileBioclimatic(declaration, weather)
const together = (declarations, options) => simulateGroups(declarations.map(study), options)

describe('the DH of teaching', () => {
  it.each([[4, 900], [5, 900], [7, 900]])('has a value and a maximum in use %i', async (usage, maximum) => {
    const { dh, limits } = await simulate(study(teaching(usage)), { indicators: ['dh'] })
    expect(dh.status).toBe('computed')
    expect(dh.value.value ?? dh.value).toBeGreaterThan(0)
    expect(limits.dh.value.dhMaxRaw ?? limits.dh.value).toBeDefined()
    expect(JSON.stringify(limits.dh)).toContain(String(maximum))
  }, 60000)

  it('has the maxima of the annexe (Chapter III.IV)', () => {
    const maximum = (usage, permitDepositDate, category, climateZone = 'H1a', airConditioned = false) => {
      const found = calculateOfficeDhMaximum({ usage, partId: 'part', permitDepositDate, category, climateZone, airConditioned })
      return found?.dhMaxRaw
    }
    for (const usage of [4, 5]) {
      expect([maximum(usage, '2022-07-01', 1), maximum(usage, '2022-07-01', 1, 'H2d', true), maximum(usage, '2022-07-01', 1, 'H2d'), maximum(usage, '2022-07-01', 2)]).toEqual([900, 1800, 900, 2200])
    }
    expect([maximum(7, '2026-05-01', 1), maximum(7, '2026-05-01', 1, 'H3', true), maximum(7, '2026-05-01', 2)]).toEqual([900, 2200, 2400])
    expect(() => maximum(7, '2026-04-30', 1)).toThrow(/higher education needs a real filing date from 2026-05-01/)
    // Without a category the maximum is not known, and the date is still checked.
    expect(maximum(4, '2022-07-01')).toBeUndefined()
    expect(() => maximum(4, '2022-06-30')).toThrow(/schools needs a real filing date/)
    expect(() => maximum(4, '2022-06-30', 1)).toThrow(/schools needs a real filing date from 2022-07-01/)
  })

  it.each([4, 7])('has the closest rules of offices (use %i)', async usage => {
    const dhOf = async equipment => (await simulate(study(teaching(usage, { change: { equipment } })), { indicators: ['dh'] })).dh
    const [published, closest] = [await dhOf({}), await dhOf({ comfortProfile: 'closest' })]
    expect(closest.value).not.toBe(published.value)
    expect(closest.detail.calculationBasis.rules.map(({ id }) => id)).toContain('ROOM_DAYLIGHT_DIVIDED_TWICE')
  }, 60_000)
})

describe('several groups of a zone', () => {
  it.each([4, 5])('have in schools (use %i) the DH of the whole when they are alike', async usage => {
    // By hand: two parts of 30 and 70 % on one unit are always as warm as each other.
    const { dh } = await simulate(study(teaching(usage, { water: false })), { indicators: ['dh'] })
    const { groups } = await together([['a', 0.3], ['b', 0.7]].map(([id, factor]) => teaching(usage, { id, factor, sharedAs: 'unit', water: false })))
    for (const group of groups) expect(group.dh.value).toBeCloseTo(dh.value, 6)
  }, 60000)
  it.each([26, 27])('are refused for canteens (use %i), which have a Bbio only', async usage => {
    const canteen = id => {
      const { officeEquipment, ...rest } = teaching(7, { id, factor: 0.5 }), [zone] = rest.building.zones
      delete rest.dhFiling
      zone.usage = usage
      zone.groups[0].roomLighting.locals = [['RESTAURANT', 0.7], ['KITCHEN', 0.2], ['SERVICE_ROOM', 0.1]].map(([type, areaRatio]) => ({ id: type, type, areaRatio, daylightAccessRatio: 0.5 }))
      return { officeEquipment, rest }
    }
    const { officeEquipment, rest } = canteen('a')
    expect(() => study({ ...rest, officeEquipment })).toThrow(/Only a study of offices or teaching has this field/)
    await expect(together([rest, canteen('b').rest])).rejects.toThrow(/canteens \(uses 26 and 27\) have a Bbio only/)
  })
})

describe('one ventilation unit for several groups', () => {
  let whole
  beforeAll(async () => { whole = await simulate(study(teaching(7, { water: false })), { indicators: ['dh'] }) }, 60000)

  it('gives two alike parts of 30 and 70 % the DH of the whole', async () => {
    // By hand: both parts are always as warm as each other, so the unit draws the air of the whole and its fans warm it as much.
    const { groups } = await together([['a', 0.3], ['b', 0.7]].map(([id, factor]) => teaching(7, { id, factor, sharedAs: 'unit', water: false })))
    for (const { dh } of groups) expect(dh.value).toBeCloseTo(whole.dh.value, 6)
  }, 60000)

  it('is refused when its groups do not declare the same machine, or when it has one group', async () => {
    const pair = fans => ['a', 'b'].map((id, i) => teaching(7, { id, factor: 0.5, sharedAs: 'unit', water: false, change: { unit: i === 0 ? {} : { fans } } }))
    await expect(together(pair({ supply: { inUseW: 1, whenEmptyW: 0 }, extract: { inUseW: 1, whenEmptyW: 0 } }))).rejects.toThrow(/same machine/)
    await expect(together([teaching(7, { id: 'a', sharedAs: 'unit', water: false })])).rejects.toThrow(/No other group/)
    const { dh } = await simulate(study(teaching(7, { sharedAs: 'unit', water: false })), { indicators: ['dh'] })
    expect(dh).toMatchObject({ status: 'unsupported', reasons: [{ inputPaths: ['officeEquipment.ventilation.unit.sharedAs'] }] })
  }, 60000)

  /** Two groups on one unit for an hour, without leaks or losses of the ducts. */
  function hourOf(indoors, { drawn = [300, 100], blown = [100, 300], fans = 0, extra, seasons = [true, true], cooled = [false, false], evaporation = 'NONE', outdoor = 10 } = {}) {
    const ducts = { leakageClass: 'A', areaM2: 0, shareInHeatedVolume: 1, resistanceM2KPerW: 1 }, side = flow => ({ ducts, terminals: [{ id: 't', flowInUse: flow, flowWhenEmpty: 0, control: 'NONE', excess: 1, ...(extra ? { extraFlow: flow } : {}) }] })
    const fan = { inUseW: fans, whenEmptyW: 0, ...(extra ? { extraW: fans } : {}) }
    const years = indoors.map((_, i) => prepareOfficeVentilation({ extractOnly: [], airingByHand: 'NONE', unit: { sharedAs: 'unit', supply: side(blown[i]), extract: side(drawn[i]), ductAmbientReductionFactor: 1, fans: { supply: fan, extract: fan },
      exchanger: { efficiency: 0.5, efficiencyStatus: 'CERTIFIED', electricalPowerW: 0, bypass: 'NONE' }, evaporativeCooling: evaporation, extraVentilation: extra ?? 'NONE' } }))
    const groups = years.map((year, i) => year.onUnit({ hour: 1, inUse: true, legalHour: 2, heatingSeason: false, coolingSeason: seasons[i], isCooled: cooled[i], previousOperativeC: indoors[i],
      externalAir: { temperature: outdoor, humidityRatio: 0.005, humidityRatioProvenance: 'test', density: 1.2 }, previousAir: { temperature: indoors[i], humidityRatio: 0.007, density: 1.2 } }))
    return years.map((year, own) => year.advance(groups[own].now, { groups, own }).unit)
  }

  it('leaves the season of the unit to the groups with cooling, if there are any (Eqs. 410 and 411)', () => {
    const evaporates = more => hourOf([30, 30], { evaporation: { roomsAboveC: 24 }, outdoor: 32, ...more })[0].evaporates
    expect(evaporates({ seasons: [false, true] })).toBe(true)
    expect(evaporates({ seasons: [false, true], cooled: [true, false] })).toBe(false)
    expect(evaporates({ seasons: [true, false], cooled: [true, false] })).toBe(true)
  })

  it('mixes the stale air by the mass that each group gives (Eq. 472)', () => {
    const kg = (flow, celsius) => flow / (celsius + 273.15), [warm, cool] = hourOf([30, 20])
    const mixed = (30 * kg(300, 30) + 20 * kg(100, 20)) / (kg(300, 30) + kg(100, 20))
    for (const { stale, supplied } of [warm, cool]) {
      expect(stale).toBeCloseTo(mixed, 3)
      expect(supplied).toBeCloseTo(10 + 0.5 * (stale - 10), 9)
    }
  })

  it('shares its electricity by the air that each group gets (Eq. 570)', () => {
    const [first, second] = hourOf([25, 25], { fans: 100 })
    expect(first.electricityW + second.electricityW).toBeCloseTo(200, 9)
    expect(first.electricityW).toBeCloseTo(50, 9)
  })

  it('starts extra ventilation by the warmest group and stops it by the coolest (Eqs. 771 and 772)', () => {
    const settings = { startHour: 22, endHour: 6, startsAboveC: 24, stopsBelowC: 20, smallestDifferenceK: 2, outdoorAboveC: 5 }
    const extra = { when: 'SUMMER_NIGHTS', summer: settings, restOfYear: settings }, runs = (indoors, seasons) => hourOf(indoors, { extra, seasons }).map(({ extraVentilation }) => extraVentilation)
    expect(runs([25, 21])).toEqual([true, true])
    expect(runs([25, 19])).toEqual([false, false])
    expect(runs([23, 21])).toEqual([false, false])
    // Eqs. 762 and 765: only when all groups are in their season.
    expect(runs([25, 21], [true, false])).toEqual([false, false])
  })
})
