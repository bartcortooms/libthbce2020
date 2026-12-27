// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AIR_AIR_HEATING_MATRIX } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { AIR_WATER_HEATING_MATRIX } from '../dist/method/core/generation/air-water-heat-pump.js'
import { ECS_AIR_C, ECS_EXTRACTED_AIR_C, ECS_WATER_C, completeAirWaterEcsMatrix, prepareAirWaterEcsMatrix, prepareExtractedAirEcsMatrix } from '../dist/method/core/generation/air-water-ecs-matrix.js'
import { prepareAirWaterHeatingMatrix, prepareHeatingMatrix } from '../dist/method/core/generation/heating-thermodynamic-matrix.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-performance-table.json', import.meta.url), 'utf8'))

// The rows and columns in the order in which they are entered, as Table 150 lists them.
const FIRST_WATER = [32.5, 42.5, 51, 23.5, 60]
const FIRST_AIR = [7, -7, 2, 20, -15]
// The rooms of Tableau 153.
const FIRST_ROOM = [20, 15, 25, 10, 5]
// Tableau 177, for hot water.
const FIRST_TAP = [45, 35, 25, 55, 15, 65, 5]
const FIRST_TAP_AIR = [7, 2, 20, -7, 35]
const LARGE = 100

const AXES = {
  'heating-water': [AIR_WATER_HEATING_MATRIX.downstreamC, AIR_WATER_HEATING_MATRIX.upstreamC],
  'heating-air': [AIR_AIR_HEATING_MATRIX.downstreamC, AIR_AIR_HEATING_MATRIX.upstreamC],
  'dhw-outdoor': [ECS_WATER_C, ECS_AIR_C],
  'dhw-extract': [ECS_WATER_C, ECS_EXTRACTED_AIR_C]
}

/** The entered cells for some rows and columns. The specification has kW, and the library W. */
function cells (g, rows, columns, upstream) {
  const of = (name, turn) => rows.map(t => columns.map(c => turn(g[`${name}_${upstream.indexOf(c) + 1}`][g.theta_aval.indexOf(String(t))])))
  return { cop: of('Performance', v => v), absorbedPowerW: of('Pabs', v => v * 1000), performanceStatus: of('COR', v => v.toUpperCase()) }
}

const isFull = g => g.M_aval === g.theta_aval.length && g.M_amont === 5
const isHeating = g => g.Sys_Thermo.startsWith('heating')
const provenance = { source: 'invented', basis: 'invented' }

/** What the library can take: the whole table, the pivot alone, or any printed selection. On extracted air it takes the pivot only. */
function isKnown (g) {
  if (!(g.Sys_Thermo in AXES)) return false
  if (g.Sys_Thermo === 'dhw-extract') return g.Statut_donnees === 'none'
  return true
}

/** The library has the heat at the pivot as an input. Here it is the one the specification finds. */
function tablesOf (g, heat) {
  const [downstream, upstream] = AXES[g.Sys_Thermo]
  const nominal = { nominalHeatingPowerAt7W: heat * 1000 }
  if (g.Statut_donnees === 'none') {
    const pivot = {
      absorbedPowerPivotW: g.Val_Pabs * 1000,
      ...(g.Statut_val_pivot === 'declared' ? { kind: 'DECLARED_COP', declaredCopPivot: g.Val_COP } : { kind: 'SOURCE_DEFAULT_COP' })
    }
    return isHeating(g) ? prepareHeating(g, { performance: { ...pivot, ...nominal } }) : prepareWater({ performance: pivot }, g.Sys_Thermo)
  }
  if (isFull(g)) {
    const full = cells(g, downstream, upstream, upstream)
    if (g.Sys_Thermo === 'dhw-outdoor') return prepareWater({ airTemperaturesC: upstream, downstreamWaterTemperaturesC: downstream, ...full })
    const matrix = g.Sys_Thermo === 'heating-water' ? AIR_WATER_HEATING_MATRIX : AIR_AIR_HEATING_MATRIX
    return prepareHeating(g, { [matrix.upstreamAxisKey]: upstream, [matrix.downstreamAxisKey]: downstream, ...full })
  }
  if (g.Sys_Thermo === 'dhw-outdoor') {
    const rows = downstream.filter(t => FIRST_TAP.slice(0, g.M_aval).includes(t)), columns = upstream.filter(t => FIRST_TAP_AIR.slice(0, g.M_amont).includes(t))
    const measured = cells(g, rows, columns, upstream), { cop, absorbedPowerW, performanceStatus } = measured
    if (g.M_aval !== 1 || g.M_amont !== 1) {
      return completeAirWaterEcsMatrix({ kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' },
        performance: { kind: 'MEASURED_CELLS', airTemperaturesC: columns, downstreamWaterTemperaturesC: rows, ...measured } }, 'spec')
    }
    return prepareWater({ performance: { kind: 'MEASURED_PIVOT', status: performanceStatus[0][0], copPivot: cop[0][0], absorbedPowerPivotW: absorbedPowerW[0][0] } })
  }
  // The library wants the chosen rows and columns in the order of the table.
  const rows = downstream.filter(t => (g.Sys_Thermo === 'heating-air' ? FIRST_ROOM : FIRST_WATER).slice(0, g.M_aval).includes(t))
  const columns = upstream.filter(t => FIRST_AIR.slice(0, g.M_amont).includes(t))
  if (g.Sys_Thermo === 'heating-air') {
    return prepareHeating(g, { performance: { kind: 'MEASURED_CELLS', indoorAirTemperaturesC: rows, outdoorAirTemperaturesC: columns, ...cells(g, rows, columns, upstream), ...nominal } })
  }
  return prepareHeating(g, {
    generatorId: 'machine', generationId: 'generation', groupId: 'group', identicalMachines: 1, idleRatio: {}, compressor: {}, limits: {},
    performance: {
      kind: 'SOURCE_COMPLETE_MEASURED_HEATING', downstreamSelectionCount: g.M_aval, upstreamSelectionCount: g.M_amont,
      meanWaterTemperaturesC: rows, airTemperaturesC: columns, ...cells(g, rows, columns, upstream), ...nominal, measurementProvenance: provenance
    }
  })
}

function prepareHeating (g, product) {
  if (g.Sys_Thermo === 'heating-air') return prepareHeatingMatrix(AIR_AIR_HEATING_MATRIX, product)
  return prepareAirWaterHeatingMatrix(AIR_WATER_HEATING_MATRIX, { kind: 'AIR_OUTDOOR_WATER_HEATING', service: 'HEATING', ...product })
}

function prepareWater (product, air) {
  if (air === 'dhw-extract') return prepareExtractedAirEcsMatrix({ kind: 'AIR_EXTRACT_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' }, ...product }, 'spec')
  return prepareAirWaterEcsMatrix({ kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' }, ...product }, 'spec', { admitMeasuredPivot: true })
}

/** The heat at the pivot in kW, as the specification finds it. */
const heatOf = wanted => wanted.COP_pivot * wanted.Pabs_pivot
const isTooLarge = item => isHeating(item.given) && !(item.given.Statut_donnees === 'measured' && isFull(item.given)) && heatOf(item.expect) >= LARGE

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings && isKnown(item.given))

describe('the performance table of a heat pump', () => {
  it.each(calculated.filter(item => !isTooLarge(item)))('$id', ({ given, expect: wanted }) => {
    const { usefulCop, usefulEcsCop, absorbedPowerW } = tablesOf(given, heatOf(wanted))
    const [downstream, upstream] = AXES[given.Sys_Thermo]
    given.theta_aval.forEach((t, row) => {
      const i = downstream.indexOf(Number(t))
      for (let j = 0; j < upstream.length; j++) {
        for (const [name, got] of [['COP_util', (usefulCop ?? usefulEcsCop)[i][j]], ['Pabs_util', absorbedPowerW[i][j] / 1000]]) {
          const value = wanted[`${name}_${j + 1}`][row]
          expect(Math.abs(got - value), `${name} ${t} ${upstream[j]}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(value)))
        }
      }
    })
  })

  // A known limit of the library: it has no defaults for a heating machine of 100 kW or more.
  it.each(calculated.filter(isTooLarge))('$id is too large for the library', ({ given, expect: wanted }) => {
    expect(() => tablesOf(given, heatOf(wanted))).toThrow(/100/)
  })

  // The library takes only the entered cells, so it cannot be given a value outside them, nor a list of rows.
  const said = ['refused-a-needed-cop-is-0', 'refused-a-needed-power-is-0', 'refused-a-needed-status-is-missing', 'refused-no-rows-entered',
    'refused-no-columns-entered', 'refused-half-a-row', 'refused-half-a-column', 'refused-too-many-rows', 'refused-too-many-columns',
    'refused-no-power-at-the-pivot', 'refused-declared-cop-of-0']
  it.each(cases.filter(item => said.includes(item.id)))('$id', ({ given }) => {
    expect(() => tablesOf(given, 10)).toThrow()
  })
})
