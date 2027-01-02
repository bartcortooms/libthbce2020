// The year of offices in the Atelier: what its worker gives the pictures and the accounts of their Cep.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  closestToOfficialResults,
  compileBioclimatic,
  importRseeOffice,
  simulate,
  siteOf,
  teachingClimate
} from '../dist/index.js'
import { cepAccount } from '../examples/studio/accounts.ts'
import { caveats } from '../examples/studio/changes.ts'
import { annual, maker } from '../examples/studio/energy.ts'
import { available } from '../examples/studio/figures.ts'
import { partsOf } from '../examples/studio/sum.ts'
import { openYears } from '../examples/studio/weather.ts'
import { packYears } from '../examples/weather/pack.js'
import { backedOffice, change, electricOffice, floorOffice, machineOffice, networkOffice, officeFile } from './rsee-office-file.js'

const said = []
beforeAll(async () => {
  // As a browser does it: the curves are handed over, and none of them twice.
  vi.stubGlobal('self', {
    postMessage: (message, transfer) => said.push(globalThis.structuredClone(message, transfer && { transfer }))
  })
  await import('../examples/studio-worker.ts')
})
const ask = async order => {
  said.length = 0
  await globalThis.self.onmessage({ data: { run: 1, ...order } })
  return said.at(-1)
}
const declared = file => importRseeOffice(file).declaration
/** What the library gives, by the text. */
const byText = async house =>
  (
    await simulate(compileBioclimatic(house, teachingClimate(siteOf(house))), {
      indicators: ['dh', 'finalEnergy', 'cep', 'cepNr']
    })
  ).office
/** With the rules closest to official results, as the page calculates it. */
const closest = async house =>
  (
    await simulate(closestToOfficialResults(compileBioclimatic(house, teachingClimate(siteOf(house)))), {
      indicators: ['dh', 'finalEnergy', 'cep', 'cepNr']
    })
  ).office

// Without hot water in the project the text assumes a tank, and the rules close to official none.
// Both sets of rules for the two that differ most: heaters of their own, and one machine for heat, cold and water.
const either = ['closest', 'text'],
  one = ['closest']
describe.each([
  ['electric heaters', electricOffice, ['Radiateurs', 'Radiateurs et ballon'], either],
  ['air-to-air machines', machineOffice(), ['Pompes à chaleur'], one],
  ['a heat network and panels', networkOffice(), ['Échangeur'], one],
  ['electric heaters behind a heat pump, and others for the taps', backedOffice(), ['Pompe, appoint et chauffe-eau'], one],
  ['one machine that also cools', floorOffice(), ['Pompe à chaleur et ballon', 'Pompe à chaleur et ballon'], either]
])('Offices with %s', (_, file, called, sets) => {
  let known
  const byClosest = () => (known ??= closest(declared(file)))
  it(
    'have the Cep of the library with each set of rules, and pictures that add up to it',
    { timeout: 120000 },
    async () => {
      const house = declared(file),
        wanted = [await byClosest(), sets === either && (await byText(house))],
        runs = []
      for (const rules of sets) {
        const answer = await ask({ type: 'run', house, rules })
        expect(answer.type).toBe('result')
        runs.push({ inputs: {}, house, ...answer })
      }
      if (runs[1])
        for (const figure of ['dh', 'cep']) expect(runs[0].report[figure].value).not.toBe(runs[1].report[figure].value)
      for (const [at, run] of runs.entries()) {
        const { cep, cepNr, finalEnergy } = wanted[at]
        expect(available(run, 'cep')).toBe(true)
        expect([run.report.cep.value, run.report.cepNr.value]).toEqual([cep.value, cepNr.value])
        const account = cepAccount(run),
          sum = partsOf(run, 'cep').reduce((total, [size]) => total + size, 0)
        expect(account.total).toBeCloseTo(cep.value, 6)
        expect(account.nr).toBeCloseTo(cepNr.value, 6)
        expect(Math.abs(sum - cep.value)).toBeLessThan(0.2)
        expect(maker(run)).toBe(called[at])
        // All hours together buy what the year does. The summer allowance is no purchase.
        const hours = cepAccount(run, { from: 0, to: 8760 }),
          allowance = account.rows.find(({ use }) => use === 'allowance')?.points ?? 0
        expect(hours.total).toBeCloseTo(cep.value - allowance, 3)
        expect(hours.kwh).toBeCloseTo(finalEnergy.value + (finalEnergy.detail.networkHeatKWh ?? 0), 2)
        const flows = annual(run)
        expect(flows.given / 1000).toBeCloseTo(finalEnergy.detail.heatingKWh, 2)
        expect(flows.pv?.counted / 1000 || 0).toBeCloseTo(
          Object.values(finalEnergy.detail.photovoltaic?.covered ?? {}).reduce((total, kWh) => total + kWh, 0),
          2
        )
      }
    }
  )
  it('have the same figures in a probe, whole or of Cep alone', { timeout: 120000 }, async () => {
    const house = declared(file),
      { cep, cepNr } = await byClosest()
    for (const fig of [undefined, 'cep']) {
      const { figures } = await ask({ type: 'probe', house, fig, rules: 'closest' })
      expect([figures.values.cep, figures.values.cepNr]).toEqual([cep.value, cepNr.value])
      expect(figures.values.bbio === undefined).toBe(fig === 'cep')
    }
  })
})
it('gives the first two figures before the energy, and one progress that never goes back', async () => {
  await ask({ type: 'run', house: declared(electricOffice), rules: 'closest' })
  const kinds = said.map(({ type }) => type),
    early = said.find(({ type }) => type === 'early')
  expect(Object.keys(early.figures.values)).toEqual(['bbio', 'dh'])
  const steps = said.filter(({ type }) => type === 'progress'),
    order = ['bbio', 'dh', 'thc'],
    at = steps.map(({ mode, completed }) => order.indexOf(mode) + completed / 8760)
  expect(at).toEqual(at.toSorted((a, b) => a - b))
  expect(at.at(-1)).toBe(3)
  expect(kinds.lastIndexOf('early')).toBeLessThan(kinds.lastIndexOf('progress'))
}, 60000)
it('stands beside its year in another climate, though the Cep of offices has no edition', async () => {
  const house = declared(electricOffice),
    { zone } = siteOf(house),
    runs = []
  for (const future of ['now', '2c']) {
    const key = zone + '.' + future
    vi.stubGlobal('document', {
      getElementById: () => ({ textContent: JSON.stringify({ [key]: packYears(future === 'now' ? zone : key) }) })
    })
    const weather = await openYears(zone, future, 'closest')
    runs.push({
      inputs: { climate: 'open', future },
      house,
      ...(await ask({ type: 'run', house, rules: 'closest', ...weather }))
    })
  }
  vi.stubGlobal('document', undefined)
  const [now, warmer] = runs
  expect(warmer.report.cep.value).not.toBe(now.report.cep.value)
  // The picture says nothing more: the climate is the change itself.
  expect(caveats(now, warmer)).toEqual([])
}, 60000)
it('gives offices whose heating is not calculated a Bbio and a DH', async () => {
  const house = declared(change(officeFile, ['<Is_Climatise>0<', '<Is_Climatise>1<'])),
    run = { house, ...(await ask({ type: 'run', house, rules: 'closest' })) }
  expect([available(run, 'dh'), available(run, 'cep')]).toEqual([true, false])
}, 60000)
it('shows the machine that also cools with the heat it takes from the air, its cooling and no summer allowance', async () => {
  const house = declared(floorOffice()),
    run = { inputs: {}, house, ...(await ask({ type: 'run', house, rules: 'closest' })) },
    { finalEnergy } = await closest(house),
    flows = annual(run),
    { rows } = cepAccount(run)
  expect(rows.some(({ use }) => use === 'allowance')).toBe(false)
  expect(flows.used.cooling / 1000).toBeCloseTo(finalEnergy.detail.uses.cooling, 2)
  // More heat than electricity, for the rooms and for the tank: the rest comes from outdoors.
  expect(flows.given).toBeGreaterThan(flows.used.heating)
  expect(flows.water).toBeGreaterThan(flows.used.water)
  expect(flows.air).toBeGreaterThan(0)
}, 60000)
