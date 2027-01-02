import { describe, expect, it } from 'vitest'
import { compile, exampleHouse, compileDeclaration, importRseeEnergy, simulate, siteOf, teachingClimate, declaration as declared } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { carParksHour, prepareCarParks } from '../dist/method/core/car-park.js'
import { syntheticRsee } from './rsee-fixture.js'

const lighting = { installedPowerW: 1000, presenceDetection: 'NONE', whenClosed: 'OFF' }
const park = values => ({ id: 'p', position: 'INTERIOR', use: 'DWELLINGS', places: 10, levels: 1, lighting, ventilation: 'NONE', ...values })
const year = values => Array.from({ length: 8760 }, (_, i) => carParksHour([park(values)], i))
  .reduce((sum, hour) => ({ light: sum.light + hour.lightingWh, fans: sum.fans + hour.ventilationWh }), { light: 0, fans: 0 })
const light = (values, own = {}) => year({ ...values, lighting: { ...lighting, ...own } }).light

// The conventional year starts on a Monday and has 261 weekdays, 52 Saturdays and 52 Sundays.
describe('the light of a car park (Annexe III §10.4)', () => {
  it('follows the daylight outdoors and never indoors (Eqs. 2347 to 2350, Tableau 323)', () => {
    // Tableau 323 adds up to 12.00 hours a day.
    expect(light({ position: 'EXTERIOR' })).toBeCloseTo(1000 * 12 * 365, 3)
    expect(light({})).toBeCloseTo(1000 * 8760, 3)
    expect(light({ position: 'EXTERIOR' }, { installedPowerW: 'DEFAULT' })).toBeCloseTo(8 * 10 * 12 * 365, 3)
    expect(light({}, { installedPowerW: 'DEFAULT' })).toBeCloseTo(75 * 10 * 8760, 3)
  })

  it('reads Tableau 323 at the legal hour which ends the step, in winter and in summer', () => {
    const at = iteration => carParksHour([park({ position: 'EXTERIOR' })], iteration).lightingWh
    // 3 January, 7:00 to 8:00 UTC is 8:00 to 9:00 in legal time. The same UTC hour of 1 July is 9:00 to 10:00.
    expect(at(2 * 24 + 7)).toBeCloseTo(150, 9)
    expect(at(181 * 24 + 7)).toBe(0)
  })

  it('keeps a fifth of the power while presence detection is on (Eqs. 2348, 2351 and 2353)', () => {
    const presenceDetection = { weekdays: [[6, 22]], weekend: [] }
    // A weekday has 16 hours at 0.2 and 8 at 1. The weekend has 24 at 1.
    expect(light({}, { presenceDetection })).toBeCloseTo(1000 * (261 * 11.2 + 104 * 24), 3)
    expect(light({}, { presenceDetection: { weekdays: [[0, 24]], weekend: [[0, 24]] } })).toBeCloseTo(200 * 8760, 3)
    // An empty range such as {0 ; 0} means no detection.
    expect(light({}, { presenceDetection: { weekdays: [[0, 0]], weekend: [[0, 0]] } })).toBeCloseTo(1000 * 8760, 3)
  })

  it('goes off or stays on while the car park is closed', () => {
    expect(light({ use: 'OFFICES' })).toBeCloseTo(1000 * 261 * 10, 3)
    expect(light({ use: 'SHOPS' })).toBeCloseTo(1000 * 313 * 15, 3)
    expect(light({ use: 'OFFICES' }, { whenClosed: 'ON' })).toBeCloseTo(1000 * 8760, 3)
  })
})

describe('the fans of a car park (Annexe III §10.3)', () => {
  it('give none outdoors or without forced ventilation (Eqs. 2333 and 2334)', () => {
    expect(year({}).fans).toBe(0)
    expect(year({ position: 'EXTERIOR', ventilation: { kind: 'PER_PLACE', powerPerPlaceW: 40, regulated: false } }).fans).toBe(0)
  })

  it('follow the movements in a car park of dwellings when they are regulated (Eqs. 2343 and 2345)', () => {
    const fans = regulated => year({ ventilation: { kind: 'PER_PLACE', powerPerPlaceW: 'DEFAULT', regulated } }).fans
    // Tableau 321 gives 6 hours at 0.19 and 9 at 0.095, 1.995 movements a day for each place.
    expect(fans(true)).toBeCloseTo(40 * 10 * 1.995 * 365, 3)
    expect(fans(false)).toBeCloseTo(40 * 10 * 8760, 3)
  })

  it('dilute the carbon monoxide of offices with one of two speeds (Eqs. 2327 to 2342)', () => {
    const fans = speeds => year({ use: 'OFFICES', places: 100, ventilation: { kind: 'TWO_SPEEDS', speeds } }).fans
    // 100 places on one level: 24.49 m by 48.99 m, 73.48 m driven, 0.017348 h of engine, 7,480.7 m³/h at 0.308 movement and 3,740.3 at 0.154.
    // By default the low speed moves 45,000 m³/h for 500 W. A day has 2.002 movements for each place.
    expect(fans('DEFAULT') / 1000).toBeCloseTo(197.198, 2)
    // Above the low speed the high one runs: 5 hours at 2,992.3 W and 3 at 748.07 W.
    expect(fans({ low: { flowM3PerHour: 5000, powerW: 1000 }, high: { flowM3PerHour: 10000, powerW: 4000 } }) / 365).toBeCloseTo(17205.5, 0)
  })

  it('run in the car park of shops from 7:00 to 22:00, 7.506 movements a day (Tableau 321)', () => {
    const at = hour => carParksHour([park({ use: 'SHOPS', ventilation: { kind: 'TWO_SPEEDS', speeds: 'DEFAULT' } })], 24 + hour - 1).ventilationWh
    expect([6, 7, 8, 20, 21, 22].map(at).map(value => +(value / at(8)).toFixed(3))).toEqual([0, 0.5, 1, 0.5, 0.5, 0])
  })
})

it('refuses a car park which is not described in full', () => {
  const refused = (values, area = 1000) => { try { prepareCarParks({ projectReferenceAreaM2: area, parks: [park(values)] }, 100) } catch (error) { return error.inputPath } return undefined }
  expect(refused({})).toBeUndefined()
  expect(refused({}, 50)).toBe('.projectReferenceAreaM2')
  expect(refused({ use: 'SCHOOL' })).toBe('.parks[0].use')
  expect(refused({ lighting: { ...lighting, installedPowerW: 0 } })).toBe('.parks[0].lighting.installedPowerW')
  expect(refused({ lighting: { ...lighting, presenceDetection: { weekdays: [[22, 6]], weekend: [] } } })).toBe('.parks[0].lighting.presenceDetection.weekdays')
  expect(refused({ ventilation: { kind: 'TWO_SPEEDS', speeds: 'DEFAULT' } })).toBe('.parks[0].ventilation.kind')
})

const fields = { Index: 1, Net: 1, Npl: 20, Type_Parking: 0, Type_Usage: 2, IsParamEclHdDefaut: 1, Type_PlagDse: 0, PlagDse: '0 24', Type_PlagDwe: 0, PlagDwe: '0 24', Ex: 1,
  IsParamEclPuisDefaut: 0, Pec_ins: 0.2, Vent: 1, IsParamVentilationDefaut: 1, IsParamVentilationHabDefaut: 1, Pvent600: 0, Reg: 1 }
const written = values => `<Parking_Collection><Parking>${Object.entries({ ...fields, ...values }).map(([name, value]) => `<${name}>${value}</${name}>`).join('')}</Parking></Parking_Collection></Entree_Projet>`
const xml = syntheticRsee({ buildings: [{ exact: true, energy: true }, { usage: 2 }, { usage: 16 }] })
const project = (values, text = xml) => importRseeEnergy(text.replace('</Entree_Projet>', written(values)), { building: 0 })
const carParksOf = result => result.declaration.installation.house.thc.installedUses.carParks
// The offices hold 300 m² of useful area, beside two times 100 m² of living area.
const cut = xml.lastIndexOf('<SU>0</SU>'), whole = xml.slice(0, cut) + '<SU>300</SU>' + xml.slice(cut + 10)
const codes = notes => notes.map(note => note.code)

describe('the car park of a study file', () => {
  it('reads its fields, and the reference area of every zone of the project', () => {
    const result = project({}, whole)
    expect(result.blockers).toEqual([])
    expect(codes(result.mapped)).toContain('CAR_PARK')
    expect(codes(result.approximated)).toContain('CAR_PARK_VENTILATION')
    expect(carParksOf(result)).toEqual({ projectReferenceAreaM2: 500, parks: [{ id: 'car-park-1', position: 'INTERIOR', use: 'DWELLINGS', places: 20, levels: 1,
      lighting: { installedPowerW: 200, presenceDetection: 'NONE', whenClosed: 'OFF' }, ventilation: { kind: 'PER_PLACE', powerPerPlaceW: 'DEFAULT', regulated: true } }] })
    // That of homes never closes, so what happens then is not assumed.
    expect(codes(result.approximated)).not.toContain('CAR_PARK_CLOSED')
    const open = project({ Type_Parking: 1, IsParamEclHdDefaut: 0, PlagDse: '6 9 17 22', PlagDwe: '0 0', IsParamEclPuisDefaut: 1 }, whole)
    expect(codes(open.approximated)).not.toContain('CAR_PARK_VENTILATION')
    expect(codes(open.approximated)).toContain('CAR_PARK_DETECTION')
    expect(carParksOf(open).parks[0]).toMatchObject({ position: 'EXTERIOR', ventilation: 'NONE',
      lighting: { installedPowerW: 'DEFAULT', presenceDetection: { weekdays: [[6, 10], [17, 23]], weekend: [] } } })
    expect(carParksOf(project({ Type_Usage: 0, IsParamVentilationDefaut: 0, Dvent1: 100, Dvent2: 200, Pvent1: 10, Pvent2: 80 }, whole)).parks[0].ventilation)
      .toEqual({ kind: 'TWO_SPEEDS', speeds: { low: { flowM3PerHour: 100, powerW: 10 }, high: { flowM3PerHour: 200, powerW: 80 } } })
  })

  it('reads the hours of detection as the text writes its own', () => {
    // Annexe III p. 1331: {0 ; 23} is printed as « 24h / 24h », {7 ; 21} as « 7h à 22h » and {0 ; 0} as no detection.
    const read = hours => project({ IsParamEclHdDefaut: 0, PlagDse: hours, PlagDwe: hours }, whole)
    for (const [written, expected] of [['0 23', [[0, 24]]], ['0 24', [[0, 24]]], ['7 21', [[7, 22]]], ['0 1', [[0, 2]]], ['0 0', []]]) {
      const result = read(written)
      expect(carParksOf(result).parks[0].lighting.presenceDetection, written).toEqual({ weekdays: expected, weekend: expected })
      // What the field means is assumed, except when it covers the whole day.
      expect(codes(result.approximated).includes('CAR_PARK_DETECTION'), written).toBe(expected[0]?.[1] !== 24)
    }
    expect(codes(project({}, whole).approximated)).not.toContain('CAR_PARK_DETECTION')
  })

  it('reads 1 as light that goes off while it is closed (AMB-091)', () => {
    // Six places outdoors for offices, 8 W each (Eq. 2350). Open from 9 h to 19 h on 261 weekdays, and then light is needed for
    // 0.03 + 0.2 + 0.36 of an hour a day (Tableau 323). In the 8760 − 2610 other hours light that stays on burns in full.
    const yearOf = Ex => {
      const result = project({ Type_Usage: 0, Type_Parking: 1, Npl: 6, IsParamEclPuisDefaut: 1, Vent: 0, Ex }, whole), { parks } = carParksOf(result)
      expect(codes(result.approximated)).toContain('CAR_PARK_CLOSED')
      return Array.from({ length: 8760 }, (_, hour) => carParksHour(parks, hour).lightingWh).reduce((sum, value) => sum + value)
    }
    expect(yearOf(1)).toBeCloseTo(48 * 0.59 * 261, 6)
    expect(yearOf(0)).toBeCloseTo(48 * (0.59 * 261 + 8760 - 2610), 6)
  })

  it('gives no study when an area or a value is missing', () => {
    const blocked = (values, text) => { const result = project(values, text); expect(result.declaration).toBeUndefined(); return codes(result.blockers) }
    expect(blocked({}, xml)).toEqual(['PROJECT_AREAS'])
    for (const values of [{ Pec_ins: 0 }, { Type_Parking: 2 }, { Type_Usage: 3 }, { Npl: '' }, { Vent: '' }, { IsParamVentilationHabDefaut: 0 },
      { IsParamEclHdDefaut: 0, PlagDse: '22 6' }, { IsParamEclHdDefaut: 0, Type_PlagDwe: 1 }]) expect(blocked(values, whole)).toEqual(['CAR_PARK_VALUES'])
    expect(importRseeEnergy(xml, { building: 0 }).blockers).toEqual([])
  })

  it('adds the part of the house to its light and ventilation, and to Cep', async () => {
    const run = async study => simulate(compileDeclaration(study, teachingClimate(siteOf(study))), { indicators: ['finalEnergy', 'cep', 'cepNr'] })
    const alone = await run(importRseeEnergy(whole, { building: 0 }).declaration), shared = await run(project({}, whole).declaration)
    const [before, after] = [alone, shared].map(report => report.finalEnergy.detail.annual)
    // A fifth of 200 W all year, and of 20 places at 40 W and 1.995 movements a day.
    const light = 200 * 8760 / 5, fans = 20 * 40 * 1.995 * 365 / 5
    expect(after.electricity.consumed.lighting - before.electricity.consumed.lighting).toBeCloseTo(light, 2)
    expect(after.electricity.consumed.ventilationAuxiliary - before.electricity.consumed.ventilationAuxiliary).toBeCloseTo(fans, 2)
    expect(after.electricity.consumed.heating).toBe(before.electricity.consumed.heating)
    expect(after.carParks.lightingWh).toBeCloseTo(light, 2)
    expect(before.carParks).toBeUndefined()
    // 100 m², and the primary energy factor of electricity.
    expect(shared.cep.value - alone.cep.value).toBeCloseTo(2.3 * (light + fans) / 1000 / 100, 6)
  }, 60000)
})

it('counts a car park with every kind of heating', async () => {
  const house = exampleHouse('electric'), climate = teachingClimate(siteOf(house)), compiled = compile(house, climate)
  const shared = (parkingLighting, change = {}) => {
    const study = globalThis.structuredClone(declared(compiled))
    Object.assign(study.installation.house.thc.installedUses, { parkingLighting, carParks: { projectReferenceAreaM2: 1000, parks: [park(change)] } })
    return compileDeclaration(study, climate)
  }
  const of = async input => (await simulate(input, { indicators: ['finalEnergy'] })).finalEnergy
  const result = await of(shared('CAR_PARK')), alone = await of(compiled), area = declared(compiled).building.regulatoryReferenceSurface.value
  // 1,000 W all year for 1,000 m², so 8,760 Wh for each m² of the house.
  expect(result.detail.annual.electricity.consumed.lighting - alone.detail.annual.electricity.consumed.lighting).toBeCloseTo(8760 * area, 2)
  expect((await of(shared('NONE'))).status).not.toBe('computed')
  // The fast calculation has the same, and a fifth of the light with detection all day, which no range of its engine reaches.
  const fast = await loadFast(), light = change => fast.cep(shared('CAR_PARK', change)).bought.lighting, allDay = [[0, 24]]
  expect(light({})).toBeCloseTo(result.detail.annual.electricity.consumed.lighting / 1000 / area, 8)
  expect(light({}) - light({ lighting: { ...park({}).lighting, presenceDetection: { weekdays: allDay, weekend: allDay } } })).toBeCloseTo(0.8 * 8.76, 8)
}, 60000)
