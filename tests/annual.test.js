import { describe, expect, it } from 'vitest'
import {
  compile, compileBioclimatic, bioclimaticDeclaration, compileDeclaration, declaration, simulate,
  exampleHouse, exampleDrawing, siteOf, teachingClimate, indicators, prepare, explain, explainBalance, explainComfort,
  compare, distancesToMaxima
} from 'libthbce2020'

const lessons = teachingClimate(siteOf(exampleHouse('electric')))
const house = system => compile(exampleHouse(system), lessons)
const sum = (rows, item) => rows.reduce((total, row) => total + item(row), 0)

// Assertions use scalar errors so a failed year never creates a full matrix diff.
function checkResults(report) {
  for (const indicator of indicators) {
    const result = report[indicator]
    if (result.status !== 'computed') throw new Error(indicator + ' · ' + JSON.stringify(result).slice(0, 500))
    expect(Number.isFinite(result.value)).toBe(true)
    const explanation = explain(report, indicator)
    expect(explanation.formula.length).toBeGreaterThan(10)
    expect(explanation.sources.length).toBeGreaterThan(0)
  }
  expect(report.assumptionWarnings.length).toBe(0)
  expect(report.limits.maxima.status).toBe('computed')
  expect(report.limits.dh.status).toBe('computed')
  expect(report.limits.dh.value.dhMaxRaw).toBe(1250)
  const distances = distancesToMaxima(report)
  // R172-4 III.I.1 and III.IV. H2b, 76 m², 2.5 m, no attic. Bbio = 63 + 49 − 0.49 × 76.
  // Reconcile numeric projections here. designs.test.js checks exact margins down to adjacent decimal readings.
  expect(distances.dh.maximum).toBe(1250)
  expect(distances.bbio.maximum).toBe(74.76)
  expect(distances.dh.headroom).toBeCloseTo(1250 - report.dh.value, 10)
  expect(distances.bbio.headroom).toBeCloseTo(74.76 - report.bbio.value, 10)
  expect(distances).not.toHaveProperty('finalEnergy')
  expect(report.months.length).toBe(12)
  const { heating, cooling, lighting } = report.bbio.detail.annualEnergy
  for (const [component, amount] of Object.entries({ heating, cooling, lighting })) {
    expect(sum(report.months, m => m.bbio[component + 'KWh'])).toBeCloseTo(amount / 1000, 7)
  }
  expect(report.bbio.value).toBeCloseTo((2 * (heating + cooling) + 5 * lighting) / (1000 * 76), 9)
  expect(sum(report.months, m => m.dh)).toBeCloseTo(report.dh.value, 8)
  for (const key of ['hoursAtOrAboveComfort', 'hoursAtOrAboveComfortPlusOneDegree', 'hoursAtOrAboveComfortPlusTwoDegrees']) {
    expect(sum(report.months, m => m.comfort[key])).toBe(report.dh.detail[key])
  }
  const imports = report.finalEnergy.value
  expect(sum(report.months, m => m.finalEnergy.importedKWh)).toBeCloseTo(imports, 7)
  const { electricityKWh, gasKWh, woodKWh } = report.finalEnergy.detail
  expect(imports).toBeCloseTo(electricityKWh + gasKWh + woodKWh, 8)
  // Annexe II §5.2.2, Table 11. The uncooled annual addition follows PV allocation.
  const addition = report.cep.detail.coolingForfait.finalKwhPerM2
  const nr = 2.3 * (electricityKWh / 76 + addition) + gasKWh / 76
  expect(report.cepNr.value).toBeCloseTo(nr, 8)
  expect(report.cep.value).toBeCloseTo(nr + woodKWh / 76, 8)
}

describe('one common house, three physical years', () => {
  it('gives Bbio, then DH, before the rest of the year, equal to those of the report', async () => {
    const seen = [], months = [], report = await simulate(house('electric'), {
      onProgress: ({ mode, completed }) => {
        if (mode === 'bbio') months.push(completed / 24)
        if (completed === 8760) seen.push(mode)
      },
      onIndicator: early => seen.push(early)
    })
    const { limits } = report, short = ({ status, value, unit }) => ({ status, value, unit })
    expect(seen).toEqual(['bbio', { bbio: short(report.bbio), limits }, 'dh', { dh: short(report.dh), limits }, 'thc'])
    expect(months).toEqual([31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365])
    // It can judge what it gives, and changing it does not reach the report.
    expect(distancesToMaxima(seen[1])).toEqual({ bbio: distancesToMaxima(report).bbio })
    seen[1].bbio.value = 0
    expect(report.bbio.value).toBeGreaterThan(0)
    await expect(simulate(house('electric'), { onIndicator: true })).rejects.toThrow('onIndicator')
  })
  it('replays each of 8,760 thermal balances and reconciles every comfort and energy hour', async () => {
    const progress = []
    const report = await simulate(house('electric'), { hours: 'all', progressEvery: 'day', onProgress: item => progress.push(item) })
    checkResults(report)
    const days = Array.from({ length: 365 }, (_, day) => 24 * (day + 1))
    expect(['bbio', 'dh', 'thc'].map(mode => progress.filter(item => item.mode === mode).map(item => item.completed))).toEqual([days, days, days])
    expect(report.climate.kind).toBe('synthetic')
    expect(report.hours.ledger.length).toBe(0)
    expect(progress.filter(p => p.completed === 8760).map(p => p.mode)).toEqual(['bbio', 'dh', 'thc'])
    const { bbio, comfort, energy } = report.hours
    let heat = 0, cold = 0, light = 0, dh = 0, purchased = 0, above = 0, maximumErrorK = 0, maximumErrorW = 0
    for (let h = 0; h < 8760; h++) {
      if (bbio[h]?.hour !== h || comfort[h]?.hour !== h || energy[h]?.hour !== h) throw new Error('Missing UTC hour ' + h)
      const g = bbio[h].groups[0]
      if (g.replay !== 'kernel') throw new Error('Unexpected non-replayable network at ' + h)
      const replay = prepare(g.model).step(g, g.inputs)
      for (const stage of ['mean', 'end']) {
        for (const t of ['airC', 'surfaceC', 'massC']) {
          maximumErrorK = Math.max(maximumErrorK, Math.abs(replay[stage][t] - g[stage][t]))
        }
      }
      const f = g.flows
      const imbalance = f.internalInjectedW + f.solarInjectedW + f.systemAirW + f.systemSurfaceW + f.systemMassW -
        f.transmissionLossW - f.ventilationLossW - f.storageW
      const heating = g.heatingAuthorized ? Math.max(0, (g.heatingSetpointC - g.freeSensedC) * g.demandSlopeWK) : 0
      const cooling = g.coolingAuthorized ? Math.max(0, (g.freeSensedC - g.coolingSetpointC) * g.demandSlopeWK) : 0
      maximumErrorW = Math.max(maximumErrorW, Math.abs(imbalance), Math.abs(f.residualW),
        Math.abs(g.heatingW - heating), Math.abs(g.coolingW - cooling))
      heat += g.heatingW
      cold += g.coolingW
      light += g.lightingW
      const c = comfort[h]
      if (c.occupied && c.adaptiveComfortPeriod) {
        dh += Math.max(0, c.end.correctedOperativeC - c.correctedComfortC)
        if (c.end.correctedOperativeC >= c.correctedComfortC) above++
      }
      purchased += sum(Object.values(energy[h].importedWh), value => value)
    }
    expect(maximumErrorK).toBeLessThan(1e-8)
    expect(maximumErrorW).toBeLessThan(1e-6)
    expect(heat).toBeCloseTo(report.bbio.detail.annualEnergy.heating, 5)
    expect(cold).toBeCloseTo(report.bbio.detail.annualEnergy.cooling, 5)
    expect(light).toBeCloseTo(report.bbio.detail.annualEnergy.lighting, 5)
    expect(dh).toBeCloseTo(report.dh.value, 7)
    expect(above).toBe(report.dh.detail.hoursAtOrAboveComfort)
    for (const month of report.months) {
      const rows = comfort.filter(h => h.month === month.month)
      const eligible = rows.filter(h => h.occupied && h.adaptiveComfortPeriod)
      expect(month.comfort.occupiedAdaptiveHours).toBe(eligible.length)
      expect(month.dh).toBeCloseTo(sum(eligible, h => Math.max(0, h.operativeC - h.correctedComfortC)), 7)
      const positive = eligible.filter(h => h.operativeC > h.correctedComfortC)
      if (!positive.length) {
        expect(month.comfort.peak).toBeNull()
        expect(month.comfort.longestEpisode).toBeNull()
        continue
      }
      const hottest = positive.reduce((peak, h) => h.degreeHours > peak.degreeHours ? h : peak)
      expect(month.comfort.peak.hour).toBe(hottest.hour)
      expect(month.comfort.peak.excessK).toBeCloseTo(hottest.operativeC - hottest.correctedComfortC, 10)
      const runs = []
      for (const h of positive) {
        if (runs.at(-1)?.at(-1)?.hour !== h.hour - 1) runs.push([])
        runs.at(-1).push(h)
      }
      const longest = runs.reduce((best, run) => run.length > best.length ? run : best)
      const episode = month.comfort.longestEpisode
      expect(episode.firstHour).toBe(longest[0].hour)
      expect(episode.lastHour).toBe(longest.at(-1).hour)
      expect(episode.degreeHours).toBeCloseTo(sum(longest, h => h.degreeHours), 9)
    }
    expect(purchased / 1000).toBeCloseTo(report.finalEnergy.value, 7)
    expect(explainBalance(bbio[0].groups[0]).substitution).toContain(' W')
    expect(explainComfort(comfort[0]).substitution).toContain('°C·h')
    expect(report.dh.detail.calculationBasis.kind).toBe('PUBLISHED_METHOD')
    expect(report.bbio.assumptionsUsed.some(a => a.inputPath === 'bbio.initialHumidity[0].humidity')).toBe(true)
    expect(report.dh.assumptionsUsed.some(a => a.inputPath.startsWith('bbio.'))).toBe(false)
    expect(report.bbio.detail.referenceSurface.value).toBe(76)
    // Stable, public teaching example. Its checks above are independent of this drift detector. Taken again for AMB-217, for the rounding of a full tank (AMB-062) and for the last day of the year (AMB-315).
    expect(report.bbio.value).toBeCloseTo(109.6649389325, 6)
    expect(report.dh.value).toBeCloseTo(1747.68255913, 6)
    expect(report.finalEnergy.value).toBeCloseTo(5744.49305642, 6)
  }, 90000)

  it.each(['air-air', 'air-water', 'gas', 'pellet', 'electric-pv', 'double-flow'])(
    'separates the %s service ledger from the same conventional envelope', async system => {
      const report = await simulate(house(system), { hours: [8759, 0, 4320] })
      checkResults(report)
      expect(report.bbio.value).toBeCloseTo(109.6649389325, 6)
      const { woodKWh, gasKWh, productionKWh, exportedKWh, householdSelfConsumptionKWh,
        regulatedSelfConsumptionKWh, consumedKWh, importedKWh } = report.finalEnergy.detail
      expect(woodKWh > 0).toBe(system === 'pellet')
      expect(gasKWh > 0).toBe(system === 'gas')
      expect(productionKWh > 0).toBe(system === 'electric-pv')
      expect(productionKWh).toBeCloseTo(regulatedSelfConsumptionKWh + householdSelfConsumptionKWh + exportedKWh, 7)
      expect(consumedKWh - importedKWh).toBeCloseTo(regulatedSelfConsumptionKWh, 7)
      expect(report.hours.energy.map(row => row.hour)).toEqual([0, 4320, 8759])
      if (system === 'air-air') {
        expect(report.cep.detail.coolingForfait.status).toBe('NOT_APPLICABLE_CLIMATISE')
        expect(report.finalEnergy.detail.annual.electricity.consumed.cooling).toBeGreaterThan(0)
      }
    }, 90000)

  it('keeps variant starts independent and emits a selected-hour ledger on the L plan', async () => {
    const model = compile(exampleDrawing(), lessons)
    const expanded = declaration(model)
    const standalone = compileBioclimatic(bioclimaticDeclaration(model), lessons)
    const options = { indicators: ['bbio'], hours: [4000, 0], ledger: true }
    const original = JSON.stringify(expanded)
    const first = await simulate(model, options)
    expect(first.bbio.value).toBeCloseTo(115.56149862, 6)
    expect(first.dh).toBeUndefined()
    expect(first.hours.comfort.length).toBe(0)
    expect(first.hours.bbio.map(h => h.hour)).toEqual([0, 4000])
    expect(first.hours.ledger.length).toBeGreaterThan(2)
    expect(first.hours.ledger.every(e => options.hours.includes(e.hour) && e.citation)).toBe(true)
    for (const row of first.hours.bbio) {
      const heating = first.hours.ledger.filter(e => e.hour === row.hour && e.kind === 'need-heating')
      expect(sum(heating, e => e.quantity)).toBeCloseTo(row.groups[0].heatingW, 8)
    }
    first.bbio.detail.annualEnergy.heating = 0
    first.hours.bbio[0].groups[0].model.capacityJK = 1
    expect(JSON.stringify(declaration(model)) === original).toBe(true)
    for (const study of [standalone, compileDeclaration(JSON.parse(original), lessons), model]) {
      const result = await simulate(study, { indicators: ['bbio'] })
      expect(result.bbio.value).toBe(first.bbio.value)
      expect(result.months.every(m => !('comfort' in m))).toBe(true)
      expect(result.bbio.detail.annualEnergy.heating).toBeGreaterThan(0)
      expect(result.hours.bbio.length).toBe(0)
    }
  }, 90000)
})

it('compares edited and unedited walls on one climate without borrowing missing results', async () => {
  const input = exampleHouse('electric')
  const baseline = compile(input, lessons)
  input.id = 'more-insulation'
  input.envelope.wall.uValue = 0.15
  input.envelope.wall.source = 'Test case · wall only'
  const variant = compile(input, lessons)
  const before = await simulate(baseline, { indicators: ['bbio', 'dh'] })
  const after = await simulate(variant, { indicators: ['bbio'] })
  const comparison = compare(before, after)
  expect(comparison.changes.bbio.delta).toBeCloseTo(-8.15846454, 6)
  expect(comparison.changes.bbio.percent).toBeCloseTo(100 * (after.bbio.value / before.bbio.value - 1), 8)
  expect(comparison.changes.dh).toBeUndefined()
  expect(comparison.notes[0]).toContain('dh')
  expect(sum(comparison.months, m => m.bbio.heatingKWh)).toBeCloseTo(
    (after.bbio.detail.annualEnergy.heating - before.bbio.detail.annualEnergy.heating) / 1000, 7)
  expect(comparison.months[0].bbio.heatingKWh).toBeLessThan(0)
  expect(comparison.months[0]).not.toHaveProperty('dh')
  expect(explain(after, 'dh')).toBeUndefined()
}, 90000)
