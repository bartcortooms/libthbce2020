import { describe, expect, it } from 'vitest'
import { checkLimits, distancesToMaxima, exampleHouse, siteOf, studyDesigns, teachingClimate } from 'libthbce2020'
import { BbioMaxCalculator } from '../dist/method/core/regulatory/calculators/bbio-max-calculator.js'
import { calculateResidentialDhMaximumRaw } from '../dist/method/core/regulatory/calculators/dh-maximum-raw.js'
import { calculateResidentialMiMaximaRaw } from '../dist/method/core/regulatory/calculators/residential-mi-maxima-raw.js'

const reference = { label: 'Original', input: exampleHouse('electric') }
const climate = teachingClimate(siteOf(reference.input))

describe('Alternatives from a shared study site', () => {
  it('protects the reference, reports invalid options and computes deltas without retaining the next design', async () => {
    const bad = exampleHouse('electric')
    bad.bbioHumidity.kgPerKg = -1
    const upgraded = exampleHouse('electric')
    upgraded.envelope.wall.uValue = 0.15
    upgraded.envelope.wall.source = 'Invented insulation upgrade'
    let consumed = 0
    function* choices() {
      ++consumed
      yield { label: 'Rejected', input: bad }
      ++consumed
      yield { label: 'Insulated', input: upgraded }
      ++consumed
      throw new Error('Should never request another alternative after return')
    }
    const progress = []
    const results = studyDesigns(reference, choices(), climate,
      { indicators: ['bbio'], onProgress: point => { progress.push(point) } })
    const original = (await results.next()).value
    expect(original.kind).toBe('reference')
    expect(original.limits.status).toBe('incomplete')
    expect(original.limits.missing).toEqual(['dh', 'cep', 'cepNr'])
    expect(original.limits.above).toEqual(['bbio'])
    expect(consumed).toBe(0)
    const points = original.report.bbio.value
    const january = original.report.months[0].bbio.heatingKWh
    original.report.bbio.value = 0
    original.report.months[0].bbio.heatingKWh = 0
    const rejected = (await results.next()).value
    expect(rejected.kind).toBe('invalid')
    expect(rejected.label).toBe('Rejected')
    expect(rejected.issues[0].path).toBe('bbioHumidity')
    expect(rejected).not.toHaveProperty('report')
    const after = (await results.next()).value
    expect(after.kind).toBe('variant')
    expect(after.change.reference).toBe(reference.label)
    expect(after.change.variant).toBe('Insulated')
    expect(after.change.changes.bbio.reference).toBe(points)
    expect(after.change.changes.bbio.delta).toBe(after.report.bbio.value - points)
    expect(after.change.changes.bbio.delta).toBeLessThan(0)
    expect(after.change.months[0].bbio.heatingKWh).toBe(after.report.months[0].bbio.heatingKWh - january)
    expect(Object.keys(after.change.changes)).toEqual(['bbio'])
    expect(progress.map(event => event.label)).toEqual([...Array(12).fill('Original'), ...Array(12).fill('Insulated')])
    await results.return()
    expect(consumed).toBe(2)
  }, 30000)

  it('refuses invalid baselines before consuming any alternatives', async () => {
    const input = exampleHouse('electric')
    delete input.bbioHumidity
    const run = studyDesigns({ label: 'Starting house', input }, [], climate)
    await expect(run.next()).rejects.toThrow(/bbioHumidity/)
    await expect(studyDesigns({ label: '  ', input }, [], climate).next()).rejects.toThrow(/label/)
  })
})

const reading = value => ({ status: 'computed', value })
const partId = 'design'
const scope = {
  partId, edition: 'RETEX_2024', permitDepositDate: '2025-06-01', climateZone: 'H1a', airConditioned: false,
  applicability: { partId, kind: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4' },
  constraint: { partId, basis: 'CHAPTER_V_ESTABLISHED', category: 1 }
}

// Use the real limit producers with controlled raw readings at the boundary.
function atLimits() {
  const maxima = calculateResidentialMiMaximaRaw({
    ...scope, altitudeMeters: 100, dwellingCount: 1, habitableReferenceArea: 100,
    finishedAtticFloorAreaBelow1p8: 0, noise: { partId, basis: 'CHAPTER_V_ESTABLISHED', zone: 'BR1' }
  })
  const dh = calculateResidentialDhMaximumRaw({ ...scope, usage: 'MAISON_INDIVIDUELLE' })
  return {
    limits: { maxima: reading(maxima), dh: reading(dh) },
    bbio: reading(72.45), cep: reading(74.99), cepNr: reading(54.99), dh: reading(1250)
  }
}

describe('Distances to the four maxima', () => {
  // AMB-067. H1a, 100 m², one dwelling, no attic. 63 × (1 + 0.15) = 1449/20.
  it.each([
    ['bbio', 72.44999999999999, 1e-14], ['bbio', 72.45, 0], ['bbio', 72.45000000000002, -2e-14],
    ['dh', 1249.9999999999998, 2e-13], ['dh', 1250, 0], ['dh', 1250.0000000000002, -2e-13],
    ['dh', 1250.04, -0.04]
  ])('compares raw %s at %s without snapping to a displayed or floating-point threshold', (key, value, headroom) => {
    const report = atLimits()
    report[key] = reading(value)
    const distance = distancesToMaxima(report)[key]
    expect(distance).toEqual({ value, maximum: key === 'bbio' ? 72.45 : 1250, headroom, above: headroom < 0 })
    const limits = checkLimits(report)
    expect(limits.status).toBe(headroom < 0 ? 'above' : 'within')
    expect(limits.above).toEqual(headroom < 0 ? [key] : [])
  })

  it('keeps the standalone Bbio maximum distinct from its one-decimal display', () => {
    const limit = new BbioMaxCalculator().calculate({
      buildingUsage: 'MAISON_INDIVIDUELLE', climateZone: 'H1a', altitude: 100,
      surfaceRef: 100, surfaceMoyLgt: 100, surfaceCombles: 0, permitYear: 2025
    })
    expect(limit.bbioMax).toBe(72.5)
    expect(limit.value).toBe(72.44999999999999)
    const report = { limits: { bbio: reading(limit) }, bbio: reading(72.45) }
    expect(distancesToMaxima(report).bbio).toEqual({ maximum: 72.45, value: 72.45, headroom: 0, above: false })
    report.bbio.value = 72.46
    const checked = checkLimits(report)
    expect(checked.distances.bbio.headroom).toBe(-0.01)
    expect(checked.above).toEqual(['bbio'])
    expect(checked.status).toBe('incomplete')
  })

  it('detects an excess even if the exact DH ceiling projects to the same number as the result', () => {
    const limit = calculateResidentialDhMaximumRaw({
      ...scope, usage: 'LOGEMENT_COLLECTIF', climateZone: 'H3', airConditioned: true,
      dwellings: { partId, habitableReferenceArea: 100.1, count: 3 }
    })
    // R172-4 III.IV. 1700 − 5 × 100.1/3 = 9199/6, just below the decimal reading.
    const report = { limits: { dh: reading(limit) }, dh: reading(1533.1666666666667) }
    const result = checkLimits(report)
    expect(result.distances.dh.maximum).toBe(report.dh.value)
    expect(result.distances.dh.headroom).toBe(-1 / 30_000_000_000_000)
    expect(result.above).toEqual(['dh'])
  })

  it('refuses missing, invalid and unrecognised exact data instead of falling back to numeric projections', () => {
    const report = atLimits()
    const limit = report.limits.maxima.value.bbio
    for (const invalid of [undefined, { numerator: '72.45', denominator: '1' }, { numerator: '1', denominator: '0' }]) {
      limit.exactThreshold = invalid
      expect(() => checkLimits(report)).toThrow(/exact carrier/)
    }
    const bad = atLimits()
    bad.limits.dh.value = { ...bad.limits.dh.value, precisionPolicy: 'unknown' }
    expect(() => distancesToMaxima(bad)).toThrow(/precision policy/)
    const negative = atLimits()
    negative.dh.value = -1
    expect(() => checkLimits(negative)).toThrow(/finite and nonnegative/)
  })

  it('keeps raw numeric Cep arithmetic and refuses to classify missing maxima', () => {
    const report = atLimits()
    expect(checkLimits(report).status).toBe('within')
    // R172-4 III.II.1. H1a, 100 m². Summing the raw coefficients first
    // leaves this binary64 factor just below one for both energy maxima.
    const factor = 1 + (0.1 + (49.5 - 0.55 * 100) / 55)
    expect(factor).toBeLessThan(1)
    expect(distancesToMaxima(report).cep.headroom).toBe(75 * factor - 74.99)
    report.cepNr = reading(55)
    expect(distancesToMaxima(report).cepNr.headroom).toBe(55 * factor - 55)
    expect(checkLimits(report).status).toBe('above')
    expect(checkLimits(report).above).toEqual(['cepNr'])
    report.dh = { status: 'unsupported', reasons: [] }
    expect(checkLimits(report).status).toBe('incomplete')
    expect(checkLimits(report).above).toEqual(['cepNr'])
    expect(checkLimits(report).missing).toEqual(['dh'])
    report.limits.maxima.value.cep.raw = NaN
    expect(() => checkLimits(report)).toThrow(/finite cep/)
    report.limits = {}
    expect(checkLimits(report).missing).toEqual(['bbio', 'dh', 'cep', 'cepNr'])
  })
})
