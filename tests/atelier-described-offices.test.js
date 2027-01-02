// Offices described on the page: every choice gives figures, the words hold for each, and they are saved and reopened.
import { readFileSync } from 'node:fs'
import { beforeAll, expect, it, vi } from 'vitest'
import { declare, defaults, firstOffices } from '../examples/studio/model.ts'
import { choices, settingsOf } from '../examples/studio/options.ts'
import { adopt, removeHouse, show } from '../examples/studio/house-list.ts'
import { nameOf } from '../examples/studio/houses.ts'
import { begin } from '../examples/studio/history.ts'
import { attempt, firstHouse, state } from '../examples/studio/store.ts'
import { listen } from '../examples/studio/worker.ts'
import { causeOf } from '../examples/studio/causes.ts'
import { fileText, linkOf, readLink, readStudy } from '../examples/studio/studies.ts'
import { openYears } from '../examples/studio/weather.ts'
import { packYears } from '../examples/weather/pack.js'

const said = [],
  figs = ['bbio', 'dh', 'cep']
let weather
beforeAll(async () => {
  vi.stubGlobal('self', { postMessage: message => said.push(message) })
  await import('../examples/studio-worker.ts')
  vi.stubGlobal('document', { getElementById: () => ({ textContent: JSON.stringify({ 'H2b.now': packYears('H2b') }) }) })
  weather = await openYears('H2b', 'now', 'closest')
  vi.stubGlobal('document', undefined)
})
const ask = async order => {
  said.length = 0
  await globalThis.self.onmessage({ data: { run: 1, ...order } })
  return said.at(-1)
}
const yearOf = async inputs => {
  const house = declare(inputs)
  return { inputs, house, ...(await ask({ type: 'run', house, rules: 'closest', ...weather })) }
}

it('gives every choice its three figures, and the usual offices what the library calculates', async () => {
  const offered = settingsOf(firstOffices)
      .filter(key => !['zone', 'future'].includes(key))
      .flatMap(key => choices(key, firstOffices).map(({ patch }) => ({ ...firstOffices, ...patch }))),
    { found } = await ask({
      ...{ type: 'quick', engine: readFileSync('fast/thbce.wasm') },
      list: offered.map(inputs => ({ house: declare(inputs), rules: 'closest', ...weather }))
    })
  expect(offered.length).toBeGreaterThan(25)
  for (const [i, quick] of found.entries())
    for (const fig of figs) expect(quick[fig]?.values[fig], JSON.stringify(offered[i]) + fig).toBeGreaterThan(0)
  const { figures } = await ask({ type: 'probe', house: declare(firstOffices), rules: 'closest', ...weather }),
    usual = found[offered.findIndex(inputs => JSON.stringify(inputs) === JSON.stringify(firstOffices))]
  for (const fig of figs) expect(usual[fig].values[fig]).toBeCloseTo(figures.values[fig], 0)
  // With the choices that the page opens with, small offices keep their ceilings.
  expect(Object.values(figures.over)).not.toContain(true)
}, 60000)

it('says what an automatic blind and a night without air do, in the words of a building', async () => {
  const before = await yearOf(firstOffices)
  for (const [key, patch] of [
    ['blinds', { blinds: 'auto' }],
    ['air', { air: 'always' }]
  ]) {
    const after = await yearOf({ ...firstOffices, ...patch })
    for (const fig of figs) expect(JSON.stringify(causeOf(key, before, after, fig))).not.toMatch(/maison|undefined|NaN/)
  }
}, 60000)

it('keeps the offices and their variants beside the house, in a file and in a link', () => {
  listen({ progress() {}, failed() {}, missing() {}, day() {}, ready() {} })
  Object.assign(state, { houses: [firstHouse()], house: 0, inputs: { ...defaults }, files: {}, run: undefined })
  begin()
  adopt({ origin: 'offices', name: '', content: '', inputs: firstOffices, files: {} })
  const offices = state.house
  attempt('blinds', { blinds: 'auto' })
  for (const study of [readStudy(JSON.parse(fileText()), false), readLink(linkOf())]) {
    expect(study.reference).toEqual(firstOffices)
    expect(study.current).toEqual({ ...firstOffices, blinds: 'auto' })
    expect(study.variants).toEqual([{ set: { blinds: 'auto' } }])
  }
  show(0)
  expect(state.inputs).toEqual(defaults)
  // Of a house nothing is written that only offices have, so that an older page opens it.
  expect(JSON.parse(fileText()).current).not.toHaveProperty('blinds')
  show(offices)
  expect(state.inputs.blinds).toBe('auto')
  // A link brings them under a name of their own, and without it the page goes back to what was on screen before.
  adopt({ origin: 'link', name: 'Les bureaux du lien', content: 'link', inputs: firstOffices, files: {} })
  expect(nameOf(state.houses.find(({ id }) => id === state.house))).toBe('Les bureaux du lien')
  removeHouse(state.house)
  expect(state.house).toBe(offices)
  const file = JSON.parse(fileText())
  expect(() => readStudy({ ...file, current: { ...file.current, blinds: 'curtain' } }, false)).toThrow(/Stores/)
})
