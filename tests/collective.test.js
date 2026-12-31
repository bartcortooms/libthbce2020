import { describe, expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { compileBioclimatic, exampleCollective, simulate, siteOf, teachingClimate } from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleCollective()))

describe('Three flats in one shared pressure zone', () => {
  it('retains the actual floor owners, shared-zone water histories and declared SHAB', async () => {
    const input = JSON.parse(JSON.stringify(exampleCollective()))
    const model = compileBioclimatic(input, climate)
    const { dwellingInfo } = input.building.zones[0]
    // Annexe III Eqs. 33–34, with the selected standard collective local ratio.
    expect(dwellingInfo.dwellingAreaFraction).toBe(0.9)
    expect(dwellingInfo.averageDwellingArea).toBe(0.9 * 180 / 3)
    const result = await simulate(model, { hours: [0, 1], ledger: true })
    expect(result.bbio.status).toBe('computed')
    expect(result.assumptionWarnings).toEqual([])
    const { detail } = result.bbio
    expect(detail.referenceSurface.value).toBe(180)
    expect(detail.needsOutputs.zones).toHaveLength(1)
    expect(detail.needsOutputs.groups).toHaveLength(3)
    const [zone] = detail.envelopeSurfaceRecaps
    expect(zone.upperOpaque.total.areaM2).toBe(60)
    expect(zone.lowerOpaque.total.areaM2).toBe(60)
    expect(zone.verticalOpaque.total.areaM2).toBe(3 * (31 * 2.5 - 6))
    expect(zone.bays.total.areaM2).toBe(18)
    expect(zone.bayOrientation.fractions.east.fraction).toBe(1)

    const shared = detail.sharedZoneBbio
    expect(shared.zoneId).toBe('apartments')
    expect(shared.completedHours).toBe(8760)
    expect(shared.finalHumidity).toHaveLength(3)
    expect(shared.annualByGroup).toHaveLength(3)
    expect(detail.engineeringAssumptions.map(item => item.id)).toEqual(expect.arrayContaining(['AMB-039', 'AMB-078']))
    const [first, second] = result.hours.bbio
    expect(first.groups).toHaveLength(3)
    expect(second.groups).toHaveLength(3)
    // Arrêté du 24 mars 1982, arts. 3–4. T3 plus bathroom and separate WC.
    const base = 45 + 30 + 15
    const peak = 105 + 30 + 15
    const hygiene = (154 * base + 14 * peak) / 168
    let points = 0
    for (const id of ['ground', 'middle', 'top']) {
      const byId = row => row.groupId === id
      const start = first.groups.find(byId)
      expect(start.start.airC).toBe(19)
      expect(start.previousMassC).toBe(18)
      expect(second.groups.find(byId).previousMassC).toBe(start.end.massC)
      expect(shared.finalHumidity.find(byId).endHour).toBe(8760)
      const air = detail.indicativeAirflow.groups.find(byId)
      expect(air.specificEntering.meanM3PerH).toBeCloseTo(hygiene, 10)
      expect(air.specificLeaving.meanM3PerH).toBeCloseTo(-hygiene, 10)
      const energy = shared.annualByGroup.find(byId)
      const owner = detail.needsOutputs.groups.find(byId)
      expect(owner.referenceSurface).toBe(60)
      expect(owner.annual.energyWh.heating).toBeCloseTo(energy.heatingWh, 6)
      const weightedWh = 2 * energy.heatingWh + 2 * energy.coolingWh + 5 * energy.lightingWh
      expect(owner.annual.totalBbio).toBeCloseTo(weightedWh / 60000, 9)
      points += weightedWh / 180000
    }
    expect(result.bbio.value).toBeCloseTo(points, 9)
    // The calculation in Rust, written from the specification alone, gives the same (docs/fast.md).
    expect((await loadFast()).bbio(model).bbio).toBeCloseTo(result.bbio.value, 7)
    expect(result.hours.ledger.some(entry => entry.subjectId === 'middle')).toBe(true)
  }, 90000)

  // §3.1.3.4–5: every site from 401 to 800 m has the weather of 500 m. The altitude has no other part in Bbio (AMB-170).
  it('gives the same need at two altitudes with the same weather', async () => {
    const needs = async altitude => {
      const flats = exampleCollective()
      flats.building.location.altitude = altitude
      const { bbio } = await simulate(compileBioclimatic(flats, teachingClimate(siteOf(flats))), { indicators: ['bbio'] })
      return bbio.detail.needsOutputs.groups.map(group => group.annual.components.heatingNeeds)
    }
    const [low, high] = [await needs(410), await needs(790)]
    expect(low).toHaveLength(3)
    low.forEach((need, i) => expect(need).toBeCloseTo(high[i], 6))
  }, 90000)

  it('requires an independently complete zone and a reporting surface for each dwelling', () => {
    const ordinary = exampleCollective()
    delete ordinary.bbio.sharedZoneBbio
    expect(() => compileBioclimatic(ordinary, climate)).toThrow(/sharedZoneBbio/)
    const incomplete = exampleCollective()
    delete incomplete.building.zones[0].groups[1].regulatoryReferenceSurface
    expect(() => compileBioclimatic(incomplete, climate)).toThrow(/middle.*regulatoryReferenceSurface/)
    const inconsistent = exampleCollective()
    inconsistent.building.regulatoryReferenceSurface.value = 162
    expect(() => compileBioclimatic(inconsistent, climate)).toThrow(/group SREF sum/)
  })

  it('refuses to infer a missing humidity predecessor or give one to the fictitious Hall', async () => {
    const input = exampleCollective()
    input.bbio.sharedZoneBbio.initialHumidity[1].groupId = 'hall'
    const result = await simulate(compileBioclimatic(input, climate), { hours: [0] })
    expect(result.bbio.status).toBe('unsupported')
    expect(result.bbio.reasons[0].message).toMatch(/humidity.*uniquely owned/)
    expect(result.bbio).not.toHaveProperty('value')
    expect(result.hours.bbio).toHaveLength(0)
  })
})
