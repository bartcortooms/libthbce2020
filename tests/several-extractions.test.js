// AMB-155 to AMB-157: several extraction systems in one house. Expected flows and powers are worked out here from the formulas of
// Annexe III §§6.2 and 6.5, not taken from the library.
import { describe, expect, it } from 'vitest'
import * as library from '../dist/index.js'

const { compile, compileDeclaration, declaration, exampleHouse, exampleSystems, HouseInputError, simulate, siteOf, teachingClimate } = library

const area = 76, source = 'Invented for this test'
const defaultDucts = { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: area, heatedVolumeLeakageRatio: { source: 'TABLE61_DEFAULT' } }
const humiditySwitch = { kind: 'SOURCE_TABLE58_FIXED_SF_PEAK_DURATION', control: 'HUMIDITY_SWITCH', operation: 'INDEPENDENT',
  scope: 'SINGLE_ACTUAL_EXTRACTION_MOUTH', source }
const system = (id, serves, { base, peak = base, baseW, peakW, hours = 14, ducts = defaultDucts, overrun = 'UNCERTIFIED', leakageClass = 'A' }) => ({
  id, kind: 'FIXED_SINGLE_FLOW', serves, productReference: source,
  extract: { baseFlowM3PerHour: base, peakFlowM3PerHour: peak, overrun, leakageClass, ducts, flowReference: source },
  fans: { baseW, peakW, peakHoursPerWeek: hours, reference: source }
})
/** Kitchen and WC on ducts, and a fan with a humidity switch in the wall of the bathroom. */
const twoFans = () => [
  system('ground-floor', ['KITCHEN', 'SEPARATE_WC'], { base: 75, peak: 120, baseW: 12, peakW: 36 }),
  system('bathroom', ['BATHROOM_WITHOUT_WC'], { base: 15, peak: 30, baseW: 2, peakW: 5, hours: humiditySwitch, overrun: 'CERTIFIED_AUTOREGULATING', leakageClass: 'DEFAULT' })
]
/** The systems in place of the single one of a house. */
function withSystems(house, systems) {
  const { basis, wetRoomInventory, inlets } = house.ventilation
  return { ...house, ventilation: { kind: 'SEVERAL_SINGLE_FLOW', basis, wetRoomInventory, inlets, systems } }
}
const electric = (systems = twoFans()) => withSystems(exampleHouse('electric'), JSON.parse(JSON.stringify(systems)))
const climate = teachingClimate(siteOf(exampleHouse('electric')))
const issues = house => {
  try { compile(house, climate) } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues
  }
  return []
}
const edited = edit => { const house = electric(); edit(house.ventilation); return issues(house) }
const results = ({ bbio, dh, cep, cepNr }) => [bbio, dh, cep, cepNr].map(({ value }) => value)

/** Eqs. 403, 412, 419, 428 and 430, and 641. 80 Pa in a house, 0.05 m² of duct per m², a quarter of it inside. */
function byHand({ base, peak, hours, cdep, kres, share, baseW, peakW }) {
  const outlets = cdep * (peak * hours + base * (168 - hours)) / 168
  const leaks = 3600 * kres * 0.05 * area * share * 80 ** 0.667
  return { outletsM3PerHour: outlets, roomsM3PerHour: outlets + leaks / 4, fanM3PerHour: outlets + leaks,
    ductAreaM2: 0.05 * area * share, fanW: (peakW * hours + baseW * (168 - hours)) / 168 }
}
const near = (got, wanted) => { for (const [key, value] of Object.entries(wanted)) expect(got[key], key).toBeCloseTo(value, 9) }

describe('two extraction systems in one house', () => {
  let year
  const report = () => year ??= simulate(compile(electric(), climate), { hours: 'all', ledger: true })

  it('has the flows, the ducts and the power of each system', async () => {
    const [ground, bathroom] = (await report()).extractions
    // 78.75 m³/h × 1.3, and 16.25 m³/h × 1.15. A humidity switch has the default 14 hours a week (AMB-157).
    near(ground, byHand({ base: 75, peak: 120, hours: 14, cdep: 1.3, kres: 0.000027, share: 75 / 90, baseW: 12, peakW: 36 }))
    near(bathroom, byHand({ base: 15, peak: 30, hours: 14, cdep: 1.15, kres: 0.0000675, share: 15 / 90, baseW: 2, peakW: 5 }))
    expect(ground.outletsM3PerHour).toBeCloseTo(102.375, 9)
    expect(bathroom.outletsM3PerHour).toBeCloseTo(18.6875, 9)
    expect([ground.fanW, bathroom.fanW]).toEqual([14, 2.25])
    expect([ground, bathroom].map(({ systemId }) => systemId.replace(/^lesson-electric-part-/, ''))).toEqual(['ground-floor', 'bathroom'])
  }, 120000)

  it('uses the electricity of both fans in Cep', async () => {
    const { extractions, finalEnergy } = await report()
    expect(extractions.map(({ electricityKWh }) => electricityKWh)).toEqual([14 * 8.76, 2.25 * 8.76].map(value => expect.closeTo(value, 9)))
    expect(finalEnergy.detail.annual.electricity.consumed.ventilationAuxiliary / 1000).toBeCloseTo(16.25 * 8.76, 6)
  }, 120000)

  it('draws the air of both out of the rooms and closes the balance of the air in every hour', async () => {
    const { hours, extractions } = await report()
    const drawn = extractions.reduce((sum, { roomsM3PerHour }) => sum + roomsM3PerHour, 0)
    expect(hours.comfort).toHaveLength(8760)
    let furthest = 0, open = 0
    hours.comfort.forEach(({ extractKgPerS, pressureResidualKgPerS }, hour) => {
      open = Math.max(open, Math.abs(pressureResidualKgPerS))
      if (hour === 0) return
      // Eqs. 132 and 154, with the air of the hour before.
      const { airC, humidityKgPerKg: w } = hours.comfort[hour - 1].end
      const density = 1.2 * 292 / (273 + airC) * (1 + w) / (1 + w * 28.976 / 18)
      furthest = Math.max(furthest, Math.abs(-extractKgPerS / (density * drawn / 3600) - 1))
    })
    expect(open).toBeLessThan(1e-9)
    expect(furthest).toBeLessThan(1e-3)
    const heat = Array(8760).fill(0), signs = { gain: 1, loss: -1, storage: -1, residual: 0 }
    for (const { hour, kind, quantity } of hours.comfortLedger) heat[hour] += signs[kind] * quantity
    expect(Math.max(...heat.map(Math.abs))).toBeLessThan(1e-6)
  }, 120000)

  it('keeps the Bbio of the house with one system, and changes DH and Cep', async () => {
    const [one, two] = [await simulate(compile(exampleHouse('electric'), climate)), await report()]
    expect(two.bbio.value).toBe(one.bbio.value)
    for (const key of ['dh', 'cep', 'cepNr']) {
      expect(two[key].status).toBe('computed')
      expect(two[key].value).not.toBe(one[key].value)
    }
  }, 120000)

  it('says what each system serves, with its sources, and saves both', async () => {
    const study = compile(electric(), climate), { assumptions, assumptionWarnings, dh } = await report()
    const about = assumptions.filter(({ inputPath }) => /\.system\.(extract|fans|other)/.test(inputPath))
    expect(about.map(({ inputPath }) => inputPath.replace(/^.*\.system/, ''))).toEqual(['.extract', '.fans', '.otherSystems[0].extract', '.otherSystems[0].fans'])
    expect(about[0].description).toContain('kitchen, separate WC')
    expect(about[3].description).toContain('AMB-157')
    expect(assumptionWarnings).toEqual([])
    const saved = await simulate(compileDeclaration(JSON.parse(JSON.stringify(declaration(study))), climate), { indicators: ['dh'] })
    expect(saved.dh.value).toBe(dh.value)
  }, 120000)
})

it('gives the result of the whole when one system is split in two', async () => {
  const whole = exampleHouse('electric')
  Object.assign(whole.ventilation.extract, { ducts: defaultDucts })
  const { baseW, peakW } = whole.ventilation.fans
  const part = (id, serves, share) => system(id, serves, { base: 90 * share, baseW: baseW * share, peakW: peakW * share })
  const [one, two] = [
    await simulate(compile(whole, climate)),
    await simulate(compile(electric([part('a', ['KITCHEN', 'SEPARATE_WC'], 0.7), part('b', ['BATHROOM_WITHOUT_WC'], 0.3)]), climate))
  ]
  results(two).forEach((value, i) => expect(Math.abs(value / results(one)[i] - 1)).toBeLessThan(1e-10))
  for (const key of ['outletsM3PerHour', 'roomsM3PerHour', 'fanM3PerHour', 'ductAreaM2', 'fanW', 'electricityKWh']) {
    expect(two.extractions[0][key] + two.extractions[1][key], key).toBeCloseTo(one.extractions[0][key], 9)
  }
}, 120000)

it('leaves the share of a fan without ducts out when a test was done, and does not give it to the other system', async () => {
  const systems = twoFans()
  systems[1].extract.ducts = { kind: 'DECLARED', area: 0, heatedVolumeLeakageFraction: 0, airtightnessTestAtReception: 'PERFORMED' }
  const { extractions: [ground, bathroom] } = await simulate(compile(electric(systems), climate), { indicators: ['dh'] })
  expect(ground.ductAreaM2).toBeCloseTo(0.05 * area * 75 / 90, 12)
  expect(bathroom).toMatchObject({ ductAreaM2: 0, roomsM3PerHour: expect.closeTo(18.6875, 9), fanM3PerHour: expect.closeTo(18.6875, 9) })
}, 120000)

describe('a declaration that is refused', () => {
  const at = path => 'ventilation.systems' + path
  it.each([
    ['a wet room of two systems', v => { v.systems[1].serves.push('SEPARATE_WC') }, at(''), 'exactly one system'],
    ['a wet room of no system', v => { v.systems[0].serves.pop() }, at(''), 'exactly one system'],
    ['a room that the house does not have', v => { v.systems[1].serves.push('OTHER_WET_ROOM') }, at(''), '0 × other wet room'],
    ['a second kitchen', v => { v.systems[1].serves.push('KITCHEN') }, at(''), '1 × kitchen'],
    ['a room without a known name', v => { v.systems[1].serves = ['BATH'] }, at('[1].serves[0]'), 'kind of wet room'],
    ['a system without rooms', v => { v.systems[1].serves = [] }, at('[1].serves'), 'List the wet rooms'],
    ['one system in a list', v => { v.systems.pop() }, at(''), 'at least two'],
    ['the same name twice', v => { v.systems[1].id = 'ground-floor' }, at('[1].id'), 'no other system'],
    ['a high flow below the normal flow', v => { v.systems[1].extract.peakFlowM3PerHour = 10 }, at('[1].extract.peakFlowM3PerHour'), 'below the normal flow'],
    ['a fan that stops', v => { v.systems[1].extract.baseFlowM3PerHour = 0 }, at('[1].extract'), 'positive'],
    ['no ducts and no test', v => { v.systems[1].extract.ducts = { kind: 'DECLARED', area: 0, heatedVolumeLeakageFraction: 0 } }, at('[1].extract.ducts'), 'airtightness test'],
    ['default ducts for a part of the house', v => { v.systems[0].extract.ducts.dwellingShab = 40 }, at('[0].extract.ducts.dwellingShab'), 'whole dwelling'],
    ['a fan without a power', v => { delete v.systems[1].fans.peakW }, at('[1].fans.peakW'), 'positive'],
    ['an unknown way of switching', v => { v.systems[1].fans.peakHoursPerWeek = { ...humiditySwitch, control: 'CO2' } }, at('[1].fans.peakHoursPerWeek.control'), 'HUMIDITY_SWITCH'],
    ['a misspelled field', v => { v.systems[1].serve = [] }, at('[1].serve'), 'Unknown field']
  ])('%s', (_, edit, path, reason) => {
    expect(edited(edit)).toContainEqual(expect.objectContaining({ path, message: expect.stringContaining(reason) }))
  })

  it('a humidity-controlled system beside a fixed one, with the reason alone', () => {
    expect(edited(v => { v.systems[0] = { id: 'hygro', kind: 'ASSESSED_HYGRO', type: 'HYGRO_B', evaluation: { document: source } } }))
      .toEqual([expect.objectContaining({ path: at('[0].kind'), message: expect.stringContaining('evaluation') })])
  })

  it('a saved declaration with a system beside a humidity-controlled one, or with the same identity twice', () => {
    const refusal = edit => {
      const saved = declaration(compile(electric(), climate))
      edit(saved.installation.components.find(({ id }) => id === 'ventilation').system)
      const { dh } = compileDeclaration(saved, climate).preflight
      return dh.issues
    }
    expect(refusal(one => { one.otherSystems[0].systemId = one.otherSystems[0].extract.systemId = one.systemId })).toMatchObject([{ path: expect.stringMatching(/system\.otherSystems$/) }])
    expect(refusal(one => { one.otherSystems = [] })).toMatchObject([{ message: expect.stringContaining('at least one') }])
  })
})

describe('every house with fixed extraction', () => {
  const houses = Object.entries({ ...Object.fromEntries(exampleSystems.map(name => [name, exampleHouse(name)])),
    'floor-cooling': library.exampleFloorCooling(), 'floor-cet': library.exampleFloorCet(), 'floor-pv': library.exampleFloorPv(),
    'variable-flow': library.exampleVariableFlow(), logs: library.exampleLogs(), combi: library.exampleCombi(), 'gas-water': library.exampleGasWater(),
    pitched: library.examplePitched(), attic: library.exampleAttic(), drawing: library.exampleDrawing() })
    .filter(([, { ventilation }]) => ventilation.kind === 'FIXED_SINGLE_FLOW')

  it.each(houses)('takes two systems: %s', (_, house) => {
    const plain = compile(house, teachingClimate(siteOf(house)))
    const { value } = declaration(plain).building.regulatoryReferenceSurface
    const systems = twoFans()
    for (const { extract } of systems) extract.ducts = { ...defaultDucts, dwellingShab: value }
    const study = compile(withSystems(house, systems), teachingClimate(siteOf(house)))
    for (const mode of ['bbio', 'dh', 'thc']) expect(study.preflight[mode].status, mode).toBe(plain.preflight[mode].status)
    expect(study.preflight.dh.status).toBe('ready')
  })

  it('also with the shared tank outside the heated volume', async () => {
    const house = withSystems(exampleHouse('air-water'), twoFans()), at = teachingClimate(siteOf(house))
    house.installation.tank.position = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 1 }
    const { dh, cep, extractions } = await simulate(compile(house, at))
    expect([dh.status, cep.status, extractions.length]).toEqual(['computed', 'computed', 2])
  }, 120000)
})
