// The worker of the Atelier with a building of one zone whose plant also serves another building. The study is invented.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { compileDeclaration, importRseeBuildings, inspectRsee, simulateBuildings, teachingClimate, siteOf } from 'libthbce2020'
import { machinesIn } from '../examples/studio/building-energy.ts'
import { annual, maker } from '../examples/studio/energy.ts'
import { sizeOf } from '../examples/studio/energy-flow.ts'
import { available, figuresOfRun } from '../examples/studio/figures.ts'
import { wholeOf, shownIn } from '../examples/studio/home-words.ts'
import { readHouse } from '../examples/studio/study-read.ts'
import { besidesOf } from '../examples/studio/plant-year.ts'
import { partsOf } from '../examples/studio/sum.ts'
import { heatedByGas, inTwoBuildings, onFirstPlant, onNetwork, sharedGas, sharedPump, withPanels } from './rsee-homes.js'
import { cepOfPicture } from './atelier-energy.js'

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
    const told = said.filter(({ type }) => type === 'early').map(({ figures }) => figures.values),
      two = told.findIndex(values => 'bbio' in values && 'dh' in values),
      waiting = said.findIndex(({ type, mode }) => type === 'progress' && mode === 'thc')
    expect(Object.keys(told[two])).toEqual(['bbio', 'dh'])
    expect(said.findIndex(({ figures }) => figures?.values === told[two])).toBeLessThan(waiting)
    // Its Cep does not wait for the hours of the picture either.
    expect(Object.keys(told.at(-1))).toEqual(expect.arrayContaining(['bbio', 'dh', 'cep', 'cepNr']))
    const { report, curves, parts } = said.at(-1),
      { values } = figuresOfRun({ report, parts }),
      studies = importRseeBuildings(file, { building: 1 }).buildings.map(({ zones }) =>
        zones.map(({ declaration }) => compileDeclaration(declaration, climate))
      ),
      { buildings } = await simulateBuildings(studies, { indicators: ['cep', 'cepNr'] })
    expect(values).toMatchObject(told.at(-1))
    expect(values.dh).toBe(told[two].dh)
    expect(values.cep).toBeCloseTo(buildings[1].cep.value, 9)
    expect(values.cepNr).toBeCloseTo(buildings[1].cepNr.value, 9)
    expect(curves).toHaveProperty('need')
    expect(curves).toHaveProperty('summer')
    // Its picture is that of three flats, with what the pump does for the two others beside it.
    const run = { inputs: {}, files: {}, house, shell: false, report, curves, parts }
    expect(available(run, 'cep')).toBe(true)
    expect(cepOfPicture(run)).toEqual({ cep: expect.closeTo(values.cep, 3), cepNr: expect.closeTo(values.cepNr, 3) })
    const flows = annual(run)
    expect(flows.air).toBeGreaterThan(0)
    expect(flows.others.air).toBeGreaterThan(0)
    expect(flows.others.used.light + flows.others.used.fans).toBe(0)
    expect(besidesOf(house)).toEqual({ count: 1, homes: 2 })
    expect(shownIn(house, 'cep')).toEqual(wholeOf(house))
    expect(partsOf({ report, curves, house }, 'cep').reduce((sum, [points]) => sum + points, 0)).toBeCloseTo(values.cep, 1)

    // Another setting asks for the figures alone.
    await page.onmessage({ data: { type: 'probe', house, rules: 'text', fig: 'cep' } })
    expect(said.at(-1).figures.values.cep).toBeCloseTo(buildings[1].cep.value, 9)
  }, 120000)
  it.each([
    ['gas', () => onFirstPlant(inTwoBuildings(sharedGas(2), sharedGas(3))), 'Chaudière commune'],
    [
      'network',
      () => onFirstPlant(inTwoBuildings(withPanels(onNetwork(2, { inside: false })), withPanels(onNetwork(3, { inside: false })))),
      'Échangeur commun'
    ]
  ])('takes no heat from the air for a plant on %s', async (carrier, write, name) => {
    const xml = write(),
      house = JSON.parse(readHouse(xml, inspectRsee(xml).buildings, 0).json)
    said.length = 0
    await page.onmessage({ data: { type: 'run', run: 2, house, rules: 'text' } })
    expect(said.filter(({ type }) => type === 'error')).toEqual([])
    const { report, curves, parts } = said.at(-1),
      run = { inputs: {}, files: {}, house, shell: false, report, curves, parts },
      flows = annual(run),
      { others } = flows
    expect(cepOfPicture(run)).toEqual({
      cep: expect.closeTo(report.cep.value, 3),
      cepNr: expect.closeTo(report.cepNr.value, 3)
    })
    expect([flows.air, flows.ground, others.air, others.ground]).toEqual([0, 0, 0, 0])
    expect(flows.sources[carrier]).toBeGreaterThan(0)
    expect(others.sources[carrier]).toBeGreaterThan(0)
    // The other building has three flats and this one two: together they take what enters the picture.
    expect(sizeOf(flows)).toBeCloseTo(sizeOf({ ...flows, others: undefined }) + sizeOf(others), 3)
    expect(machinesIn(run).common).toBe(true)
    expect(maker(run)).toBe(name)
    if (carrier === 'network') expect(flows.pv.produced).toBeGreaterThan(0)
  }, 120000)
  // The method counts gas without the heat of its vapour (Eq. 1098), so a condensing boiler gives up to 1.11 kWh for each kWh.
  it.each([
    ['a boiler that uses the vapour', () => heatedByGas(2, { usage: 2, boiler: { Valeur_Certifiee_Defaut_R_Pint: 3, R_Pint: 109 } }), [false, true, false]],
    ['a boiler that loses more', () => heatedByGas(2, { usage: 2 }), [false, false, false]],
    ['a boiler behind heat pumps', () => sharedPump(3, { backup: 'boiler' }), [true, false, true]]
  ])('says where the heat of %s comes from', async (_, write, [air, fumes, together]) => {
    const xml = write(),
      house = JSON.parse(readHouse(xml, inspectRsee(xml).buildings, 0).json)
    said.length = 0
    await page.onmessage({ data: { type: 'run', run: 3, house, rules: 'text' } })
    expect(said.filter(({ type }) => type === 'error')).toEqual([])
    const { report, curves, parts } = said.at(-1),
      flows = annual({ inputs: {}, files: {}, house, shell: false, report, curves, parts })
    expect([flows.air > 0, flows.fumes > 0, flows.airAndFumes]).toEqual([air, fumes, together])
    expect(flows.fumes).toBeLessThanOrEqual(0.11 * flows.sources.gas)
    expect(flows.air + flows.fumes + flows.used.heating + flows.used.water).toBeCloseTo(flows.given + flows.water + flows.spent, 3)
  }, 120000)
})
