// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ECS_AIR_C, ECS_EXTRACTED_AIR_C, ECS_WATER_C } from '../dist/method/core/generation/air-water-ecs-matrix.js'
import { prepareThermodynamicWaterHeaterGenerator } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-water-heater-data.json', import.meta.url), 'utf8'))
const STATUS = { certified: 'CERTIFIED', justified: 'JUSTIFIED', default: 'SOURCE_DEFAULT' }

const isExtract = g => g.Type_source_chaleur === 'extract'

/** The library places the pivot by itself, and takes the share at rest from its caller. */
const machineOf = (g, idleRatio) => prepareThermodynamicWaterHeaterGenerator({
  generatorId: 'pump',
  generationId: 'generation',
  groupId: 'group',
  service: 'ECS',
  kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER',
  upstreamSource: isExtract(g) ? 'EXTRACT_AIR' : 'EXTERIOR_AIR',
  ...(isExtract(g) ? { extractedAir: { outsideDuctResistanceM2KPerW: 1, ductAmbientReductionFactor: 1, lowestOutletC: 'NONE' } } : {}),
  ducting: 'NON_DUCTED',
  identicalMachines: 1,
  idleRatio,
  compressorControl: 'ON_OFF',
  seasonalOperation: 'ALL_YEAR',
  ecs: {
    kind: isExtract(g) ? 'AIR_EXTRACT_WATER_ECS' : 'AIR_OUTDOOR_WATER_ECS',
    service: 'ECS',
    performance: { kind: 'MEASURED_PIVOT', status: STATUS[g.Statut_essai], copPivot: g.Val_COP_pivot, absorbedPowerPivotW: g.Val_Pabs_pivot * 1000 },
    limits: { selector: 'NONE' }
  }
})
const idleOf = wanted => wanted.Statut_taux === 'default' ? { status: 'SOURCE_DEFAULT' } : { status: STATUS[wanted.Statut_taux], ratio: wanted.Taux }
// Water at 45 °C with outdoor air at 7 °C, the third column, or with extracted air at 20 °C, the fourth.
const columnOf = g => isExtract(g) ? '_4' : '_3'
// An independent case names only what its reader worked out.
const complete = item => ['Statut_taux', 'Taux', ...['Performance', 'COR', 'Pabs'].map(name => name + columnOf(item.given))].every(name => name in item.expect)
const compared = cases.filter(item => item.expect !== 'refused' && !item.readings && (isExtract(item.given) || item.given.Type_source_chaleur.startsWith('outdoor')) && complete(item))

describe('the data of a heat pump water heater', () => {
  it('has cases with each sort of air', () => {
    expect(new Set(compared.map(({ given }) => isExtract(given)))).toEqual(new Set([true, false]))
  })

  it.each(compared)('$id', ({ given, expect: wanted }) => {
    const machine = machineOf(given, idleOf(wanted))
    expect(machine.correctedIdleRatio).toBe(wanted.Taux)
    // The pivot of the library stands in the same cell. A justified COP loses a tenth there.
    const row = given.theta_aval.indexOf('45')
    const [water, air] = [ECS_WATER_C.indexOf(45), isExtract(given) ? ECS_EXTRACTED_AIR_C.indexOf(20) : ECS_AIR_C.indexOf(7)]
    expect(machine.matrix.absorbedPowerW[water][air]).toBeCloseTo(wanted['Pabs' + columnOf(given)][row] * 1000, 9)
    expect(machine.matrix.usefulEcsCop[water][air]).toBeCloseTo(wanted['Performance' + columnOf(given)][row] * (wanted['COR' + columnOf(given)][row] === 'justified' ? 0.9 : 1), 12)
  })

  it.each(compared.filter(item => item.given.Is_aux === 'yes'))('$id, with another status of the share at rest', ({ given }) => {
    const status = given.Statut_essai === 'certified' ? 'JUSTIFIED' : 'CERTIFIED'
    expect(() => machineOf(given, { status, ratio: 0 })).toThrow()
  })

  it.each(cases.filter(item => ['refused-cop-of-zero', 'refused-machine-without-power'].includes(item.id)))('$id', ({ given }) => {
    expect(() => machineOf(given, { status: 'SOURCE_DEFAULT' })).toThrow()
  })
})
