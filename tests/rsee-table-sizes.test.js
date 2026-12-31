// The rows and columns of a table of performance in a study file. The files are invented.
import { describe, expect, it } from 'vitest'
import { importRseeEnergy } from 'libthbce2020'
import { heatedFloors } from './rsee-heated-floors.js'
import { syntheticRsee } from './rsee-fixture.js'
import { codes, cooled, onExtract } from './rsee-homes.js'

const house = syntheticRsee({ buildings: [{ exact: true, energy: true }] })
/** Every row of these tables with one value more in front, or the table with one row more in front. */
const changed = (xml, names, change) => names.reduce((text, name) => {
  const next = text.replace(new RegExp(`(<${name}>)([^<]*)`, 'g'), (_, tag, table) => tag + change(table.split(';').filter(row => row.trim())).join(' ;'))
  expect(next, name).not.toBe(text)
  return next
}, xml)
const column = rows => rows.map(row => '0 ' + row.trim()), row = rows => [rows[0].trim().split(/\s+/).map(() => 0).join(' '), ...rows]

describe('a table of performance of another size than the text prints', () => {
  // The rows and columns are those of figures 117 (p. 762), 118 (p. 766), 126 (p. 782) and 133 (p. 796), and of tableaux 364 (p. 1458) and 372 (p. 1464).
  // Tableaux 363 and 371 have a column more in front, for a mixture with outdoor air: the fourth column is 15 °C there, and 20 °C in the tables for extracted air.
  it.each([
    ['heating with outdoor air and water', house, ['Performance_Ch', 'Pabs_Ch', 'COR_Ch']],
    ['hot water with outdoor air', house, ['Performance_Ecs', 'Pabs_Ecs', 'COR_Ecs']],
    ['heating with extracted air', onExtract(house), ['Performance_Ch', 'Pabs_Ch', 'COR_Ch']],
    ['hot water with extracted air', onExtract(house), ['Performance_Ecs', 'Pabs_Ecs', 'COR_Ecs']],
    ['heated floors', heatedFloors(4), ['COP', 'Pabs_Ch', 'COR_Ch']],
    ['heating with air', cooled(), ['COP', 'Pabs_Ch', 'COR_Ch']],
    ['cooling with air', cooled(), ['EER', 'Pabs_Fr', 'COR_Fr']]
  ])('is refused: %s', (_, xml, names) => {
    const blockers = text => codes(importRseeEnergy(text).blockers)
    expect(blockers(xml)).toEqual([])
    for (const change of [column, row]) expect(blockers(changed(xml, names, change))).toEqual(['HEAT_PUMP_VALUES'])
    expect(blockers(changed(xml, names.slice(1, 2), column))).toEqual(['HEAT_PUMP_VALUES'])
  })
})
