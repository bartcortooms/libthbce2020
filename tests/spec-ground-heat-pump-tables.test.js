// The tables of a ground-source heat pump, against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GROUND_TABLES, prepareGroundTables } from '../dist/method/core/generation/ground-heat-pump-tables.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-performance-table.json', import.meta.url), 'utf8'))
const { WATER_CIRCUIT_IN_GROUND: water, REFRIGERANT_PIPES_IN_GROUND: soil } = GROUND_TABLES
const TABLES = { 'heating-brine-to-water': water.heating, 'dhw-brine': water.ecs, 'heating-soil-to-water': soil.heating, 'dhw-soil': soil.ecs }
const known = cases.filter(({ given }) => given.Sys_Thermo in TABLES)

/** The entered cells, in the order of the printed table. The specification has kW, and the library W. */
function performanceOf (given) {
  const table = TABLES[given.Sys_Thermo]
  if (given.Statut_donnees === 'none') {
    const absorbedPowerPivotW = given.Val_Pabs * 1000
    return given.Statut_val_pivot === 'declared' ? { kind: 'DECLARED_COP', declaredCopPivot: given.Val_COP, absorbedPowerPivotW }
      : { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW }
  }
  const first = (axis, order, count) => axis.filter(value => order.slice(0, count).includes(value))
  const rows = first(table.downstreamC, table.rowOrder, given.M_aval), columns = first(table.upstreamC, table.columnOrder, given.M_amont)
  const cells = (name, turn) => rows.map(row => columns.map(column =>
    turn(given[`${name}_${table.upstreamC.indexOf(column) + 1}`][given.theta_aval.indexOf(String(row))])))
  return { kind: 'MEASURED', waterTemperaturesC: rows, sourceTemperaturesC: columns, cop: cells('Performance', value => value),
    absorbedPowerW: cells('Pabs', value => value * 1000), performanceStatus: cells('COR', value => value.toUpperCase()) }
}

describe('the tables of a ground-source heat pump', () => {
  const calculated = known.filter(item => item.expect !== 'refused' && !item.readings)
  it('has cases for each of the four tables', () => {
    for (const name of Object.keys(TABLES)) expect(calculated.filter(({ given }) => given.Sys_Thermo === name).length, name).toBeGreaterThan(10)
  })
  it.each(calculated)('$id', ({ given, expect: wanted }) => {
    const table = TABLES[given.Sys_Thermo], { usefulCop, absorbedPowerW } = prepareGroundTables(table, performanceOf(given))
    given.theta_aval.forEach((t, row) => {
      const i = table.downstreamC.indexOf(Number(t))
      table.upstreamC.forEach((_, j) => {
        for (const [name, got] of [['COP_util', usefulCop[i][j]], ['Pabs_util', absorbedPowerW[i][j] / 1000]]) {
          const value = wanted[`${name}_${j + 1}`][row]
          expect(Math.abs(got - value), `${name} ${t} ${j}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(value)))
        }
      })
    })
  })

  it('names the temperatures that the method asks for first', () => {
    const measured = { kind: 'MEASURED', waterTemperaturesC: [32.5], sourceTemperaturesC: [3.5], cop: [[4]], absorbedPowerW: [[1500]], performanceStatus: [['CERTIFIED']] }
    expect(() => prepareGroundTables(water.heating, measured)).toThrow(/sourceTemperaturesC: with 1 of them the method asks for -1.5/)
    expect(() => prepareGroundTables(water.heating, { ...measured, sourceTemperaturesC: [-1.5], performanceStatus: [['DECLARED']] })).toThrow(/performanceStatus\[0\]\[0\]/)
  })
})
