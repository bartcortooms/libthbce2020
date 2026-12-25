import { describe, expect, it } from 'vitest'
import {
  compile, compileShape, declaration, exampleCombi, exampleGasWater, exampleHouse, exampleLogs, HouseInputError, simulate, siteOf, teachingClimate, tryCompile
} from '../dist/index.js'
import { BAHIA_V12_EXTENDED_ROWS } from '../dist/method/authoring/bahia-extended-rows.js'
import { deriveResidentialBbioHygieneFlows, residentialOutletPeakFlow } from '../dist/method/core/ventilation/conventional-ventilation-flows.js'

const { structuredClone } = globalThis
const rooms = (main, [bathsWithWc, baths, others, wcs]) => ({ numberOfMainRooms: main, numberOfBathroomsWithWc: bathsWithWc,
  numberOfBathroomsWithoutWc: baths, numberOfOtherWetRooms: others, numberOfSeparateWcs: wcs })
const evaluation = { document: 'Avis Technique 14.5/17-2266', version: 'V12', table: '31a', page: '54' }
const ducts = { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: 76, heatedVolumeLeakageRatio: { source: 'TABLE61_DEFAULT' } }

function withVentilation(house, main, ventilation) {
  house.scenario.actualEquipment.ventilation = 'HYGRO_SINGLE_FLOW'
  house.geometry.mainRooms = main
  return { ...house, ventilation }
}
/** The F4 row with one bathroom and one WC, read on p. 54: 61.0, 1.09, 101.1. Peak 135 + 30 + 30. */
const own = (patch = {}) => ({
  kind: 'ASSESSED_HYGRO', type: 'HYGRO_B', basis: 'REFERENCE_EQUIPMENT', wetRoomInventory: rooms(4, [0, 1, 0, 1]), evaluation,
  certificationReference: 'certificate of the parts',
  extract: { equivalentFlowM3PerHour: 61, peakFlowM3PerHour: 195, overrunFactor: 1.09, leakageClass: 'A', ducts, ...patch.extract },
  inlets: { kind: 'FIXED_EXTERIOR', moduleM3PerHour: 101.1, reverseFlowFactor: 1, ...patch.inlets },
  fans: { baseW: 7, peakW: 25, peakHoursPerWeek: 7, reference: 'fan of the lesson', ...patch.fans }
})
const listed = (main, layout, wet, mouths) => ({
  kind: 'ASSESSED_HYGRO_B_BAHIA_V12', profile: `BAHIA_V12_HYGRO_B_F${main}_${layout}_PREMIUM_MW`, optionalElectrofilter: 'ABSENT',
  wetRoomInventory: rooms(main, wet), basis: 'REFERENCE_EQUIPMENT', certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT',
  certificationReference: 'certificate of the parts', installedCompositionReference: 'mouths', applicabilityReference: 'layout',
  controlReference: 'timer', fanBaseW: 7, fanPeakW: 25, fanPowerReference: 'fan of the lesson', leakageClass: 'A', ducts,
  control: { kind: 'INDEPENDENT_TIMED_KITCHEN_AND_WC', source: 'timer' },
  composition: { extractor: 'EasyHOME HYGRO COMPACT Premium MW', mouths, livingRoomEhCount: 1, actualBedroomCount: main - 1, bedroomEhCount: main - 1 }
})
const climate = teachingClimate(siteOf(exampleHouse('electric')))
const electric = (main, ventilation) => withVentilation(exampleHouse('electric'), main, ventilation)
const component = study => declaration(study).installation.components.find(({ id }) => id === 'ventilation')
/** What the hours use of the installed ventilation, without names and references. */
function physics(study) {
  const { system: { extract, fans, usage, extras }, airInlets } = component(study)
  const { equivalentFlow, peakFlow, peakHoursPerWeek, overrunFactor } = extract.assessment
  return { equivalentFlow, peakFlow, peakHoursPerWeek, overrunFactor, leakageClass: extract.leakageClass, ducts: extract.ducts, fans, usage, extras,
    module: airInlets.module, reverse: airInlets.reverseFlowFactor }
}
const issues = ventilation => tryCompile(electric(4, ventilation), climate).issues ?? []
const paths = ventilation => issues(ventilation).map(({ path }) => path)

// Avis Technique 14.5/17-2266_V12, read on the page images. [flow, Cdep2, Smea], pp. 54 and 55.
const base = {
  shared: { 2: [39.6, 1.06, 52.3], 3: [56.8, 1.05, 72.2], 4: [60.2, 1.04, 102.3], 5: [62.9, 1.04, 131.2] },
  apart: { 3: [57.9, 1.09, 71], 4: [61, 1.09, 101.1], 5: [63.7, 1.08, 129.5] },
  twoShared: { 6: [116.1, 1.05, 143.5], 7: [118.6, 1.04, 172.9] },
  three: { 6: [99.6, 1.07, 152.2], 7: [102.2, 1.07, 182.6] }
}
const added = { bath: [5.4, -2.9], wc: [5.4, -3.3], shared: [11, -5.8] }
// Qtemp, pp. 22, 26 and 27. A bathroom without WC has no Qtemp: the order of 1982 gives 15 or 30.
const qtemp = { C36: 90, C21: 135, W13: 30, BW21: 30, BW22: 50 }
/** Layout, wet rooms, starting row, additions that the line of this row does not grey. */
const layouts = [
  ['1BATHWC_1BATH', [1, 1, 0, 0], 'shared', ['bath']], ['1BATHWC_1WC', [1, 0, 0, 1], 'shared', ['wc']],
  ['2BATHWC', [2, 0, 0, 0], 'shared', ['shared']], ['2BATHWC_1WC', [2, 0, 0, 1], 'shared', ['shared', 'wc'], [3, 4, 5]],
  ['2BATHWC_1WC', [2, 0, 0, 1], 'twoShared', ['wc']], ['2BATH_1WC', [0, 2, 0, 1], 'apart', ['bath']],
  ['1BATH_2WC', [0, 1, 0, 2], 'apart', ['wc']], ['2BATH_2WC', [0, 2, 0, 2], 'apart', ['bath', 'wc'], [3, 4]],
  ['1BATHWC_1BATH_1WC', [1, 1, 0, 1], 'apart', ['shared']], ['1BATHWC_1BATH_2WC', [1, 1, 0, 2], 'apart', ['shared', 'wc']],
  ['1BATHWC_1BATH_2WC', [1, 1, 0, 2], 'three', ['wc']]
].flatMap(([layout, wet, start, more, only]) => Object.entries(base[start]).filter(([main]) => !only || only.includes(Number(main)))
  .map(([main, values]) => ({ layout, wet, main: Number(main), values, more })))

/** The heat pump of `air-water` for the radiators alone, and the electric tank of `electric`. */
function heatPumpBesideTank() {
  const house = exampleHouse('air-water'), { domesticHotWater } = exampleHouse('electric').installation
  const { operatingWaterC, ...start } = house.initial, recoveredHydraulicHeatWh = { convective: 0, radiative: 0 }, source = 'test'
  const { hp, radiatorEmitter, hydraulic, generationControl, heatingProgramming, unheatedBufferFactor, ecsEmitter } = house.installation
  Object.assign(house.scenario.actualEquipment, { heating: 'AIR_WATER_HEATING', domesticHotWater: 'DIRECT_JOULE_STORAGE' })
  return { ...house,
    initial: { ...start, heating: { thC: { remainingEnergyWh: 0, undersizedHours: 0, operatingWaterC, recoveredHydraulicHeatWh, source },
      thD: { recoveredHydraulicHeatWh, source } } },
    installation: { kind: 'HEATING_ONLY_AIR_WATER_HP_RADIATORS_SEPARATE_ELECTRIC_STORAGE', basis: 'REFERENCE_EQUIPMENT', source,
      heatingGenerator: { ...hp.heating, source: hp.source, basis: 'REFERENCE_EQUIPMENT' }, radiatorEmitter, hydraulic, generationControl,
      heatingProgramming, unheatedBufferFactor, ecsEmitter, domesticHotWater } }
}

describe('BAHIA rows with extra wet rooms (AMB-132)', () => {
  it('has the two layouts of five main rooms worked by hand', () => {
    // 63.7 + 5.4 and 129.5 − 2.9; 135 + 30 + 30 + 30.
    expect(BAHIA_V12_EXTENDED_ROWS.BAHIA_V12_HYGRO_B_F5_2BATH_1WC_PREMIUM_MW)
      .toEqual({ mainRooms: 5, wetCounts: [0, 2, 0, 1], mouths: ['C21', 'B21', 'W13', 'B21'], equivalentFlow: 69.1, cdep2: 1.08, smea: 126.6, peak: 225 })
    // 63.7 + 11.0 and 129.5 − 5.8; 135 + 30 + 30 + 30.
    expect(BAHIA_V12_EXTENDED_ROWS.BAHIA_V12_HYGRO_B_F5_1BATHWC_1BATH_1WC_PREMIUM_MW)
      .toEqual({ mainRooms: 5, wetCounts: [1, 1, 0, 1], mouths: ['C21', 'B21', 'W13', 'BW21'], equivalentFlow: 74.7, cdep2: 1.08, smea: 123.7, peak: 225 })
  })
  it('has no other row than these', () => expect(Object.keys(BAHIA_V12_EXTENDED_ROWS).toSorted())
    .toEqual(layouts.map(({ layout, main }) => `BAHIA_V12_HYGRO_B_F${main}_${layout}_PREMIUM_MW`).toSorted()))
  it.each(layouts)('F$main $layout', ({ layout, wet, main, values: [flow, cdep, smea], more }) => {
    const row = BAHIA_V12_EXTENDED_ROWS[`BAHIA_V12_HYGRO_B_F${main}_${layout}_PREMIUM_MW`]
    expect(row.wetCounts).toEqual(wet)
    expect(row.equivalentFlow).toBeCloseTo(more.reduce((sum, id) => sum + added[id][0], flow), 9)
    expect(row.smea).toBeCloseTo(more.reduce((sum, id) => sum + added[id][1], smea), 9)
    expect(row.cdep2).toBe(cdep)
    const mouths = [main === 2 ? 'C36' : 'C21', ...Array(wet[0]).fill(main > 5 ? 'BW22' : 'BW21'), ...Array(wet[1]).fill('B21'), ...Array(wet[3]).fill('W13')]
    expect(row.mouths.toSorted()).toEqual(mouths.toSorted())
    expect(row.peak).toBe(mouths.reduce((sum, mouth) => sum + (qtemp[mouth] ?? (main === 2 ? 15 : 30)), 0))
    expect(row.peak).toBeGreaterThanOrEqual(residentialOutletPeakFlow(rooms(main, wet)))
    expect(mouths.length - 1).toBeLessThanOrEqual(4)
    expect(physics(compile(electric(main, listed(main, layout, wet, row.mouths)), climate)))
      .toMatchObject({ equivalentFlow: row.equivalentFlow, overrunFactor: cdep, module: row.smea, peakFlow: row.peak, peakHoursPerWeek: 7 })
  })
  it('gives an earlier row with two main rooms the 15 m³/h of its bathroom: 90 + 15 + 30', () => {
    expect(physics(compile(electric(2, listed(2, '1BATH_1WC', [0, 1, 0, 1], ['C36', 'B21', 'W13'])), climate)).peakFlow).toBe(135)
  })
})

describe('assessed values of the author (AMB-130)', () => {
  const profile = listed(4, '1BATH_1WC', [0, 1, 0, 1], ['C21', 'B21', 'W13'])

  it('gives Bbio, DH and Cep of the row with the same values', async () => {
    const [a, b] = await Promise.all([profile, own()].map(ventilation => simulate(compile(electric(4, ventilation), climate))))
    for (const indicator of ['bbio', 'dh', 'cep']) {
      expect(a[indicator].status).toBe('computed')
      expect(b[indicator].value).toBe(a[indicator].value)
    }
    // The report names the evaluation.
    const sources = b.assumptions.filter(({ source }) => source === 'Avis Technique 14.5/17-2266, version V12, table 31a, page 54')
    expect(sources.map(({ inputPath }) => inputPath.replace(/^.*\]\./, ''))).toEqual(['system.extract.assessment', 'airInlets'])
    expect(sources[0].description).toContain('equivalent flow 61 m³/h, peak 195 m³/h, Cdep 1.09')
    expect(b.cep.assumptionsUsed).toEqual(expect.arrayContaining(sources))
  }, 120000)

  it.each(['electric', 'air-air', 'air-water', 'gas', 'pellet'])('stands where the row stands: %s', system => {
    const [a, b] = [profile, own()].map(ventilation => compile(withVentilation(exampleHouse(system), 4, ventilation), climate))
    expect(physics(b)).toEqual(physics(a))
    expect(declaration(b).building).toEqual(declaration(a).building)
    expect(declaration(b).assumptions.some(({ source }) => source.includes('table 31a, page 54'))).toBe(true)
  })
  it.each([['logs', exampleLogs], ['gas water', exampleGasWater], ['combi', exampleCombi], ['a heat pump beside a tank', heatPumpBesideTank]])('works with %s', (_, example) => {
    const house = example(), study = compile(withVentilation(house, 4, own()), teachingClimate(siteOf(house)))
    expect(physics(study).equivalentFlow).toBe(61)
    expect(declaration(study).assumptions.some(({ source }) => source.includes('table 31a, page 54'))).toBe(true)
  })

  it('stays with a described shape', async () => {
    const wallM = 0.35, junction = source => ({ psiValue: 0.1, sfC: 0, sfE: 0, source })
    const { envelope, ...house } = electric(4, own())
    delete house.geometry
    const corners = [[0, 0], [10 + 2 * wallM, 0], [10 + 2 * wallM, 8 + 2 * wallM], [0, 8 + 2 * wallM]]
    const input = { ...house, shape: {
      outline: corners.map(([xM, yM]) => ({ xM, yM })), rotationClockwiseDegrees: 0, wallThicknessM: wallM,
      sides: ['south', 'east', 'north', 'west'].map(id => ({ id, beyond: 'OUTSIDE' })),
      levels: [{ heightM: 2.5, habitableM2: 76, mainRooms: 4,
        openings: [{ id: 'living', sideId: 'south', typeId: 'clear', startM: 1, sillM: 0.2, widthM: 5, heightM: 2 }] }],
      roof: { kind: 'FLAT' }, source: 'sketch' },
    envelope: { wall: envelope.wall, roof: envelope.roof, slab: envelope.slab, windowTypes: envelope.windowTypes,
      junctions: { wallRoof: junction('roof'), wallFloor: junction('slab'), outsideCorner: junction('corner') } } }
    const study = compileShape(input, climate)
    expect(physics(study)).toEqual(physics(compile(electric(4, own()), climate)))
    expect(declaration(study).assumptions.some(({ source }) => source.includes('table 31a, page 54'))).toBe(true)
    const [mine, row] = await Promise.all([study, compileShape({ ...input, ventilation: profile }, climate)].map(item => simulate(item)))
    for (const indicator of ['bbio', 'dh', 'cep']) expect(mine[indicator].value).toBe(row[indicator].value)
    const low = structuredClone(input)
    low.ventilation.extract.peakFlowM3PerHour = 100
    expect(() => compileShape(low, climate)).toThrow(HouseInputError)
  }, 120000)

  it('takes hygro A with fixed inlets (Table 30a, p. 52: 72.2, 1.07, 135)', () => {
    const study = compile(electric(4, { ...own({ extract: { equivalentFlowM3PerHour: 72.2, overrunFactor: 1.07 }, inlets: { moduleM3PerHour: 135 } }), type: 'HYGRO_A' }), climate)
    expect(physics(study)).toMatchObject({ equivalentFlow: 72.2, overrunFactor: 1.07, module: 135 })
  })
})

describe('checks on the assessed values', () => {
  const ventilation = 'ventilation.'
  it.each(['document', 'version', 'table', 'page'])('needs the %s of the evaluation', field => {
    const value = own()
    value.evaluation = { ...evaluation, [field]: ' ' }
    expect(paths(value)).toEqual([ventilation + 'evaluation.' + field])
    delete value.evaluation[field]
    expect(paths(value)).toEqual([ventilation + 'evaluation.' + field])
  })
  it('needs the evaluation itself and the certificate', () => {
    const { evaluation: _, ...bare } = own()
    void _
    expect(paths(bare)).toEqual([ventilation + 'evaluation'])
    expect(paths({ ...own(), certificationReference: '' })).toEqual([ventilation + 'certificationReference'])
  })

  // Article 3, four main rooms: kitchen 120, bathroom 30, single WC 30, several WCs 15 each, other wet room 15.
  it.each([[[0, 1, 0, 1], 180], [[1, 0, 0, 0], 150], [[1, 1, 0, 1], 195], [[0, 2, 1, 2], 225]])('wants a peak that serves the wet rooms %j: %i m³/h', (wet, least) => {
    expect(residentialOutletPeakFlow(rooms(4, wet))).toBe(least)
    const at = peakFlowM3PerHour => ({ ...own({ extract: { peakFlowM3PerHour } }), wetRoomInventory: rooms(4, wet) })
    expect(issues(at(least))).toEqual([])
    expect(issues(at(least - 1))).toMatchObject([{ path: ventilation + 'extract.peakFlowM3PerHour', message: expect.stringContaining(`at least ${least} m³/h`) }])
  })
  it('adds no floor for the whole dwelling to the peak, unlike Bbio', () => {
    // F5 with one bathroom with WC: 135 + 30, where the Article 4 total makes the peak of Bbio 105 − 45 + 135.
    expect(residentialOutletPeakFlow(rooms(5, [1, 0, 0, 0]))).toBe(165)
    expect(deriveResidentialBbioHygieneFlows(rooms(5, [1, 0, 0, 0])).peak).toBe(195)
  })
  it('wants the main rooms of the geometry', () => expect(paths({ ...own(), wetRoomInventory: rooms(5, [0, 1, 0, 1]) })).toContain(ventilation + 'wetRoomInventory'))

  it('refuses a mean above the peak, and a peak that uses up the week', () => {
    expect(paths(own({ extract: { equivalentFlowM3PerHour: 196 }, inlets: { moduleM3PerHour: 300 } }))).toEqual([ventilation + 'extract.equivalentFlowM3PerHour'])
    // 168 × 61 = 10248 and 195 × 52.55 = 10248.
    expect(paths(own({ fans: { peakHoursPerWeek: 52.5 } }))).toEqual([])
    expect(paths(own({ fans: { peakHoursPerWeek: 52.6 } }))).toEqual([ventilation + 'extract.peakFlowM3PerHour'])
  })
  it('accepts inlets below the flow, and refuses them when the leaks cannot make up for it (AMB-131)', () => {
    // Outer walls 90 m² and roof 80 m²: at 20 Pa they leak q4 × 170 × 5^(2/3) = q4 × 497.1 m³/h. The flow is 1.09 × 61 = 66.49.
    const at = (q4PaSurf, moduleM3PerHour) => tryCompile({ ...electric(4, own({ inlets: { moduleM3PerHour } })), q4PaSurf }, climate).issues ?? []
    expect(at(0.1, 17)).toEqual([])
    expect(at(0.1, 16.5)).toMatchObject([{ path: ventilation + 'inlets.moduleM3PerHour', message: expect.stringContaining('66.2 m³/h, less than the 66.5 m³/h') }])
    expect(at(0, 66)).toHaveLength(1)
    expect(at(0.6, 40)).toEqual([])
  })
  it.each([
    ['extract', 'equivalentFlowM3PerHour', 0], ['extract', 'peakFlowM3PerHour', -1], ['extract', 'overrunFactor', 0], ['extract', 'leakageClass', 'D'],
    ['inlets', 'moduleM3PerHour', 0], ['inlets', 'reverseFlowFactor', 1.1], ['inlets', 'kind', 'SELF_REGULATING'],
    ['fans', 'baseW', 0], ['fans', 'peakW', -1], ['fans', 'peakHoursPerWeek', 168], ['fans', 'reference', '']
  ])('names %s.%s', (part, field, value) => expect(paths(own({ [part]: { [field]: value } }))).toContain(ventilation + part + '.' + field))
  it.each(['extract', 'inlets', 'fans', 'wetRoomInventory'])('names a missing %s', part => {
    const value = own()
    delete value[part]
    expect(paths(value)).toContain(ventilation + part)
  })
  it('wants the ducts of this house', () =>
    expect(paths(own({ extract: { ducts: { ...ducts, dwellingShab: 80 } } }))).toEqual([ventilation + 'extract.ducts.dwellingShab']))
  it('refuses a field it does not know', () => expect(paths({ ...own(), profile: 'mine' })).toEqual([ventilation + 'profile']))
})
