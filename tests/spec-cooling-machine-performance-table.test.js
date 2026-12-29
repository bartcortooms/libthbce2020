// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AIR_AIR_COOLING_MATRIX } from '../dist/method/core/generation/air-to-air-cooling.js'
import { WATER_COOLING_MATRIX } from '../dist/method/core/generation/water-cooling-matrix.js'
import { prepareCoolingMatrix } from '../dist/method/core/generation/heating-thermodynamic-matrix.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/cooling-machine-performance-table.json', import.meta.url), 'utf8'))
const isFull = g => g.M_aval === g.theta_aval.length && g.M_amont === 5
// Tableaux 195 and 198, in the order in which the temperatures are entered.
const FIRST_DOWNSTREAM = { 'cooling-air': [27, 22, 32, 37], 'cooling-water': [9.5, 20.5, 15, 26, 4] }
const FIRST_OUTDOOR = [35, 25, 15, 5, 45]

const matrixOf = g => g.Sys_Thermo_Fr === 'cooling-air' ? AIR_AIR_COOLING_MATRIX : WATER_COOLING_MATRIX

function tablesOf (g) {
  const MATRIX = matrixOf(g)
  if (g.Statut_donnees === 'none') {
    const pivot = g.Statut_val_pivot === 'declared' ? { kind: 'DECLARED_EER', declaredEerPivot: g.Val_EER } : { kind: 'SOURCE_DEFAULT_EER' }
    return prepareCoolingMatrix(MATRIX, { performance: { ...pivot, absorbedPowerPivotW: g.Val_Pabs * 1000 } })
  }
  const rows = MATRIX.downstreamC.filter(t => FIRST_DOWNSTREAM[g.Sys_Thermo_Fr].slice(0, g.M_aval).includes(t))
  const columns = MATRIX.upstreamC.filter(t => FIRST_OUTDOOR.slice(0, g.M_amont).includes(t))
  const cells = (name, turn) => rows.map(t => columns.map(c => turn(g[`${name}_${MATRIX.upstreamC.indexOf(c) + 1}`][g.theta_aval.indexOf(String(t))])))
  const measured = {
    [MATRIX.upstreamAxisKey]: columns,
    [MATRIX.downstreamAxisKey]: rows,
    eer: cells('Performance', v => v),
    absorbedPowerW: cells('Pabs', v => v * 1000),
    performanceStatus: cells('COR', v => v.toUpperCase())
  }
  return prepareCoolingMatrix(MATRIX, isFull(g) ? measured : { performance: { kind: 'MEASURED_CELLS', ...measured } })
}

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings)

describe('the performance table of a cooling machine', () => {
  it.each(calculated)('$id', ({ given, expect: wanted }) => {
    const { usefulEer, absorbedPowerW } = tablesOf(given), MATRIX = matrixOf(given)
    given.theta_aval.forEach((t, row) => {
      const i = MATRIX.downstreamC.indexOf(Number(t))
      for (let j = 0; j < MATRIX.upstreamC.length; j++) {
        for (const [name, got] of [['EER_util', usefulEer[i][j]], ['Pabs_util', absorbedPowerW[i][j] / 1000]]) {
          const value = wanted[`${name}_${j + 1}`][row]
          expect(Math.abs(got - value), `${name} ${t} ${MATRIX.upstreamC[j]}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(value)))
        }
      }
    })
  })

  it.each(cases.filter(item => ['refused-no-power-at-the-pivot', 'refused-declared-eer-of-0'].includes(item.id)))('$id', ({ given }) => {
    expect(() => tablesOf(given)).toThrow()
  })
})
