// Hotels at night (uses 8 and 9 of Annexe III Tableau 4), AMB-672 and AMB-673: the first uses without homes in which people sleep. They go the way of
// offices, which have tests of their own, so only what differs stands here. Everything is invented.
import { expect, it } from 'vitest'
import { bbioCeilingOf, cepCeilingsOf, compileBioclimatic, importRseeOfficeGroups, simulate, siteOf, teachingClimate, withBbioProfile } from 'libthbce2020'
import { peopleSleepIn } from '../dist/method/core/building/types.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { tripsOf } from '../dist/method/core/lifts.js'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { blindFamilyOf } from '../dist/method/core/solar/gpm-families.js'
import { fanActivityRatio } from '../dist/method/core/thermal-model/dh-ceiling-fan.js'
import { resolveVerticalPermeabilityIndicator } from '../dist/method/core/ventilation/infiltration-calculator.js'
import { resolveSurventilationTraversant } from '../dist/method/core/ventilation/surventilation-traversance.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { assumesHeaters, waterOfUse } from '../dist/method/simulation/office-hot-water.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'
import { equippedFile } from './rsee-teaching-file.js'

const SMALL = 8, LARGE = 9, both = [SMALL, LARGE], day = 7 * 9 + 1
const near = values => values.map(value => expect.closeTo(value, 9))
const compiled = declaration => compileBioclimatic(declaration, teachingClimate(siteOf(declaration)))
const equipped = (use, more) => { const own = part(use, more); delete own.officeEquipment.start; return own }

it('has people from 18 to 9 h, every day', () => {
  for (const use of both) {
    const { isOccupied, heatingSetpoint, lighting, gains } = useScenario(use), hours = Array.from({ length: 24 }, (_, hour) => hour)
    for (const date of [day, day + 6]) expect(hours.filter(hour => isOccupied(date, hour)), `${use}`).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 21, 22, 23])
    expect([heatingSetpoint(day, 3), heatingSetpoint(day, 12)]).toEqual([19, 16])
    expect(hours.filter(hour => lighting(day, hour) > 0)).toEqual([6, 7, 8, 18, 19, 20, 21, 22])
    expect(gains(day, 12).occupantsWPerM2).toBe(0)
  }
  // Chapter 15: 90 W for each of 0.05 and 0.0375 people per m² of bedroom, which are 0.728 of the floor.
  expect(both.map(use => useScenario(use).gains(day, 20).occupantsWPerM2)).toEqual(near([0.728 * 0.05 * 90, 0.728 * 0.0375 * 90]))
})

it('has the values of its use in the tables of the method', () => {
  // Tableau 56-1, p. 334: use 9 has more air without people than with them.
  const flow = (use, hour) => bbioVentilationFlowsWithRooms(use, 'a', 300, day, hour).supply
  expect(both.map(use => [flow(use, 20), flow(use, 12)])).toEqual([near([900, 900]), near([600, 660])])
  // Tableau 78: 2 W/m² for each 100 lux, times C1.
  const light = (use, type) => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, use, 'room')
  const rooms = ['BEDROOM', 'CIRCULATION', 'SANITARY', 'SERVICE_ROOM']
  expect(both.map(use => rooms.map(type => light(use, type)))).toEqual([near([0.77, 1.5, 2.6, 0.2]), near([0.77, 1.5, 2.85, 0.2])])
  // Figure 34, and Tableaux 4, 43, 310, 257, 277 and 279.
  for (const use of both) {
    expect([figure34UsageParameters(use), blindFamilyOf(use)]).toEqual([{ pocc: 0.8, pderog: 0.25 }, blindFamilyOf(1)])
    expect([peopleSleepIn(use), resolveSurventilationTraversant(use, { id: 'group' }), tripsOf(use), waterOfUse(use).network.coldPlugsPerHour, assumesHeaters(use)]).toEqual([true, false, 2920, 4, false])
    expect([fanActivityRatio(use, 'DAY'), fanActivityRatio(use, 'NIGHT')]).toEqual([0.728, 0.728])
  }
  expect(both.map(use => useScenario(use).hotWaterLitresPerM2AndWeek)).toEqual([22.873, 18.98])
  // P. 146: no air between the storeys where people sleep, however high the building.
  expect([1, SMALL, LARGE, 3, 10].map(use => resolveVerticalPermeabilityIndicator(use, 10))).toEqual([0, 0, 0, 1, 1])
  // Closest to official results air passes in homes alone (AMB-366), and not in hotels, care homes and hospitals.
  expect([1, 2, SMALL, LARGE, 19, 20, 10].map(use => resolveVerticalPermeabilityIndicator(use, 10, 'OWN_HYPOTHESIS:AIR_BETWEEN_STOREYS'))).toEqual([1, 1, 0, 0, 0, 0, 1])
})

it('has the maxima of the regulation from 1 May 2026', () => {
  const facts = (usage, more = {}) => ({ permitDepositDate: '2026-05-01', usage, climateZone: 'H1a', altitude: 0, category: 1, ...(usage === LARGE ? { referenceArea: 500 } : {}), ...more })
  const bbio = given => bbioCeilingOf(given).maximum, energy = given => { const { cep, cepNr } = cepCeilingsOf(given); return [cep.maximum, cepNr.maximum] }
  expect([bbio(facts(SMALL)), bbio(facts(SMALL, { category: 3 })), bbio(facts(LARGE)), bbio(facts(SMALL, { climateZone: 'H1b', altitude: 900 })), bbio(facts(LARGE, { climateZone: 'H1b', altitude: 900 }))])
    .toEqual(near([76 * 1.15, 76 * 1.2, 76 * 1.15, 76 * 1.8, 76 * 1.75]))
  expect(energy(facts(SMALL))).toEqual(near([144 * 1.1, 121 * 1.1]))
  // 81 − 0.081 S up to 1000 m², on the Cep,nr alone, and the same share of the Cep.
  expect(energy(facts(LARGE))).toEqual(near([138 * (1.1 + 40.5 / 118), 118 * 1.1 + 40.5]))
  expect(energy(facts(LARGE, { referenceArea: 3000 }))).toEqual(near([138 * 1.1, 118 * 1.1]))
  expect(() => cepCeilingsOf(facts(LARGE, { referenceArea: undefined }))).toThrow(/referenceArea/)
  expect(bbioCeilingOf({ ...facts(SMALL), usage: LARGE }).maximum).toBeCloseTo(76 * 1.15, 9)
  const dh = (usage, category, more = {}) => calculateOfficeDhMaximum({ usage, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...more })?.dhMaxRaw
  for (const usage of both) expect([dh(usage, 1), dh(usage, 1, { climateZone: 'H3', airConditioned: true }), dh(usage, 2), dh(usage, 3)]).toEqual([300, 700, 1000, undefined])
})

it('takes what the method fixes: no air across it in winter, and the lamps of its bedrooms', async () => {
  const crossed = equipped(SMALL), lit = equipped(SMALL)
  crossed.building.zones[0].infiltrationGeometry.winterTraversant = true
  expect(() => compiled(crossed)).toThrow(/Tableau 22/)
  lit.building.zones[0].groups[0].roomLighting.locals[0].lamps = { powerWPerM2: 3, controlPowerWPerM2: 0, presenceControl: 1, daylightControl: 1, separateDaylightControl: false }
  expect((await simulate(compiled(lit), { indicators: ['dh'] })).dh).toMatchObject({ status: 'unsupported', reasons: [{ message: expect.stringContaining('leave out the lamps') }] })
})

// The two differ in numbers, which stand above.
it('has a Bbio, a DH and a Cep, and fans for the night where people are at night', async () => {
  const declaration = equipped(LARGE), { bbio, dh, limits, office: { cep } } = await simulate(compiled(declaration), { indicators: ['bbio', 'dh', 'cep'] }), fast = await loadFast()
  expect([bbio.value > 0, limits.dh.value.dhMaxRaw ?? limits.dh.value]).toEqual([true, 300])
  // By hand, Eq. 2493 and Tableau 335: from 350 °C·h up to the highest DH, which is lower here, so nothing.
  expect([dh.value > 0, cep.value > 0, cep.detail.coolingLumpSum.finalKWhPerM2]).toEqual([true, true, 0])
  for (const [figure, value] of Object.entries({ bbio: bbio.value, dh: dh.value, cep: cep.value })) expect(fast[figure](compiled(declaration))[figure], figure).toBeCloseTo(value, 5)
  // Closest to official results air does not pass between the storeys of a high hotel either (AMB-672).
  const high = equipped(LARGE)
  high.building.zones[0].infiltrationGeometry.hZone = 6
  const closest = withBbioProfile(compiled(high), 'closest')
  expect(fast.bbio(closest).bbio).toBeCloseTo((await simulate(closest, { indicators: ['bbio'] })).bbio.value, 7)
  const withFans = (use, period) => {
    const own = equipped(use), { area } = own.building.zones[0].groups[0]
    own.officeEquipment.ceilingFans = [{ id: 'fans', period, count: Math.ceil(0.5 * area / 15), roomsAreaM2: 0.5 * area, ceilingHeightM: 2.7, maxFlowM3PerHour: 9000, maxPowerW: 30, flowStatus: 'CERTIFIED', powerStatus: 'CERTIFIED', control: 'MANUAL' }]
    return compiled(own)
  }
  expect((await simulate(withFans(LARGE, 'NIGHT'), { indicators: ['dh'] })).dh.value).toBeLessThan(dh.value)
  await expect((async () => simulate(withFans(3, 'NIGHT'), { indicators: ['dh'] }))()).rejects.toThrow(/257|night|NIGHT/)
}, 90000)

it('is read from a study file, from whichever of its two fields has the rooms', () => {
  const file = equippedFile(SMALL, [1]), read = text => importRseeOfficeGroups(text).groups[0]
  const { declaration, blockers, envelope } = read(file), { usage, infiltrationGeometry, groups: [{ roomLighting: { locals } }] } = declaration.building.zones[0]
  expect([usage, blockers, infiltrationGeometry.winterTraversant]).toEqual([SMALL, [], false])
  expect(JSON.stringify(envelope)).toContain('WINTER_TRAVERSANCE')
  expect(locals.map(({ type, lamps }) => [type, lamps !== undefined])).toEqual(expect.arrayContaining([['BEDROOM', false], ['CIRCULATION', true], ['SANITARY', true]]))
  const other = file.replace(/<Locaux_Hotel_1etoile_Nuit>(\d)<\/Locaux_Hotel_1etoile_Nuit>/g, (_, code) => `<Locaux_Hotel_1etoile_Nuit>0</Locaux_Hotel_1etoile_Nuit><Locaux_Hotel_2etoile_Nuit>${code}</Locaux_Hotel_2etoile_Nuit>`)
  expect(read(other).declaration.building).toEqual(declaration.building)
  expect(() => read(other.replaceAll('1etoile_Nuit>0<', '1etoile_Nuit>3<'))).toThrow(/different rooms/)
})
