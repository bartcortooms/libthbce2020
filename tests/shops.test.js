// Shops (use 17 of Annexe III Tableau 4), AMB-664. They go the way of offices, and their large sales areas that of a sports hall. Only what differs stands here.
// Everything is invented.
import { expect, it } from 'vitest'
import { bbioCeilingOf, cepCeilingsOf, compileBioclimatic, simulate, simulateGroups, siteOf, teachingClimate, withBbioProfile } from 'libthbce2020'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { tripsOf } from '../dist/method/core/lifts.js'
import { installedLampsWPerM2 } from '../dist/method/core/lighting/office-lamps.js'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { wrongWindowLights } from '../dist/method/core/lighting/window-rooms.js'
import { bbioThresholdOfUse } from '../dist/method/core/regulatory/bbio-ceilings-of-uses.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { blindFamilyOf } from '../dist/method/core/solar/gpm-families.js'
import { fanActivityRatio } from '../dist/method/core/thermal-model/dh-ceiling-fan.js'
import { resolveSurventilationTraversant } from '../dist/method/core/ventilation/surventilation-traversance.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { assumesHeaters, waterOfUse } from '../dist/method/simulation/office-hot-water.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'

const SHOP = 17, monday = 64, saturday = monday + 5, sunday = monday + 6, use = useScenario(SHOP), hours = Array.from({ length: 24 }, (_, hour) => hour)
const near = values => values.map(value => expect.closeTo(value, 9))

it('is open from Monday to Saturday, and has air and light for half of the hour before (Eqs. 45 and 54)', () => {
  const when = test => hours.filter(test)
  expect([use.occupiedHoursOfWeek(), when(hour => use.isOccupied(monday, hour)).length, use.isOccupied(sunday, 12)]).toEqual([6 * 15, 15, false])
  expect(when(hour => use.lighting(monday, hour) > 0)).toEqual(hours.slice(6, 21))
  expect([6, 7].map(hour => use.lighting(monday, hour))).toEqual([0.5, 1])
  expect(when(hour => use.isVentilated(saturday, hour))).toEqual(hours.slice(6, 21))
  // 3.7 m³/h for each m², the half hour included, and 60 m³/h when it is empty.
  expect([12, 6, 3].map(hour => bbioVentilationFlowsWithRooms(SHOP, 'a', 300, monday, hour).supply)).toEqual(near([1110, 1110, 60]))
})

it('has the heat of its customers and of its appliances', () => {
  // Saturday from 14 to 15 h: 0.15, 0.25 and 0.2 people per m² in 0.25, 0.4 and 0.28 of the floor. 8 W/m² in the same rooms, a quarter of it in the large one.
  const { occupantsWPerM2, equipmentWPerM2 } = use.gains(saturday, 14)
  expect([occupantsWPerM2, equipmentWPerM2]).toEqual(near([105 * (0.0375 + 0.1 + 0.056), 8 * (0.0625 + 0.4 + 0.28)]))
})

it('counts at least 4.5 W/m² in its sales areas, and half of it in half an hour (p. 481)', () => {
  const lamps = { powerWPerM2: 3, controlPowerWPerM2: 0, presenceControl: 1, daylightControl: 0, separateDaylightControl: false }
  const lit = (type, share, power = 3) => installedLampsWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0, lamps: { ...lamps, powerWPerM2: power } }] }, SHOP, { large: 0, others: 0 }, share, 'room')
  expect([lit('SALES_AREA', 1), lit('LARGE_SALES_AREA', 0.5), lit('SALES_AREA', 1, 9), lit('CIRCULATION', 1), lit('SANITARY', 1)]).toEqual(near([4.5, 2.25, 9, 3, 3 * 0.7]))
  // The Bbio has 2 W/m² for each 100 lux (Eq. 782): 300 lux but for toilets and service rooms, times C1 of Tableau 78.
  const conventional = type => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, SHOP, 'room')
  expect(['LARGE_SALES_AREA', 'SALES_AREA', 'CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'].map(conventional)).toEqual(near([6, 6, 6, 2.6, 2.6, 0.2]))
})

it('has to say which rooms a window lights only beside a sales area of more than 300 m²', () => {
  const window = { id: 'w', groupId: 'g', inclination: 90 }, group = (...types) => ({ id: 'g', roomLighting: { locals: types.map(type => ({ type, daylightAccessRatio: 1 })) } })
  expect(wrongWindowLights([window], group('SALES_AREA', 'SANITARY'), SHOP)).toBeUndefined()
  expect(wrongWindowLights([window], group('LARGE_SALES_AREA', 'SANITARY'), SHOP)?.message).toMatch(/say in `lights`/)
  expect(wrongWindowLights([{ ...window, lights: 'LARGE_ROOM' }], group('SALES_AREA'), SHOP)?.message).toMatch(/LARGE_SALES_AREA/)
  expect(wrongWindowLights([{ ...window, lights: 'LARGE_ROOM' }], group('LARGE_SALES_AREA'), SHOP)).toBeUndefined()
})

it('has the values of its use in the other tables of the method', () => {
  expect([figure34UsageParameters(SHOP), blindFamilyOf(SHOP), resolveSurventilationTraversant(SHOP, { id: 'group' })]).toEqual([{ pocc: 0.7, pderog: 0.1 }, blindFamilyOf(25), true])
  expect([tripsOf(SHOP), fanActivityRatio(SHOP, 'DAY'), fanActivityRatio(SHOP, 'NIGHT'), use.hotWaterLitresPerM2AndWeek, waterOfUse(SHOP).network.coldPlugsPerHour, assumesHeaters(SHOP)]).toEqual([4158, 0.93, 0, 0.24, 2, true])
})

it('has maxima that depend on the place, the area and the category', () => {
  const facts = (referenceArea, category = 1, more = {}) => ({ permitDepositDate: '2026-05-01', usage: SHOP, climateZone: 'H1a', altitude: 0, category, referenceArea, ...more })
  // III.I.17: 170 × (1 + 0.05), and 47.5 − 0.095 × 200 points more for 200 m². In category 3 0.2 × 170 on top.
  expect([facts(200), facts(200, 3), facts(500), facts(800, 2)].map(one => bbioCeilingOf(one).maximum)).toEqual(near([207, 241, 178.5, 178.5]))
  // III.II.17: 113 − 0.226 × 200 = 67.8, divided by 163 for both.
  const { cep, cepNr } = cepCeilingsOf(facts(200)), noisy = cepCeilingsOf(facts(800, 3, { climateZone: 'H3', altitude: 500 }))
  expect([cep.maximum, cepNr.maximum, noisy.cep.maximum, noisy.cepNr.maximum]).toEqual(near([182 * (1 + 67.8 / 163), 230.8, 182 * 1.2, 163 * 1.2]))
  const withoutArea = facts(200), withoutCategory = facts(200)
  delete withoutArea.referenceArea
  delete withoutCategory.category
  expect(() => bbioCeilingOf(withoutArea)).toThrow(/useful area/)
  expect(() => cepCeilingsOf(withoutCategory)).toThrow(/category/)
  expect(() => bbioCeilingOf({ ...facts(200), usage: 28 })).toThrow(/category|referenceArea/)
  // A shop of 100 m² in a building with 300 m² of shops: Mbsurf_tot takes them together (Chapter II.I).
  expect(bbioThresholdOfUse(SHOP, { climateZone: 'H1a', altitude: 0, category: 1 }, { surfaceRef: 100, sameUsageReferenceSurface: 300 }).value).toBeCloseTo(178.5 + 47.5 - 28.5, 9)
  const dh = (category, more) => calculateOfficeDhMaximum({ usage: SHOP, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...more })?.dhMaxRaw
  expect([dh(1), dh(1, { climateZone: 'H3', airConditioned: true }), dh(2), dh(3)]).toEqual([3300, 8000, 9500, undefined])
})

it('has a Bbio, a DH and a Cep, in one group and in two, also in the fast calculation', async () => {
  const declared = more => { const own = part(SHOP, more); delete own.officeEquipment.start; for (const window of own.building.envelope.windows) window.aouvMaxFraction = 0; return own }
  const declaration = declared(), climate = teachingClimate(siteOf(declaration)), study = own => compileBioclimatic(own, climate), fast = await loadFast()
  const { bbio, dh, limits, office: { cep } } = await simulate(study(declaration), { indicators: ['bbio', 'dh', 'cep'] })
  expect([bbio.value > 0, limits.dh.value.dhMaxRaw ?? limits.dh.value]).toEqual([true, 3300])
  expect(cep.detail.coolingLumpSum.finalKWhPerM2 * 2.3).toBeCloseTo(0.009 * Math.max(0, Math.min(dh.value, 3300) - 350), 6)
  const groups = [['a', 0.3], ['b', 0.7]].map(([id, factor]) => declared({ id, factor, sharedAs: 'unit' })), together = await simulateGroups(groups.map(study), { indicators: ['dh', 'cep'] })
  for (const { dh: own } of together.groups) expect(own.value).toBeCloseTo(dh.value, 5)
  expect(together.cep.value).toBeCloseTo(cep.value, 5)
  // The fast calculation has the same. The windows stay shut, so nothing drifts apart.
  for (const [figure, value] of Object.entries({ bbio: bbio.value, dh: dh.value, cep: cep.value })) expect(fast[figure](study(declaration))[figure], figure).toBeCloseTo(value, 7)
  // Closest to official results the library shares the daylight of a shop with small sales areas only among its rooms, and the engine does not (AMB-510).
  const small = declared(), [{ groups: [{ roomLighting: { locals } }] }] = small.building.zones
  for (const room of locals) if (room.type === 'LARGE_SALES_AREA') room.type = 'SALES_AREA'
  for (const window of small.building.envelope.windows) delete window.lights
  locals[0].daylightAccessRatio = 0.5
  const official = withBbioProfile(study(small), 'closest'), { bbio: own } = await simulate(official, { indicators: ['bbio'] })
  expect([own.value > 0, fast.bbio(official).refused]).toEqual([true, 'RULE'])
}, 90000)
