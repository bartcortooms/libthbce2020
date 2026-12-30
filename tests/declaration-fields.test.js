import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as library from 'libthbce2020'
import { declarationFields } from '../tools/declaration-fields.js'

const { compile, exampleHouse, siteOf, teachingClimate, tryCompile } = library
const climateOf = house => teachingClimate(siteOf(house))

/** Every example that `compile` takes, by its name. */
const examples = Object.fromEntries([
  ...['electric', 'air-air', 'air-water', 'gas', 'pellet', 'double-flow'].map(system => [system, () => exampleHouse(system)]),
  ...['exampleAttic', 'exampleCombi', 'exampleDrawing', 'exampleFloorCet', 'exampleExtractWater', 'exampleExtractHeatPump', 'exampleFloorCooling', 'exampleFloorPv', 'exampleGasWater', 'exampleGroundSource', 'exampleGroundCooling',
    'exampleLogs', 'exampleAirUnit', 'examplePitched', 'exampleShading', 'exampleSolarWater', 'exampleVariableFlow'].map(name => [name, library[name]])
])

/** The path of every object, except the catalogues, in which any name is a construction. */
function places (value, path = []) {
  if (value === null || typeof value !== 'object') return []
  const own = Array.isArray(value) || /^(windowTypes|\w+Constructions)$/.test(path.at(-1)) ? [] : [path]
  return [...own, ...Object.entries(value).flatMap(([key, item]) => places(item, [...path, key]))]
}
const written = path => path.reduce((text, key) => /^\d+$/.test(key) ? `${text}[${key}]` : text === '' ? key : `${text}.${key}`, '')

describe('the fields of a declaration', () => {
  it('are those of its type', () => {
    expect(readFileSync(new URL('../src/declaration-fields.ts', import.meta.url), 'utf8'), 'run npm run fields').toBe(declarationFields())
  }, 60000)

  it.each(Object.keys(examples))('are all known, and a misspelled one is named wherever it stands: %s', name => {
    const house = examples[name](), climate = climateOf(house)
    expect(tryCompile(house, climate).status).toBe('compiled')
    const found = places(house)
    expect(found.length).toBeGreaterThan(40)
    for (const path of found) {
      const changed = globalThis.structuredClone(house)
      path.reduce((item, key) => item[key], changed).misspelled = 1
      expect(tryCompile(changed, climate).issues).toEqual([
        { code: 'INVALID_DECLARATION', path: written([...path, 'misspelled']), message: 'Unknown field for this declaration.' }])
    }
  })

  it.each(['compile', 'compileShell'])('are those of a house without equipment too: %s', name => {
    const shell = library.exampleShell()
    shell.envelope.wall.misspelled = 1
    expect(() => library[name](shell, climateOf(shell))).toThrow('envelope.wall.misspelled · Unknown field for this declaration.')
  })

  it('leave out the equipment of another installation', () => {
    const house = exampleHouse('gas')
    house.installation.heatingBackup = { nominalPowerW: 3000 }
    expect(() => compile(house, climateOf(house))).toThrow('installation.heatingBackup · Unknown field for this declaration.')
  })
})
