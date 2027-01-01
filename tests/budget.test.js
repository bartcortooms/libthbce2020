import { describe, expect, it } from 'vitest'
import {
  exampleHouse, exampleCollective, exampleShading, compileBioclimatic, compile, siteOf, teachingClimate, simulate
} from 'libthbce2020'

function closed(b) {
  const net = b.gainsKWh + b.heatingKWh - b.coolingKWh - b.lossesKWh - b.storageKWh
  expect(net).toBeCloseTo(b.residualKWh, 7)
  expect(b.residualKWh).toBeCloseTo(0, 7)
}
function total(items, term) {
  return items.reduce((sum, item) => sum + term(item), 0)
}
const regular = exampleHouse('electric')
const climate = teachingClimate(siteOf(regular))

describe('Th-B heat budget', () => {
  it('integrates actual node flows and all signed paths by UTC month, keeping lighting separate', async () => {
    const report = await simulate(compile(regular, climate), { indicators: ['bbio'], heatBudget: true, hours: 'all' })
    const { months, annual, lines } = report.heatBudget
    expect(report.hours.ledger.length).toBe(0)
    expect(months.length).toBe(12)
    closed(annual)
    let offset = 0
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    for (const [i, period] of months.entries()) {
      const expected = report.months[i].bbio
      expect(period.month).toBe(i + 1)
      closed(period)
      for (const key of ['heatingKWh', 'coolingKWh', 'lightingKWh']) expect(period[key]).toBeCloseTo(expected[key], 7)
      const end = offset + 24 * days[i]
      const rows = report.hours.bbio.slice(offset, end).map(hour => hour.groups[0].flows)
      const gain = total(rows, flow => flow.solarProducedW + flow.internalProducedW)
      const loss = total(rows, flow =>
        flow.ventilationLossW + flow.transmissionLossW + flow.systemRadiativeBayLossW + flow.internalBayLossW)
      expect(period.gainsKWh).toBeCloseTo(gain / 1000, 7)
      expect(period.lossesKWh).toBeCloseTo(loss / 1000, 7)
      expect(period.storageKWh).toBeCloseTo(total(rows, flow => flow.storageW) / 1000, 7)
      offset = end
    }
    expect(offset).toBe(report.hours.bbio.length)
    for (const key of Object.keys(annual)) expect(total(months, m => m[key])).toBeCloseTo(annual[key], 7)
    for (const line of lines) {
      expect(line.citation).toBeTruthy()
      expect(line.monthlyKWh.length).toBe(12)
      expect(total(line.monthlyKWh, v => v)).toBeCloseTo(line.annualKWh, 10)
    }
    expect(total(lines.filter(l => l.kind === 'loss'), l => l.annualKWh)).toBeCloseTo(annual.lossesKWh, 10)
    expect(lines.some(l => l.component === 'glazing-reemission-credit' && l.annualKWh < 0)).toBe(true)
    const windows = lines.filter(l => l.component === 'window')
    expect(windows.length).toBe(4)
    expect(new Set(windows.map(l => l.orientation)).size).toBe(4)
    expect(windows.every(l => l.componentId && l.attribution === 'direct')).toBe(true)
  }, 45000)

  it('makes the heating replace what a colder start does not hold, and nothing after January', async () => {
    // Eq. 365: one kelvin less in the mass is Cm x 1 K of heat that January has to supply, less what would have leaked away.
    for (const inertiaClass of [2, 5]) {
      const [cold, warm] = await Promise.all([18, 19].map(async massC => {
        const house = exampleHouse('electric')
        house.inertia.daily = { ...house.inertia.daily, inertiaClass }
        house.initial.bbioMassC = massC
        return simulate(compile(house, climate), { indicators: ['bbio'], hours: [0] })
      }))
      const group = cold.hours.bbio[0].groups[0], stored = group.model.capacityJK / 3.6e6
      expect([group.previousMassC, warm.hours.bbio[0].groups[0].previousMassC]).toEqual([18, 19])
      const extra = cold.months.map((month, i) => month.bbio.heatingKWh - warm.months[i].bbio.heatingKWh)
      expect(extra[0] / stored).toBeGreaterThan(0.9)
      expect(extra[0] / stored).toBeLessThanOrEqual(1)
      for (const later of extra.slice(1)) expect(later).toBeCloseTo(0, 3)
    }
  }, 45000)

  it('also keeps each origin by day, without touching a month or the year', async () => {
    const model = compile(regular, climate), options = { indicators: ['bbio'], heatBudget: true }
    const utc = Array.from({ length: 8760 }, (_, hour) => Math.floor(hour / 24))
    // A day of the caller: here one hour ahead of UTC, so the last hour of the year is the first of day 0.
    const ahead = Array.from({ length: 8760 }, (_, hour) => Math.floor(((hour + 1) % 8760) / 24))
    const [plain, daily, civil] = await Promise.all([{}, { heatBudgetDays: utc }, { heatBudgetDays: ahead }].map(extra =>
      simulate(model, { ...options, ...extra, hours: 'all' })))
    const bare = line => Object.fromEntries(Object.entries(line).filter(([key]) => key !== 'dailyKWh'))
    for (const { heatBudget: { annual, months, lines } } of [daily, civil]) {
      // Bit for bit.
      expect({ annual, months, lines: lines.map(bare) }).toEqual(plain.heatBudget)
      for (const { dailyKWh, annualKWh } of lines) {
        expect(dailyKWh).toHaveLength(365)
        expect(total(dailyKWh, value => value)).toBeCloseTo(annualKWh, 8)
      }
    }
    expect(plain.heatBudget.lines.some(line => 'dailyKWh' in line)).toBe(false)
    let start = 0
    for (const [month, length] of [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].entries()) {
      for (const { dailyKWh, monthlyKWh } of daily.heatBudget.lines)
        expect(total(dailyKWh.slice(start, start + length), value => value)).toBeCloseTo(monthlyKWh[month], 9)
      start += length
    }
    // The hours of a day, summed from the records and not from the ledger.
    for (const [{ heatBudget, hours }, first] of [[daily, 24 * 14], [civil, 24 * 14 - 1]]) {
      const heating = total(heatBudget.lines.filter(line => line.kind === 'need-heating'), line => line.dailyKWh[14])
      expect(heating).toBeGreaterThan(1)
      expect(heating).toBeCloseTo(total(hours.bbio.slice(first, first + 24), hour => total(hour.groups, group => group.heatingW)) / 1000, 8)
    }
    for (const days of [utc.slice(1), utc.map(day => day + 1), 'utc', true]) await expect(simulate(model, { ...options, heatBudgetDays: days })).rejects.toThrow(/heatBudgetDays/)
    await expect(simulate(model, { indicators: ['bbio'], heatBudgetDays: utc })).rejects.toThrow(/needs heatBudget/)
  }, 45000)

  it('uses the year for the budget even when one shuttered hour is observed', async () => {
    const report = await simulate(compile(exampleShading(), climate), {
      indicators: ['bbio'], heatBudget: true, hours: [0], ledger: true
    })
    expect(report.hours.bbio.length).toBe(1)
    expect(report.hours.ledger.length).toBeGreaterThan(0)
    expect(report.hours.ledger.every(e => e.hour === 0)).toBe(true)
    const { lines, annual } = report.heatBudget
    closed(annual)
    expect(annual.coolingKWh).toBeGreaterThan(0)
    // Each window has the loss of its own shutter, hour by hour, and together they close the year.
    const windows = lines.filter(line => line.component === 'window')
    expect(windows.map(line => line.bayIndex)).toEqual(windows.map((_, i) => i))
    expect(windows.length).toBeGreaterThan(1)
    for (const line of windows) expect([line.attribution, line.annualKWh > 0]).toEqual(['direct', true])
  }, 30000)

  it('reports the three actual owners and no retained hours when only the budget is requested', async () => {
    const input = exampleCollective()
    const result = await simulate(compileBioclimatic(input, teachingClimate(siteOf(input))), { heatBudget: true })
    expect(result.hours.bbio.length + result.hours.ledger.length).toBe(0)
    closed(result.heatBudget.annual)
    const { lines } = result.heatBudget
    for (const period of result.bbio.detail.needsOutputs.groups) {
      const local = lines.filter(l => l.subjectId === period.groupId && l.subjectType === 'group')
      expect(total(local.filter(l => l.kind === 'need-heating'), l => l.annualKWh))
        .toBeCloseTo(period.annual.energyWh.heating / 1000, 7)
    }
    expect(new Set(lines.map(l => l.subjectId)).size).toBe(3)
  }, 30000)

  it('rejects ambiguous requests before a year is started', async () => {
    const model = compile(regular, climate)
    await expect(simulate(model, { heatBudget: 1 })).rejects.toThrow(/boolean/)
    await expect(simulate(model, { heatBudget: true, indicators: ['dh'] })).rejects.toThrow(/bbio/)
    await expect(simulate(model, { ledger: true, hours: [0], indicators: ['finalEnergy'] })).rejects.toThrow(/bbio/)
  })
})
