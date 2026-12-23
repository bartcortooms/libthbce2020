// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AIR_AIR_COOLING_MATRIX as MATRIX } from '../dist/method/core/generation/air-to-air-cooling.js'
import { prepareCoolingMatrix } from '../dist/method/core/generation/heating-thermodynamic-matrix.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/cooling-machine-performance-table.json', import.meta.url), 'utf8'))
const isFull = g => g.M_aval === g.theta_aval.length && g.M_amont === 5

/** The library cools only the air of the rooms, and takes the whole table or no measured value at all. */
const isKnown = g => g.Sys_Thermo_Fr === 'cooling-air' && (g.Statut_donnees === 'none' || isFull(g))

function tablesOf (g) {
  if (g.Statut_donnees === 'none') {
    const pivot = g.Statut_val_pivot === 'declared' ? { kind: 'DECLARED_EER', declaredEerPivot: g.Val_EER } : { kind: 'SOURCE_DEFAULT_EER' }
    return prepareCoolingMatrix(MATRIX, { performance: { ...pivot, absorbedPowerPivotW: g.Val_Pabs * 1000 } })
  }
  const cells = (name, turn) => MATRIX.downstreamC.map(t => MATRIX.upstreamC.map((_, j) => turn(g[`${name}_${j + 1}`][g.theta_aval.indexOf(String(t))])))
  return prepareCoolingMatrix(MATRIX, {
    [MATRIX.upstreamAxisKey]: MATRIX.upstreamC,
    [MATRIX.downstreamAxisKey]: MATRIX.downstreamC,
    eer: cells('Performance', v => v),
    absorbedPowerW: cells('Pabs', v => v * 1000),
    performanceStatus: cells('COR', v => v.toUpperCase())
  })
}

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings && isKnown(item.given))

describe('the performance table of a cooling machine', () => {
  it.each(calculated)('$id', ({ given, expect: wanted }) => {
    const { usefulEer, absorbedPowerW } = tablesOf(given)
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
