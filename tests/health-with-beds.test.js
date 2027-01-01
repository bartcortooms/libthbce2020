// Residential care (use 19 of Annexe III Tableau 4) and the night part of health establishments (use 20), AMB-674 and AMB-675. They go the way of
// hotels at night, so only what differs stands here. Everything is invented.
import { expect, it } from 'vitest'
import { bbioCeilingOf, cepCeilingsOf, compileBioclimatic, importRseeOfficeGroups, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { peopleSleepIn } from '../dist/method/core/building/types.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { tripsOf } from '../dist/method/core/lifts.js'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { blindFamilyOf } from '../dist/method/core/solar/gpm-families.js'
import { fanActivityRatio } from '../dist/method/core/thermal-model/dh-ceiling-fan.js'
import { airCrossesInWinter } from '../dist/method/core/ventilation/infiltration-calculator.js'
import { resolveSurventilationTraversant } from '../dist/method/core/ventilation/surventilation-traversance.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { assumesHeaters, lengthOf, waterOfUse } from '../dist/method/simulation/office-hot-water.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'
import { equippedFile } from './rsee-teaching-file.js'

const CARE = 19, HOSPITAL = 20, both = [CARE, HOSPITAL], day = 7 * 9 + 1
const near = values => values.map(value => expect.closeTo(value, 9))
const compiled = declaration => compileBioclimatic(declaration, teachingClimate(siteOf(declaration)))
const equipped = use => { const own = part(use); delete own.officeEquipment.start; return own }

it('always has people, and the gains and lamps of the workbook', () => {
  const hours = Array.from({ length: 24 }, (_, hour) => hour)
  for (const use of both) for (const date of [day, day + 6]) expect(hours.every(hour => useScenario(use).isOccupied(date, hour) && useScenario(use).heatingSetpoint(date, hour) === 21), `${use}`).toBe(true)
  // Chapter 15: at 3 h only the bedrooms have people, half of the floor, and 0.7 of them.
  expect(useScenario(CARE).gains(day, 3).occupantsWPerM2).toBeCloseTo(0.5 * 0.063 * 90 * 0.7, 9)
  expect([2, 4, 5, 20, 21].map(hour => useScenario(HOSPITAL).lighting(day, hour))).toEqual([0.35, 0.35, 1, 1, 0.35])
})

it('has the values of its use in the tables of the method', () => {
  expect(both.map(use => [20, 3].map(hour => bbioVentilationFlowsWithRooms(use, 'a', 300, day, hour).supply))).toEqual([near([1350, 1350]), near([1350, 1350])])
  // Tableau 78: 2 W/m² for each 100 lux, times C1.
  const light = use => type => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, use, 'room')
  expect(['BEDROOM', 'COMMON_ROOM', 'CIRCULATION', 'SERVICE_ROOM'].map(light(CARE))).toEqual(near([1.4, 7.5, 4, 0.2]))
  expect(['BEDROOM', 'CARE_ROOM', 'PRODUCTION_AREA', 'SHOWERS'].map(light(HOSPITAL))).toEqual(near([1.4, 10, 9.5, 2.6]))
  // Tableaux 4, 22, 43, 310, 279 and 257, and §9.24.2.
  const facts = use => [peopleSleepIn(use), airCrossesInWinter(use), resolveSurventilationTraversant(use, { id: 'group' }), tripsOf(use), waterOfUse(use).network.coldPlugsPerHour ?? 2, assumesHeaters(use), fanActivityRatio(use, 'DAY'), fanActivityRatio(use, 'NIGHT')]
  expect(both.map(facts)).toEqual([[true, false, false, 2190, 2, false, 0.6, 0.5], [true, true, false, 4380, 2, false, 0.75, 0.45]])
  expect(both.map(use => [useScenario(use).hotWaterLitresPerM2AndWeek, figure34UsageParameters(use)])).toEqual([[2.8, { pocc: 0.8, pderog: 0.25 }], [1.68, { pocc: 0.8, pderog: 0.25 }]])
  // Eq. 1729: 6 m for 80 m² as in homes, and 0.05 m for each m².
  expect([...both, 8].map(use => lengthOf({ lengthM: 'DEFAULT' }, 160, use))).toEqual(near([12, 8, 8]))
  // Figures 37-2, 40-2 and 43-2.
  const [homes, offices, hospital] = [1, 3, HOSPITAL].map(blindFamilyOf)
  expect(blindFamilyOf(CARE)).toBe(homes)
  expect([hospital.store_enroulable, hospital.venetian, hospital.automatic]).toEqual([offices.store_enroulable, homes.venetian, offices.automatic])
})

it('has the maxima of the regulation from 1 May 2026', () => {
  const facts = (usage, climateZone = 'H1a', altitude = 0) => ({ permitDepositDate: '2026-05-01', usage, climateZone, altitude })
  const energy = given => { const { cep, cepNr } = cepCeilingsOf(given); return [cep.maximum, cepNr.maximum] }
  expect([facts(CARE), facts(CARE, 'H2d', 900), facts(HOSPITAL), facts(HOSPITAL, 'H2b', 900)].map(given => bbioCeilingOf(given).maximum)).toEqual(near([174 * 1.1, 174 * 1.2, 164 * 1.05, 164 * 1.4]))
  expect([facts(CARE), facts(CARE, 'H2c'), facts(HOSPITAL), facts(HOSPITAL, 'H1c', 900)].map(energy)).toEqual([near([252 * 1.1, 190 * 1.1]), near([252 * 0.95, 190 * 0.95]), near([302 * 1.05, 274 * 1.05]), near([302 * 1.15, 274 * 1.15])])
  const dh = (usage, category, more = {}) => calculateOfficeDhMaximum({ usage, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...more })?.dhMaxRaw
  for (const usage of both) expect([dh(usage, 1), dh(usage, 1, { climateZone: 'H3', airConditioned: true }), dh(usage, 2), dh(usage, 3)]).toEqual([900, 2400, 2600, undefined])
})

it.each(both)('has a Bbio, a DH and a Cep (use %i), with the limit of comfort of a home at night in residential care alone', async use => {
  const study = compiled(equipped(use)), fast = await loadFast(), { bbio, dh, limits, hours, office: { cep } } = await simulate(study, { indicators: ['bbio', 'dh', 'cep'], hours: Array.from({ length: 8760 }, (_, hour) => hour) })
  expect([bbio.value > 0, dh.value > 0, cep.value > 0, limits.dh.value.dhMaxRaw]).toEqual([true, true, true, 900])
  for (const [figure, value] of Object.entries({ bbio: bbio.value, dh: dh.value, cep: cep.value })) expect(fast[figure](study)[figure], figure).toBeCloseTo(value, 5)
  // Eq. 2544, p. 1401: 26 °C while people sleep. By day the limit rises after warm days.
  const limit = at => Math.max(...hours.comfort.filter((_, hour) => at(hour % 24)).map(({ rawComfortC }) => rawComfortC))
  expect(limit(hour => hour > 9 && hour < 19)).toBeGreaterThan(26.1)
  if (use === CARE) expect(limit(hour => hour < 3)).toBeCloseTo(26, 9)
  else expect(limit(hour => hour < 3)).toBeGreaterThan(26.1)
}, 90000)

it.each([[CARE, false], [HOSPITAL, true]])('is read from a study file (use %i)', (use, hasLamps) => {
  const { declaration, blockers } = importRseeOfficeGroups(equippedFile(use, [1])).groups[0], { usage, infiltrationGeometry, groups: [{ roomLighting: { locals } }] } = declaration.building.zones[0]
  expect([usage, blockers, infiltrationGeometry.winterTraversant]).toEqual([use, [], hasLamps])
  expect(locals.find(({ type }) => type === 'BEDROOM').lamps !== undefined).toBe(hasLamps)
})
