// The counts of the comparison stand once in the Atelier's code. Both editions of the document repeat them in their tables.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { asPublished, closest } from '../examples/studio/compared.ts'

const read = name => readFileSync(new URL('../docs/' + name, import.meta.url), 'utf8')
const cellsOf = line => line.split('|').slice(1, -1).map(cell => cell.trim())
const kinds = [asPublished, closest], names = { bbio: 'Bbio', dh: 'DH', cep: 'Cep' }
/** The counts of a row under a head that names 1, 2, 3 and 5 %. An empty cell is a count that is not given. */
const countsIn = (head, row) => Object.fromEntries(head.flatMap((cell, i) => {
  const percent = /(?:Within|À moins de) (\d) %/.exec(cell)?.[1]
  return percent && row[i] ? [['within' + percent, Number(row[i])]] : []
}))

describe('the counts of the comparison with real studies', () => {
  it.each(Object.keys(names))('are those of the English table of %s', key => {
    const section = read('official-results.md').split(`\n### ${names[key]}\n`)[1].split('\n### ')[0]
    const [head, , ...rows] = section.split('\n').filter(line => line.startsWith('|')).slice(0, 4).map(cellsOf)
    expect(head[0]).toMatch(new RegExp(`^${closest[key].of} `))
    expect(section).toMatch(new RegExp(`We compared ${closest[key].of} `))
    expect(rows.map(row => ({ of: closest[key].of, ...countsIn(head, row) }))).toEqual(kinds.map(kind => kind[key]))
  })

  it.each(Object.keys(names))('are those of the French table for %s', key => {
    const lines = read('official-results.fr.md').split('\n'), at = lines.findIndex(line => line.startsWith(`| **${names[key]}**, `))
    const head = cellsOf(lines.slice(0, at).findLast(line => line.startsWith('| | Calcul |')))
    expect(lines[at]).toContain(`**${names[key]}**, ${closest[key].of} `)
    expect([at, at + 1].map(i => ({ of: closest[key].of, ...countsIn(head, cellsOf(lines[i])) }))).toEqual(kinds.map(kind => kind[key]))
  })
})
