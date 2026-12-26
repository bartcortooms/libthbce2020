// AMB-171 to AMB-176: a heat pump water heater on the extracted ventilation air. The expected values are worked out here from the
// equations and tables of Annexe III, not taken from the library.
import { describe, expect, it } from 'vitest'
import { calculateThermodynamicWaterHeaterHour, prepareThermodynamicWaterHeaterGenerator } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'
import { calculateExtractedAir } from '../dist/method/core/ventilation/extracted-air.js'
import {
  compile, compileDeclaration, declaration, exampleExtractWater, exampleHouse, HouseInputError, simulate, siteOf, teachingClimate
} from '../dist/index.js'

const names = { generatorId: 'pump', generationId: 'generation', groupId: 'group', service: 'ECS' }
/** 400 W and a COP of 3 with air at 20 °C and water at 45 °C. The air may be cooled to 5 °C. */
const machine = (edit = {}) => prepareThermodynamicWaterHeaterGenerator({
  ...names, kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', upstreamSource: 'EXTRACT_AIR', ducting: 'NON_DUCTED', identicalMachines: 1,
  idleRatio: { status: 'SOURCE_DEFAULT' }, compressorControl: 'ON_OFF', seasonalOperation: 'ALL_YEAR',
  extractedAir: { outsideDuctResistanceM2KPerW: 1, ductAmbientReductionFactor: 1, lowestOutletC: 5 },
  ecs: { kind: 'AIR_EXTRACT_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' },
    performance: { kind: 'MEASURED_PIVOT', status: 'CERTIFIED', copPivot: 3, absorbedPowerPivotW: 400 } },
  ...edit
})
/** The same without a lowest temperature for the air. */
const free = () => machine({ extractedAir: { outsideDuctResistanceM2KPerW: 1, ductAmbientReductionFactor: 1, lowestOutletC: 'NONE' } })
const PLENTY = 10
/** With an exchanger that lets everything through, the machine sees the water of the tank. */
const hour = (product, { air = 20, kgPerS = PLENTY, water = 45, request = 1e6, ua = 1e15 } = {}) => calculateThermodynamicWaterHeaterHour(product, {
  ...names, storageAssemblyId: 'tank', endHour: 1, outdoorAirC: -5, exchangerViewC: water, requestedEnergy: request, called: true,
  condenserTransferCoefficient: ua, extractedAir: { temperatureC: air, massFlowKgPerS: kgPerS }
})

describe('the air that the machine gets', () => {
  // Half way between 20 and 0 °C around the ducts: 10 °C. Air with the leaks: (90 × 20 + 10 × 10) / 100 = 19 °C.
  // Ducts: 5 / (0.48 + 0.02) = 10 W/K, against 1006 × 1.2 × 100 / 3600 = 33.5333 W/K of the air: 10 + 9 e^(−10 / 33.5333).
  const path = { roomsM3PerHour: 90, fanM3PerHour: 100, outsideDuctAreaM2: 5 }
  const ducts = { outsideDuctResistanceM2KPerW: 0.48, ductAmbientReductionFactor: 0.5 }
  const conditions = { roomC: 20, roomDensityKgPerM3: 1.2, outdoorC: 0 }

  it('cools in the ducts and mixes with their leaks', () => {
    const air = calculateExtractedAir({ ...path, fanW: 0 }, ducts, conditions)
    expect(air.temperatureC).toBeCloseTo(16.679304342289, 10)
    expect(air.massFlowKgPerS).toBeCloseTo(1 / 30, 14)
  })

  it('takes 80 % of the electricity of the fan', () => {
    // 0.8 × 40 / 33.5333 = 0.95427 K
    expect(calculateExtractedAir({ ...path, fanW: 40 }, ducts, conditions).temperatureC).toBeCloseTo(17.633578696166, 10)
  })
})

describe('the machine at full load', () => {
  it.each([
    // Tables 181 and 182. At 5 °C of air: 0.7 and 0.85. At 65 °C of water: 0.6 and 0.8.
    { air: 20, water: 45, cop: 3, power: 400 },
    { air: 5, water: 45, cop: 2.1, power: 340 },
    { air: 30, water: 65, cop: 3 * 1.2 * 0.6, power: 400 * 1.1 * 0.8 },
    // Between two columns and two rows: 0.95 × 0.9, and 0.975 × 0.95.
    { air: 17.5, water: 50, cop: 2.565, power: 370.5 },
    // Outside the table the edge counts.
    { air: 2, water: 45, cop: 2.1, power: 340 }
  ])('has the COP and the power of the text with air at $air °C and water at $water °C', ({ air, water, cop, power }) => {
    const got = hour(free(), { air, water })
    expect(got.fullLoadCop).toBeCloseTo(cop, 9)
    expect(got.fullLoadAbsorbedPower).toBeCloseTo(power, 9)
    expect(got.suppliedEnergy).toBeCloseTo(cop * power, 6)
  })

  it.each([
    { performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 400 }, cop: 2.56 }, // 0.8 × 3.2
    { performance: { kind: 'DECLARED_COP', declaredCopPivot: 3.5, absorbedPowerPivotW: 400 }, cop: 2.8 },
    { performance: { kind: 'DECLARED_COP', declaredCopPivot: 5, absorbedPowerPivotW: 400 }, cop: 3.2 },
    { performance: { kind: 'MEASURED_PIVOT', status: 'JUSTIFIED', copPivot: 3, absorbedPowerPivotW: 400 }, cop: 2.7 }
  ])('corrects $performance.kind to a COP of $cop', ({ performance, cop }) => {
    const ecs = { kind: 'AIR_EXTRACT_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' }, performance }
    expect(hour(machine({ ecs })).fullLoadCop).toBeCloseTo(cop, 9)
  })
})

describe('the limit of the air', () => {
  // 0.03 kg/s from 20 to 5 °C: 452.7 W. With the electricity in it: 452.7 × 1200 / 800 = 679.05 W of heat.
  const little = { kgPerS: 0.03 }

  it('lowers the heat and not the electricity', () => {
    const got = hour(machine(), little)
    expect(got.suppliedEnergy).toBeCloseTo(679.05, 6)
    expect(got.consumedEnergy).toBeCloseTo(400, 6)
    expect(got.extractedAir.limitsHeat).toBe(true)
  })

  it('counts the load against the heat that is left', () => {
    // Half of 679.05 W. Rest: 2 % of 400 = 8 W. Compressor: 392 × 0.5 = 196. Starts: 392 × 0.5 × 0.5 × 0.5 / 26 = 1.88462.
    const got = hour(machine(), { ...little, request: 339.525 })
    expect(got.loadingRatio).toBeCloseTo(0.5, 9)
    expect(got.consumedEnergy).toBeCloseTo(205.8846153846, 6)
  })

  it('counts in the temperature behind the exchanger, and again at that temperature', () => {
    // 679.05 W through 100 W/K: 6.7905 K. At 51.7905 °C the COP is 2.59257 and the power 372.838 W: 452.7 × 2.59257 / 1.59257.
    const got = hour(machine(), { ...little, ua: 100 })
    expect(got.condenser.correctionK).toBeCloseTo(6.7905, 9)
    expect(got.suppliedEnergy).toBeCloseTo(736.957520862505, 8)
  })

  it.each([{ why: 'no air', kgPerS: 0 }, { why: 'air as cold as it may become', air: 5, kgPerS: 0.03 }])('leaves only the rest power with $why', given => {
    const got = hour(machine(), given)
    expect([got.suppliedEnergy, got.consumedEnergy, got.outsideLimits]).toEqual([0, 8, false])
  })

  it('is far away without a lowest temperature: the text then takes −99 °C', () => {
    // 0.004 × 1006 × 119 = 478.856 W, × 1.5
    expect(hour(free(), { kgPerS: 0.004 }).suppliedEnergy).toBeCloseTo(718.284, 6)
    expect(hour(free(), little).suppliedEnergy).toBeCloseTo(1200, 6)
  })

  it('does not bother a machine that takes nothing from the air', () => {
    const weak = machine({ ecs: { kind: 'AIR_EXTRACT_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' },
      performance: { kind: 'MEASURED_PIVOT', status: 'CERTIFIED', copPivot: 0.9, absorbedPowerPivotW: 400 } } })
    expect(hour(weak, { kgPerS: 0 }).suppliedEnergy).toBeCloseTo(360, 6)
  })

  it('is another limit than the lowest temperature of the source', () => {
    const ecs = { kind: 'AIR_EXTRACT_WATER_ECS', service: 'ECS', limits: { selector: 'EITHER', minimumOutdoorAirC: 12, maximumDownstreamWaterC: 60 },
      performance: { kind: 'MEASURED_PIVOT', status: 'CERTIFIED', copPivot: 3, absorbedPowerPivotW: 400 } }
    // It is −5 °C outdoors in every one of these hours. Only the extracted air counts.
    expect(hour(machine({ ecs }), { air: 12 }).suppliedEnergy).toBeGreaterThan(0)
    expect(hour(machine({ ecs }), { air: 11.9 })).toMatchObject({ suppliedEnergy: 0, outsideLimits: true })
  })
})

const climate = teachingClimate(siteOf(exampleExtractWater()))
const edited = edit => { const house = exampleExtractWater(); edit(house.installation.domesticHotWater.generator, house); return house }
const issues = edit => {
  try { compile(edited(edit), climate) } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues.map(({ path }) => path.replace('installation.domesticHotWater.generator.', ''))
  }
  return []
}
/** The same machine on outdoor air. */
const outdoor = generator => { generator.upstreamSource = 'EXTERIOR_AIR'; delete generator.extractedAir }
const twoSystems = house => {
  const { basis, wetRoomInventory, inlets, productReference, extract, fans } = house.ventilation
  const one = (id, serves, baseFlowM3PerHour) => ({ id, kind: 'FIXED_SINGLE_FLOW', serves, productReference,
    extract: { ...extract, baseFlowM3PerHour, peakFlowM3PerHour: baseFlowM3PerHour }, fans })
  house.ventilation = { kind: 'SEVERAL_SINGLE_FLOW', basis, wetRoomInventory, inlets,
    systems: [one('kitchen', ['KITCHEN', 'SEPARATE_WC'], 60), one('bathroom', ['BATHROOM_WITHOUT_WC'], 30)] }
}

describe('the house', () => {
  let year
  const report = () => year ??= simulate(compile(exampleExtractWater(), climate), { hours: 'all' })

  it('counts the fan once and moves the same air as with a machine on outdoor air', async () => {
    const extract = await report(), other = await simulate(compile(edited(outdoor), climate))
    const use = ({ finalEnergy }) => finalEnergy.detail.annual.electricity.consumed
    // (18 W × 154 h + 42 W × 14 h) / 168 h × 8760 h
    expect(use(extract).ventilationAuxiliary).toBeCloseTo(175200, 6)
    expect(use(extract).ventilationAuxiliary).toBe(use(other).ventilationAuxiliary)
    expect(extract.extractions).toEqual(other.extractions)
    expect(extract.bbio.value).toBe(other.bbio.value)
    expect(use(extract).ecs).not.toBe(use(other).ecs)
  }, 120000)

  it('gets air of the rooms of the hour before, cooled in the ducts and warmed by the fan', async () => {
    const { hours: { energy }, extractions: [{ roomsM3PerHour, fanM3PerHour, ductAreaM2, fanW }], finalEnergy } = await report()
    for (const at of [100, 4000, 8000]) {
      const { temperatureC, massFlowKgPerS } = energy[at].storage.extractedAir, room = energy[at - 1].end.airC, { outdoorC } = energy[at]
      // Outdoors around the ducts, of which a quarter is inside, with 0.6 + 0.02 m²·K/W.
      const mixed = (roomsM3PerHour * room + (fanM3PerHour - roomsM3PerHour) * outdoorC) / fanM3PerHour, capacity = 1006 * massFlowKgPerS
      const end = outdoorC + (mixed - outdoorC) * Math.exp(-0.75 * ductAreaM2 / 0.62 / capacity) + 0.8 * fanW / capacity
      expect(temperatureC).toBeCloseTo(end, 9)
      expect(massFlowKgPerS * 3600 / fanM3PerHour).toBeGreaterThan(1.1)
      expect(massFlowKgPerS * 3600 / fanM3PerHour).toBeLessThan(1.25)
    }
    const limited = energy.filter(({ storage }) => storage.baseChargeWh > 0 && storage.extractedAir.limitsHeat)
    expect(limited.length).toBeGreaterThan(0)
    expect(finalEnergy.detail.annual.thermodynamicWaterHeater.hoursLimitedByExtractedAir).toBe(limited.length)
  }, 120000)

  it('keeps its results as a full declaration', async () => {
    const full = await simulate(compileDeclaration(JSON.parse(JSON.stringify(declaration(compile(exampleExtractWater(), climate)))), climate))
    const short = await report()
    for (const key of ['bbio', 'dh', 'cep']) expect(full[key].value).toBe(short[key].value)
  }, 120000)

  it('takes the air of the system that it names', () => {
    const component = declaration(compile(edited((generator, house) => { twoSystems(house); generator.extractedAir.system = 'bathroom' }), climate))
      .installation.components.find(({ kind }) => kind === 'THERMODYNAMIC_WATER_HEATER')
    expect(component.system.generator.extractedAir.systemId).toBe('lesson-extract-water-part-bathroom')
  })

  it('says in the report where the heat comes from', async () => {
    const said = (await report()).assumptions.filter(({ inputPath }) => /generator\.(extractedAir|ducting)$/.test(inputPath)).map(({ description }) => description)
    expect(said.join(' ')).toMatch(/extracted air.*below 2 °C.*counted once/)
  }, 120000)
})

describe('what is refused', () => {
  it.each([
    ['no values for the air', generator => { delete generator.extractedAir }, 'extractedAir'],
    ['no resistance of the ducts', generator => { delete generator.extractedAir.outsideDuctResistanceM2KPerW }, 'extractedAir.outsideDuctResistanceM2KPerW'],
    ['b above 1', generator => { generator.extractedAir.ductAmbientReductionFactor = 1.2 }, 'extractedAir.ductAmbientReductionFactor'],
    ['no lowest temperature', generator => { delete generator.extractedAir.lowestOutletC }, 'extractedAir.lowestOutletC'],
    ['no source', generator => { generator.extractedAir.source = '' }, 'extractedAir.source'],
    ['the values for the air with outdoor air', generator => { generator.upstreamSource = 'EXTERIOR_AIR' }, 'extractedAir'],
    ['a fan of the machine', generator => { generator.ducting = 'DUCTED' }, 'ducting'],
    ['air of an unheated space', generator => { generator.upstreamSource = 'AMBIENT_AIR' }, 'upstreamSource'],
    ['balanced ventilation', (_, house) => { house.ventilation = exampleHouse('double-flow').ventilation }, 'upstreamSource'],
    ['a named system in a house with one', generator => { generator.extractedAir.system = 'kitchen' }, 'extractedAir.system'],
    ['two systems and no name', (_, house) => { twoSystems(house) }, 'extractedAir.system']
  ])('%s', (_, edit, path) => { expect(issues(edit)).toContain(path) })

  it.each([
    ['balanced ventilation', full => { full.installation.components[full.installation.components.findIndex(({ kind }) => kind.endsWith('VENTILATION'))] =
      declaration(compile(exampleHouse('double-flow'), climate)).installation.components.find(({ kind }) => kind.endsWith('VENTILATION')) }, 'before or after the exchanger'],
    ['an unknown system', full => { full.installation.components.find(({ kind }) => kind === 'THERMODYNAMIC_WATER_HEATER').system.generator.extractedAir.systemId = 'other' }, 'no extraction system other'],
    ['no values for the air', full => { delete full.installation.components.find(({ kind }) => kind === 'THERMODYNAMIC_WATER_HEATER').system.generator.extractedAir }, 'generator.extractedAir Declare the ducts']
  ])('in a full declaration: %s', (_, edit, said) => {
    // Bbio does not depend on the water heater, so the declaration itself is accepted.
    const full = JSON.parse(JSON.stringify(declaration(compile(exampleExtractWater(), climate))))
    edit(full)
    const { preflight } = compileDeclaration(full, climate)
    for (const { status, issues: found } of [preflight.dh, preflight.thc]) {
      expect(status).toBe('unsupported')
      expect(found.map(({ path, message }) => path + ' ' + message).join('\n')).toContain(said)
    }
  })
})
