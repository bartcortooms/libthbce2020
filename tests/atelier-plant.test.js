// The worker of the Atelier with a building of one zone whose plant also serves another building. The study is invented.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { compileDeclaration, importRseeBuildings, inspectRsee, simulateBuildings, teachingClimate, siteOf } from 'libthbce2020'
import { figuresOfRun } from '../examples/studio/figures.ts'
import { readHouse } from '../examples/studio/study-read.ts'
import { inTwoBuildings, onFirstPlant, sharedPump } from './rsee-homes.js'

describe('the worker of the page', () => {
  const said = [],
    page = { postMessage: message => said.push(message) },
    file = onFirstPlant(inTwoBuildings(sharedPump(2), sharedPump(3)))
  beforeAll(async () => {
    vi.stubGlobal('self', page)
    await import('../examples/studio-worker.ts')
  })
  afterAll(() => vi.unstubAllGlobals())

  it('gives Bbio and DH before the Cep of a building on a common plant', async () => {
    const house = JSON.parse(readHouse(file, inspectRsee(file).buildings, 1).json),
      climate = teachingClimate(siteOf(house))
    await page.onmessage({ data: { type: 'run', run: 1, house, rules: 'text' } })
    expect(said.filter(({ type }) => type === 'error')).toEqual([])
    const early = said.findLastIndex(({ type }) => type === 'early'),
      waiting = said.findIndex(({ type, mode }) => type === 'progress' && mode === 'thc' && early >= 0)
    expect(Object.keys(said[early].figures.values)).toEqual(['bbio', 'dh'])
    expect(early).toBeLessThan(waiting)
    const { report, curves, parts } = said.at(-1),
      { values } = figuresOfRun({ report, parts }),
      studies = importRseeBuildings(file, { building: 1 }).buildings.map(({ zones }) =>
        zones.map(({ declaration }) => compileDeclaration(declaration, climate))
      ),
      { buildings } = await simulateBuildings(studies, { indicators: ['cep', 'cepNr'] })
    expect(values.dh).toBe(said[early].figures.values.dh)
    expect(values.cep).toBeCloseTo(buildings[1].cep.value, 9)
    expect(values.cepNr).toBeCloseTo(buildings[1].cepNr.value, 9)
    // It has the pictures of the building itself, and none of a Cep that rests on more than this building.
    expect(curves).toHaveProperty('need')
    expect(curves).toHaveProperty('summer')
    expect(curves.energy).toBeUndefined()

    // Another setting asks for the figures alone.
    await page.onmessage({ data: { type: 'probe', house, rules: 'text', fig: 'cep' } })
    expect(said.at(-1).figures.values.cep).toBeCloseTo(buildings[1].cep.value, 9)
  }, 120000)
})
