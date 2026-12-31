// The figures of the house that the page opens with, by the rules closest to official results, which the page shows first,
// and as published. The weather is the open year that the page carries.
// A change here is allowed. It is a change in calculated results that every visitor sees, so the changelog has to tell it.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { closestToOfficialResults, loadClimate, simulate, siteOf } from '../dist/index.js'
import { prepare } from '../examples/studio/compile.ts'
import { example } from '../examples/studio/example-house.ts'
import { figuresOf } from '../examples/studio/figures.ts'
import { declare, siteOfDeclaration } from '../examples/studio/model.ts'
import { openYears } from '../examples/studio/weather.ts'
import { packYears } from '../examples/weather/pack.js'

let study
beforeAll(async () => {
  const house = declare(example),
    { climateZone, zone } = siteOfDeclaration(house),
    place = climateZone ?? zone,
    packed = JSON.stringify({ [`${place}.${example.future}`]: packYears(place) })
  vi.stubGlobal('document', { getElementById: id => (id === 'weather-H2b-now' ? { textContent: packed } : null) })
  study = prepare(house, await loadClimate({ location: siteOf(house), ...(await openYears(place, example.future, 'text')) }))
})

describe('the house that the page opens with', () => {
  it.each([
    ['closest to official results', closestToOfficialResults, { bbio: 46.7, dh: 218.2, cep: 37.9, cepNr: 37.9 }],
    ['as published', model => model, { bbio: 47.6, dh: 246.9, cep: 37.4, cepNr: 37.4 }]
  ])('keeps its Bbio, DH and Cep %s', async (_, rules, figures) => {
    const { bbio, dh, cep, cepNr } = figuresOf(await simulate(rules(study))).values
    const rounded = Object.entries({ bbio, dh, cep, cepNr }).map(([name, value]) => [name, Math.round(value * 10) / 10])
    expect(Object.fromEntries(rounded)).toEqual(figures)
  })
})
