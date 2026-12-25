// AMB-141 to AMB-143: a house whose ventilation only blows air in. Expected values are worked out here from the formulas of
// Annexe III §§5.6, 6.2 and 6.5, not taken from the library.
import { describe, expect, it } from 'vitest'
import * as library from '../dist/index.js'
import { createExternalAirState, createInternalAirState, createSupplyAirState } from '../dist/method/core/ventilation/air-state.js'
import { solveZoneAirflow } from '../dist/method/core/ventilation/zone-airflow.js'

const { compile, compileDeclaration, declaration, exampleHouse, exampleSystems, HouseInputError, simulate, siteOf, teachingClimate } = library

const area = 76, source = 'Invented for this test'
/** The same house with a fan that blows in, in place of its ventilation. The start needs the density of the blown-in air. */
function withSupply(house, shab = area) {
  const { basis, wetRoomInventory } = house.ventilation, copy = JSON.parse(JSON.stringify(house))
  copy.ventilation = {
    kind: 'FIXED_SUPPLY_FLOW', basis, wetRoomInventory, productReference: source, preheater: 'NONE',
    supply: { baseFlowM3PerHour: 90, peakFlowM3PerHour: 120, overrun: 'UNCERTIFIED', leakageClass: 'A', outsideDuctResistanceM2KPerW: 0.6, reference: source,
      ducts: { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: shab, heatedVolumeLeakageRatio: { source: 'TABLE61_DEFAULT' } } },
    ductAmbientReductionFactor: 0.5, ductAmbientReference: source,
    fans: { baseW: 18, peakW: 42, peakHoursPerWeek: 14, reference: source }, outlets: { moduleM3PerHour: 120, reference: source }
  }
  for (const start of [copy.initial.thC, ...copy.initial.thDStartupSeeds]) start.previousSupplyDensityKgPerM3 = 1.2
  copy.scenario.actualEquipment.ventilation = 'FIXED_SUPPLY_FLOW'
  return copy
}
const electric = () => withSupply(exampleHouse('electric'))
const climate = teachingClimate(siteOf(exampleHouse('electric')))
const issues = edit => {
  const house = electric()
  edit(house.ventilation, house)
  try { compile(house, climate) } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues
  }
  return []
}

// Eqs. 403 and 413: 92.5 m³/h over the week, times 1.3. Eqs. 420 and 421: leaks of 0.05 m² of duct per m², class A, at 80 Pa.
const vents = (120 * 14 + 90 * 154) / 168 * 1.3
const leaks = 3600 * 0.000027 * 0.05 * area * 80 ** 0.667
const fanW = (42 * 14 + 18 * 154) / 168

describe('a house where air is only blown in', () => {
  let year
  const report = () => year ??= simulate(compile(electric(), climate), { hours: 'all', ledger: true })

  it('reports the flows, the ducts and the electricity of the supply, and no extraction', async () => {
    const { supply, extractions, finalEnergy } = await report()
    expect(extractions).toBeUndefined()
    const wanted = { ventsM3PerHour: vents, roomsM3PerHour: vents + leaks / 4, fanM3PerHour: vents + leaks, ductAreaM2: 3.8, fanW, electricityKWh: fanW * 8.76 }
    for (const [key, value] of Object.entries(wanted)) expect(supply[key], key).toBeCloseTo(value, 9)
    expect(vents).toBeCloseTo(120.25, 9)
    expect(fanW).toBe(20)
    expect(finalEnergy.detail.annual.electricity.consumed.ventilationAuxiliary / 1000).toBeCloseTo(175.2, 6)
  }, 120000)

  it('blows in outdoor air with the heat of the fan and of the ducts, in every hour of the year', async () => {
    const { hours: { comfort } } = await report()
    // Eq. 666: three quarters of the ducts are outside the heated volume.
    const conductance = 3.8 * 0.75 / 0.62, room = vents + leaks / 4, fan = vents + leaks
    let previous = 1.2, furthest = 0
    comfort.forEach(({ outdoorC, outdoorHumidityKgPerKg: w, supplyKgPerS, extractKgPerS }, hour) => {
      if (hour === 0) return
      const heatFlow = 1006 * previous * fan / 3600
      const afterFan = outdoorC + 0.8 * fanW / heatFlow // Eq. 663
      const around = (comfort[hour - 1].end.airC + outdoorC) / 2 // Eq. 665 with b = 0.5
      const blownC = around + (afterFan - around) * Math.exp(-conductance / heatFlow) // Eq. 664
      previous = 1.2 * 292 / (273 + blownC) // Eq. 670
      // Eqs. 133 and 155
      const wanted = previous * (1 + w) / (1 + w * 28.976 / 18) * room / 3600
      // The density before the start is not known here. It has no effect after a few hours.
      if (hour > 5) furthest = Math.max(furthest, Math.abs(supplyKgPerS / wanted - 1))
      if (extractKgPerS !== 0) throw new Error('extraction in hour ' + hour)
    })
    expect(comfort).toHaveLength(8760)
    expect(furthest).toBeLessThan(1e-9)
  }, 120000)

  it('closes the balances of air and heat in all 8,760 hours', async () => {
    const { hours } = await report()
    expect(Math.max(...hours.comfort.map(({ pressureResidualKgPerS }) => Math.abs(pressureResidualKgPerS)))).toBeLessThan(1e-9)
    const heat = Array(8760).fill(0), signs = { gain: 1, loss: -1, storage: -1, residual: 0 }
    for (const { hour, kind, quantity } of hours.comfortLedger) heat[hour] += signs[kind] * quantity
    expect(Math.max(...heat.map(Math.abs))).toBeLessThan(1e-6)
  }, 120000)

  it('has the Bbio of the house with extraction, and another DH and Cep', async () => {
    const [extracted, blown] = [await simulate(compile(exampleHouse('electric'), climate)), await report()]
    expect(blown.bbio.value).toBe(extracted.bbio.value)
    for (const key of ['dh', 'cep', 'cepNr']) {
      expect(blown[key].status).toBe('computed')
      expect(blown[key].value).not.toBe(extracted[key].value)
    }
  }, 120000)

  it('names its choices and saves the declaration', async () => {
    const study = compile(electric(), climate), { assumptions, assumptionWarnings, dh } = await report()
    const text = assumptions.map(({ description }) => description).join('\n')
    for (const name of ['AMB-141', 'AMB-142', 'AMB-143']) expect(text).toContain(name)
    expect(assumptionWarnings).toEqual([])
    const saved = await simulate(compileDeclaration(JSON.parse(JSON.stringify(declaration(study))), climate), { indicators: ['dh'] })
    expect(saved.dh.value).toBe(dh.value)
    expect(saved.supply.fanW).toBe(20)
  }, 120000)
})

it('lets the blown-in air out through the outlets and the leaks', () => {
  // Air of 19 °C without water weighs 1.2 kg/m³, inside and outside. There is no wind, so the pressure of the house drives everything.
  const coefficient = 0.68 * Math.sqrt(2 / 1.2) * (1e-4 * 20 * Math.sqrt(10 / 20)) // Eq. 141 for 20 m³/h at 20 Pa
  const geometry = { groupId: 'a', zoneId: 'z', heights: { deltaPermeaVerticale: 0, low: 0.5, high: 1.5, roof: 2 },
    pressureCoefficients: { windward: 0.05, leeward: -0.05, roof: 0 },
    coefficients: { facadeWindwardLow: 1, facadeWindwardHigh: 1, facadeLeewardLow: 1, facadeLeewardHigh: 1, roof: 2 } }
  // At 4 Pa the leaks let 6 × 4^(2/3) m³/h out, and the outlets twice their coefficient per second.
  const throughLeaks = 6 * 4 ** (2 / 3), throughOutlets = coefficient * 2 * 3600
  const { pibPa, groups: [{ components, passiveInlets }] } = solveZoneAirflow({
    zoneId: 'z', hour: 1, siteAltitude: 0, floorAboveGround: 0, solvePurpose: 'INSTALLED_C_D', hall: 'none', windSpeed: 0,
    externalAir: createExternalAirState(19, 0), airInlets: { kind: 'fixed-exterior', groupId: 'a', module: 20, reverseFlowFactor: 1, usage: 'INDIVIDUAL_HOUSE', zoneHeight: 2 },
    groups: [{ geometry, previous: { groupId: 'a', endHour: 0, air: createInternalAirState(19, 0) },
      mechanical: { kind: 'explicit', supplyFlow: throughLeaks + throughOutlets, extractFlow: 0, supplyAir: createSupplyAirState(19, 0) } }]
  })
  expect(pibPa).toBeCloseTo(4, 7)
  const out = flows => flows.reduce((sum, { volumeFlow }) => sum + volumeFlow, 0)
  expect(out(components)).toBeCloseTo(-throughLeaks, 6)
  expect(out(passiveInlets)).toBeCloseTo(-throughOutlets, 6)
})

describe('a declaration that is refused', () => {
  it.each([
    ['a preheater', v => { v.preheater = { kind: 'ELECTRIC', powerW: 1000 } }, 'ventilation.preheater', 'p. 380'],
    ['no word about a preheater', v => { delete v.preheater }, 'ventilation.preheater', 'Declare NONE'],
    ['extraction beside it', v => { v.extract = { baseFlowM3PerHour: 90 } }, 'ventilation.extract', 'FIXED_DOUBLE_FLOW'],
    ['a heat exchanger', v => { v.exchanger = { efficiency: 0.8 } }, 'ventilation.exchanger', 'no used air'],
    ['the evaluation of a humidity-controlled system', v => { v.evaluation = { document: source } }, 'ventilation.evaluation', 'fixed flow'],
    ['a humidity switch', v => { v.fans.peakHoursPerWeek = { control: 'HUMIDITY_SWITCH' } }, 'ventilation.fans.peakHoursPerWeek', 'as a number'],
    ['a ground duct', v => { v.climaticWell = {} }, 'ventilation.climaticWell', 'p. 409'],
    ['air inlets', v => { v.inlets = 'NONE' }, 'ventilation.inlets', 'as outlets'],
    ['no flow', v => { delete v.supply.baseFlowM3PerHour }, 'ventilation.supply', '24 March 1982'],
    ['a high flow below the normal flow', v => { v.supply.peakFlowM3PerHour = 80 }, 'ventilation.supply.peakFlowM3PerHour', 'below the normal flow'],
    ['ducts of its own without a test', v => { v.supply.ducts = { kind: 'DECLARED', area: 5, heatedVolumeLeakageFraction: 0 } }, 'ventilation.supply', 'airtightness test'],
    ['default ducts for a part of the house', v => { v.supply.ducts.dwellingShab = 40 }, 'ventilation.supply.ducts.dwellingShab', 'living area'],
    ['no outlets', v => { v.outlets.moduleM3PerHour = 0 }, 'ventilation.outlets.moduleM3PerHour', '20 Pa'],
    ['a fan without a power', v => { delete v.fans.baseW }, 'ventilation.fans.baseW', 'filter'],
    ['more hours than a week has', v => { v.fans.peakHoursPerWeek = 169 }, 'ventilation.fans.peakHoursPerWeek', '168'],
    ['b above 1', v => { v.ductAmbientReductionFactor = 1.1 }, 'ventilation.ductAmbientReductionFactor', '0 to 1'],
    ['a misspelled field', v => { v.outlets.module = 1 }, 'ventilation.outlets.module', 'Unknown field'],
    ['a start without the density of the blown-in air', (_, { initial }) => { delete initial.thC.previousSupplyDensityKgPerM3 }, 'initial.thC.previousSupplyDensityKgPerM3', 'blown-in air']
  ])('%s', (_, edit, path, reason) => {
    expect(issues(edit)).toContainEqual(expect.objectContaining({ path, message: expect.stringContaining(reason) }))
  })

  it('supply in a list of several extraction systems, with the reason alone', () => {
    const house = exampleHouse('electric'), { basis, wetRoomInventory, inlets, kind, productReference, extract, fans } = house.ventilation
    house.ventilation = { kind: 'SEVERAL_SINGLE_FLOW', basis, wetRoomInventory, inlets, systems: [
      { id: 'kitchen', kind, serves: ['KITCHEN'], productReference, extract, fans }, { id: 'air', ...electric().ventilation }] }
    expect(() => compile(house, climate)).toThrow(HouseInputError)
    try { compile(house, climate) } catch (error) {
      expect(error.issues).toEqual([expect.objectContaining({ path: 'ventilation.systems[1].kind', message: expect.stringContaining('blows air in') })])
    }
  })

  it('the comfort profile with every hypothesis, which was made for the other systems', () => {
    const expanded = declaration(compile(electric(), climate))
    expanded.installation.house.dh.comfortProfile = 'hypotheses:opaque-sun+bridge-sun+vent-air+tank-room'
    const { dh } = compileDeclaration(expanded, climate).preflight
    expect(dh.status).toBe('unsupported')
    expect(dh.issues[0]).toMatchObject({ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', message: expect.stringContaining('requires fixed single-flow extraction or double flow') })
  })

  it('a heated floor with a heat pump for heating alone', () => {
    const floor = library.exampleFloorCet(), at = teachingClimate(siteOf(floor))
    const { value } = declaration(compile(floor, at)).building.regulatoryReferenceSurface
    expect(() => compile(withSupply(floor, value), at)).toThrow(/fixed single-flow/)
  })
})

describe('beside the heating systems', () => {
  const houses = Object.entries({ ...Object.fromEntries(exampleSystems.map(name => [name, exampleHouse(name)])),
    'floor-cooling': library.exampleFloorCooling(), logs: library.exampleLogs(), combi: library.exampleCombi(), 'gas-water': library.exampleGasWater(),
    pitched: library.examplePitched(), drawing: library.exampleDrawing() })
  it.each(houses)('is accepted: %s', (name, house) => {
    const at = teachingClimate(siteOf(house)), { value } = declaration(compile(house, at)).building.regulatoryReferenceSurface
    const { dh } = compile(withSupply(house, value), at).preflight
    expect(dh.status, name + JSON.stringify(dh.issues)).toBe('ready')
  })

  it('has DH and Cep with a shared heat pump', async () => {
    const house = withSupply(exampleHouse('air-water'))
    const { dh, cep, supply } = await simulate(compile(house, teachingClimate(siteOf(house))))
    expect([dh.status, cep.status, supply.fanW]).toEqual(['computed', 'computed', 20])
  }, 120000)
})
