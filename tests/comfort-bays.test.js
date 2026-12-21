import { describe, expect, it } from 'vitest'
import { compile, exampleShading, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleHouse('electric')))

describe('Th-D windows in recorded hours', () => {
  it('uses the summer optical products, then applies the same closure to heat transfer and air passage', async () => {
    const model = compile(exampleShading(), climate)
    const hours = [0, 12, ...Array.from({ length: 48 }, (_, n) => 4920 + n)]
    const report = await simulate(model, { indicators: ['dh'], hours })
    expect(report.dh.status).toBe('computed')
    expect(report.hours.comfort.map(h => h.hour)).toEqual(hours)
    let capped = false
    let hasDaytimeSolar = false
    for (const hour of report.hours.comfort) {
      expect(hour.bays.map(b => b.bayIndex)).toEqual([0, 1, 2, 3])
      expect(hour.previousDayMaxOperativeC).toBeTypeOf('number')
      const total = field => hour.bays.reduce((sum, b) => sum + b[field], 0)
      expect(total('fs1W')).toBeCloseTo(hour.solar.fs1W, 9)
      expect(total('fs2W')).toBeCloseTo(hour.solar.fs2W, 9)
      expect(total('fs3W')).toBeCloseTo(hour.solar.fs3W, 9)
      expect(total('ftvcW')).toBeCloseTo(hour.solar.glazingColdSkyW, 9)
      expect(total('transmissionWK')).toBeCloseTo(hour.glazingConductanceWK, 10)
      expect(hour.bays.reduce((sum, b) => sum + b.opening.actualM2, 0)).toBeCloseTo(hour.openingAreaM2, 11)
      for (const bay of hour.bays) {
        const { areaM2, opening, shade } = bay
        const r = shade.rprot
        const incident = areaM2 * bay.irradianceWm2
        if (incident > 0) hasDaytimeSolar = true
        // Eq. 224 selects e throughout Th-D, even in January. Eq. 210 uses the same closure.
        expect(bay.fs1W).toBeCloseTo(incident * ((1 - r) * 0.4 + r * 0.018), 9)
        expect(bay.fs2W).toBeCloseTo(incident * ((1 - r) * 0.08 + r * 0.04), 9)
        expect(bay.transmissionWK).toBeCloseTo(areaM2 * ((1 - r) * 1.35 + r * 1.12), 10)
        // Eq. 240, Figure 34 and Table 40. These shutters pass 10% at full closure.
        const factor = (hour.occupied ? 0.5 : 0) * opening.cpr * opening.modExt * areaM2 * 0.4
        const cap = areaM2 * 0.4 * (1 - 0.9 * r)
        expect(opening.requestedLowerM2).toBeCloseTo(factor * opening.temperatureRatioLower, 11)
        expect(opening.requestedUpperM2).toBeCloseTo(factor * opening.temperatureRatioUpper, 11)
        expect(opening.effectiveMaximumM2).toBeCloseTo(cap, 11)
        expect(opening.actualM2).toBeCloseTo(Math.min(opening.requestedLowerM2, cap), 11)
        expect(opening.actualM2).toBeCloseTo(Math.min(opening.requestedUpperM2, cap), 11)
        if (opening.requestedLowerM2 > cap && cap > 0) capped = true
      }
    }
    expect(hasDaytimeSolar).toBe(true)
    expect(capped).toBe(true)
    report.hours.comfort[0].bays[0].shade.rprot = -1
    const quiet = await simulate(model, { indicators: ['dh'] })
    expect(quiet.hours.comfort).toHaveLength(0)
    expect(quiet.dh.value).toBe(report.dh.value)
  }, 30000)

  it('matches a closed but openable window and skips a fixed one when recording the Cep dependency', async () => {
    const house = exampleHouse('electric')
    const fixed = { ...house.envelope.windowTypes.clear, aouvMaxFraction: 0 }
    delete fixed.openingType
    house.envelope.windowTypes.fixed = fixed
    house.envelope.windows[1].typeId = 'fixed'
    const report = await simulate(compile(house, climate), { indicators: ['cep'], hours: [0, 12] })
    expect(report.cep.status).toBe('computed')
    expect(report.dh).toBeUndefined()
    const first = report.hours.comfort[0]
    expect(first.previousDayMaxOperativeC).toBeUndefined()
    expect(first.bays.every(bay => bay.shade === undefined)).toBe(true)
    expect(first.bays[0].opening.actualM2).toBe(0)
    expect(first.bays[1].opening).toBeUndefined()
    expect(first.bays[2].opening.actualM2).toBe(0)
    expect(first.bays[3].opening.actualM2).toBe(0)
    expect(report.hours.comfort[1].bays[1].transmissionWK).toBeCloseTo(2.5 * 1.35, 10)
  }, 30000)
})
