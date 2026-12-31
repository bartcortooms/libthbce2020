// The pictures of the Atelier and the accounts under them, beside the figures that they explain.
import { describe, expect, it } from 'vitest'
import { packages } from '../examples/studio/packages.ts'
import { daysIn, legal, rowsIn } from '../examples/studio/tools.ts'
import { figuresOf } from '../examples/studio/figures.ts'
import { annual, flowsOf } from '../examples/studio/energy.ts'
import { balance } from '../examples/studio/losses.ts'
import { bbioAccount, ceilingOf, cepAccount, dhAccount, nodeAccount } from '../examples/studio/accounts.ts'
import { lineName, pathNames, tally } from '../examples/studio/budget.ts'
import { partsOf } from '../examples/studio/sum.ts'
import { byMonth, reading } from '../examples/studio/band.ts'
import { leanYear, total, everyMonth } from './atelier-year.js'

describe('Atelier pictures add up to the figure beside them', () => {
  for (const [name, patch] of Object.entries({
    'the example house': {},
    'gas heating and hot water': { ...packages['gas-water'] },
    'solar panels': { ...packages['floor-pv'] },
    pellets: { ...packages.pellet },
    'pellets on two floors': { example: 'attic', ...packages.pellet },
    'logs on two floors, without shutters': { example: 'pitched', ...packages.logs, shutters: false },
    'active cooling at Marseille, +4 °C': { ...packages['floor-cooling'], zone: 'H3', future: '4c' },
    'a gable with a split on each floor': { example: 'pitched', ...packages['air-air'], shutters: false },
    'one unit in the living room and electric heaters': { heat: 'air-living', water: 'tank' },
    'the same on two floors at Trappes': { example: 'pitched', zone: 'H1a', heat: 'air-living', water: 'heat-pump' },
    'a solar water heater and solar panels at Marseille': { zone: 'H3', heat: 'panels', water: 'solar', solar: true },
    'a water heater on extracted air beside a heat pump': { heat: 'pump', water: 'heat-pump-extract' },
    'a heat pump on the ground': { heat: 'ground' },
    'a floor cooled by the ground, on two floors': { example: 'pitched', heat: 'ground-cooled', vent: 'fixed' },
    'an L-shaped house with a combi boiler': { example: 'drawing', ...packages.combi },
    'a gable on a heating slab': { example: 'pitched', ...packages['floor-pv'] },
    'a shell with a filing': { example: 'shell', filing: '2026-07-01' }
  })) {
    it(name, { timeout: 60000 }, async () => {
      const run = await leanYear(patch),
        { values } = figuresOf(run.report)
      const flows = Object.values(balance(run, everyMonth))
      expect(Math.abs(total(flows))).toBeLessThan(1e-3 * total(flows.map(Math.abs)))
      expect(total(partsOf(run, 'bbio').map(([size]) => size))).toBeCloseTo(values.bbio, 6)
      expect(total(byMonth(reading('bbio', '', run)))).toBeCloseTo(
        balance(run, everyMonth).heating - balance(run, everyMonth).cooling,
        0
      )
      if (run.shell) return expect([values.dh, values.cep]).toEqual([undefined, undefined])
      expect(total(byMonth(reading('dh', '', run)))).toBeCloseTo(values.dh, 1)
      expect(total(partsOf(run, 'dh').map(([size]) => size))).toBeCloseTo(values.dh, 6)
      expect(total(partsOf(run, 'cep').map(([size]) => size))).toBeCloseTo(values.cep, 1)
      const f = annual(run)
      // The months of Cep are the year: what is bought, given to the rooms and made by the panels. What the air gives is a
      // difference: with a pump that loses in one month and gains in another, only the balance of the two adds up.
      const parts = everyMonth.map(month => flowsOf(run, [month])),
        near = value => expect.closeTo(value / 1000, 0)
      for (const read of [
        flows => flows.bought,
        flows => flows.air + flows.ground - flows.spent,
        flows => flows.given,
        flows => flows.used.water,
        flows => flows.pv?.produced ?? 0
      ])
        expect(total(parts.map(read)) / 1000).toEqual(near(read(f)))
      expect(flowsOf(run, everyMonth).bought / 1000).toEqual(near(f.bought))
      expect(total(byMonth(reading('cep', '', run)))).toBeCloseTo(f.bought / 1000, 3)
      expect(f.bought / 1000).toBeCloseTo(run.report.finalEnergy.value, 3)
      // What comes in is what is used, made or lost: energy bought and produced, plus heat taken from the air or the ground.
      expect(f.sources.grid + f.sources.sun + f.sources.gas + f.sources.wood).toBeCloseTo(
        total(Object.values(f.used)),
        3
      )
      expect(f.air + f.ground + f.fumes + f.sunHeat + f.used.heating + f.used.water).toBeCloseTo(
        f.given + f.water + f.spent,
        3
      )
      expect(f.given + f.water - f.pipes - f.tank).toBeLessThanOrEqual(f.useful + f.drawn + 1)
    })

    it('the accounts under it add up too: ' + name, { timeout: 60000 }, async () => {
      const run = await leanYear(patch),
        { report } = run,
        { values, limits } = figuresOf(report),
        { need } = run.curves
      const points = bbioAccount(run)
      expect(points.total).toBeCloseTo(values.bbio, 9)
      expect(bbioAccount(run, { months: everyMonth }).total).toBeCloseTo(values.bbio, 6)
      expect(bbioAccount(run, { from: 0, to: 8760 }).total).toBeCloseTo(values.bbio, 2)
      // Every month of the heat balance comes to zero, under the names of the picture.
      for (const month of everyMonth)
        expect(Math.abs(total(tally(report.heatBudget, [month]).map(path => path.value)))).toBeLessThan(0.01)
      expect(tally(report.heatBudget, everyMonth).every(path => pathNames(false)[path.id])).toBe(true)
      expect(
        report.heatBudget.lines.map(line => lineName(line) ?? '').filter(text => /undefined|bay-loss|gain-/.test(text))
      ).toEqual([])
      // Two lines are no path of heat: the residual, and the electricity of the lighting, whose heat is in the internal gains.
      const followed = new Set(tally(report.heatBudget, everyMonth).flatMap(path => path.lines))
      expect(new Set(report.heatBudget.lines.filter(line => !followed.has(line)).map(line => line.component))).toEqual(
        new Set(['balance-residual', 'lighting'])
      )
      // Each of the three temperatures closes its own balance, at every kind of hour.
      for (let hour = 7; hour < 8760; hour += 97) {
        const { rows: flows, sums } = nodeAccount(run, hour),
          size = Math.max(...Object.values(flows).flat().map(Math.abs))
        for (const sum of sums) expect(Math.abs(sum)).toBeLessThan(Math.max(0.5, 1e-3 * size))
      }
      // The need of an hour is the gap of temperature it is written from.
      for (let hour = 0; hour < 8760; hour++) {
        if (need.heating[hour] > 0) expect(need.alone[hour]).toBeLessThan(need.heatTo[hour])
        if (need.cooling[hour] > 0) expect(need.alone[hour]).toBeGreaterThan(need.coolTo[hour])
      }
      // Any days: what is drawn, what is accounted for and what the hours hold are one number, and the two parts of a year add up.
      const cut = [
          { first: 62, last: 299 },
          { first: 300, last: 61 }
        ],
        five = { first: 98, last: 102 }
      for (const days of [...cut, five]) {
        const flows = Object.fromEntries(tally(report.heatBudget, days).map(path => [path.id, path.value])),
          kwh = id => bbioAccount(run, rowsIn(days)).rows.find(row => row.id === id).kwh
        const inside = new Set(daysIn(days)),
          hourly = curve => total(Array.from(curve).filter((_, hour) => inside.has(legal(hour)[0]))) / 1000
        expect(flows.heating).toBeCloseTo(hourly(need.heating), 2)
        expect(-flows.cooling).toBeCloseTo(hourly(need.cooling), 2)
        expect([kwh('heating'), kwh('cooling')]).toEqual([
          expect.closeTo(flows.heating, 2),
          expect.closeTo(-flows.cooling, 2)
        ])
        expect(Math.abs(total(Object.values(flows)))).toBeLessThan(0.01)
        if (run.shell) continue
        const energy = flowsOf(run, days)
        expect(energy.bought / 1000).toBeCloseTo(cepAccount(run, rowsIn(days)).kwh, 3)
        expect(energy.bought / 1000).toBeCloseTo(hourly(run.curves.energy.bought), 1)
      }
      const whole = tally(report.heatBudget, everyMonth),
        [one, other] = cut.map(days => tally(report.heatBudget, days))
      whole.forEach(({ value }, i) => expect(one[i].value + other[i].value).toBeCloseTo(value, 6))
      expect(total(cut.map(days => bbioAccount(run, rowsIn(days)).total))).toBeCloseTo(values.bbio, 2)
      if (!run.shell) {
        expect(total(cut.map(days => dhAccount(run, daysIn(days)).total))).toBeCloseTo(values.dh, 1)
        expect(dhAccount(run, daysIn(cut[0]), true).total).toBeCloseTo(dhAccount(run, daysIn(cut[0])).total, 3)
      }
      const ceilings = run.shell ? ['bbio'] : ['bbio', 'cep', 'cepNr']
      for (const key of ceilings) {
        const { base, parts, value } = ceilingOf(report, key)
        expect(base * (1 + total(parts.map(part => part.share)))).toBeCloseTo(value, 9)
        expect(value).toBeCloseTo(limits[key], 6)
      }
      if (run.shell) return
      const bought = cepAccount(run),
        hourly = cepAccount(run, { from: 0, to: 8760 }),
        allowance = bought.rows.find(row => row.id === 'allowance')
      expect([bought.total, bought.nr]).toEqual([expect.closeTo(values.cep, 6), expect.closeTo(values.cepNr, 6)])
      // The kWh of the first column are bought, the allowance is not.
      expect(bought.kwh).toBeCloseTo(report.finalEnergy.value, 3)
      expect(hourly.kwh).toBeCloseTo(bought.kwh, 0)
      expect(total(everyMonth.map(month => cepAccount(run, { months: [month] }).total))).toBeCloseTo(hourly.total, 3)
      expect(hourly.total + (allowance?.points ?? 0)).toBeCloseTo(values.cep, 1)
      expect(bought.apart).toBe(['pellet', 'logs'].includes(patch.heat))
      // The shutters of the model on screen are as far down as those of the calculation.
      for (const { shut } of [run.curves.need, run.curves.summer]) {
        expect(shut.every(share => share >= 0 && share <= 1)).toBe(true)
        expect(shut.some(share => share > 0)).toBe(Boolean(run.inputs.shutters))
      }
      const hot = dhAccount(run)
      expect(total(hot.rows.map(row => row.degreeHours))).toBeCloseTo(values.dh, 1)
      expect(hot.hours).toBe(run.curves.summer.excess.filter(value => value > 0).length)
      expect(
        total(
          dhAccount(
            run,
            Array.from({ length: 365 }, (_, day) => day)
          ).rows.map(row => row.degreeHours)
        )
      ).toBeCloseTo(values.dh, 1)
    })
  }
})
