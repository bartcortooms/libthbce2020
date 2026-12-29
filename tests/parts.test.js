import { describe, expect, it } from 'vitest'
import { compileBioclimatic, exampleBbioParts, simulate, simulateBbioParts, siteOf, teachingClimate } from 'libthbce2020'

const lesson = exampleBbioParts()
const climate = teachingClimate(siteOf(lesson.parts[0].declaration))

describe('Bbio of complete building parts', () => {
  it('sums actual monthly Wh and weights the independently calculated ceilings by SHAB and SU', async () => {
    const input = JSON.parse(JSON.stringify(lesson))
    const result = await simulateBbioParts(input, climate)
    const [home, work] = result.parts
    expect(home.referenceSurface.basis).toBe('SHAB')
    expect(work.referenceSurface.basis).toBe('SU')
    expect(result.totalReferenceSurface).toBe(156)
    expect(result.needsOutputs.building).not.toHaveProperty('basis')
    expect(result.needsOutputs.interpretation).toBe('AMB-079')
    expect(result.diagnostics.map(item => item.partId)).toEqual(['home', 'work'])
    expect(result.climate.kind).toBe('synthetic')
    expect(result).not.toHaveProperty('isCompliant')
    expect(home).not.toHaveProperty('simulation')
    expect(work).not.toHaveProperty('simulation')
    expect(home).not.toHaveProperty('building')
    expect(input.parts[0].declaration.building.regulatoryReferenceSurface.scope.kind).toBe('building-part')

    // R172-4, post-RETEX 2024, III.I.1 and III.I.3. H2b below 400 m,
    // one dwelling, no attic modulation, office category 1.
    const houseLimit = 63 + (49 - 0.49 * 76)
    const officeLimit = 95 + (24 - 0.06 * 80)
    expect(home.baseMaxBbio).toBe(63)
    expect(work.baseMaxBbio).toBe(95)
    expect(home.rawMaxBbio).toBeCloseTo(houseLimit, 10)
    expect(work.rawMaxBbio).toBeCloseTo(officeLimit, 10)
    expect(result.rawMaxBbio).toBeCloseTo((76 * houseLimit + 80 * officeLimit) / 156, 10)
    expect(result.exactMaxBbio).toEqual({ numerator: '92611', denominator: '975' })
    expect(result.reportedMaxBbio).toBe(95)
    expect(result.margin).toBeCloseTo(92611 / 975 - result.totalBbio, 9)
    expect(result.atOrBelowBbioLimit).toBe(result.totalBbio <= 92611 / 975)
    expect(result.thermalBridgeRatio.unroundedRatioPsi).toBeCloseTo(2 * (36 * 0.18 + 36 * 0.12 + 10 * 0.08) / 156, 10)

    // Annexe II §5.2.1 Eq. 126, applied to each actual owner at its declared SREF.
    const { zones, building } = result.needsOutputs
    expect(zones.length).toBe(2)
    for (const [part, source] of [[home, lesson.parts[0]], [work, lesson.parts[1]]]) {
      const zoneId = source.declaration.building.zones[0].id
      expect(part.zoneIds).toEqual([zoneId])
      const own = zones.find(zone => zone.zoneId === zoneId)
      expect(own.basis).toBe(part.referenceSurface.basis)
      expect(own.annual.totalBbio).toBeCloseTo(part.totalBbio, 9)
      expect(result.needsOutputs.groups.find(group => group.zoneId === zoneId).groupId)
        .toBe(source.declaration.building.zones[0].groups[0].id)
    }
    expect(building.monthly.length).toBe(12)
    let points = 0
    for (const [month, period] of building.monthly.entries()) {
      const expectedWh = key => zones.reduce((sum, zone) => sum + zone.monthly[month].energyWh[key], 0)
      for (const key of ['heating', 'cooling', 'lighting']) {
        expect(period.energyWh[key]).toBeCloseTo(expectedWh(key), 6)
      }
      const weightedWh = 2 * expectedWh('heating') + 2 * expectedWh('cooling') + 5 * expectedWh('lighting')
      expect(period.totalBbio).toBeCloseTo(weightedWh / 156000, 10)
      points += weightedWh / 156000
    }
    expect(result.totalBbio).toBeCloseTo(points, 9)
    expect(result.totalBbio).toBeCloseTo((home.totalBbio * 76 + work.totalBbio * 80) / 156, 9)
    expect(home.annualEnergy.lighting).toBeGreaterThan(0)
    expect(work.annualEnergy.lighting).toBeGreaterThan(0)
    expect(home.annualEnergy.lighting).not.toBeCloseTo(work.annualEnergy.lighting, 0)
    for (const key of ['heating', 'cooling', 'lighting']) {
      expect(result.annualEnergy[key]).toBeCloseTo(home.annualEnergy[key] + work.annualEnergy[key], 6)
    }

    // The independently prepared whole dwelling sees the same weather,
    // group starts and envelope. No office gains may enter this HVAC balance.
    const alone = globalThis.structuredClone(lesson.parts[0].declaration)
    alone.building.regulatoryReferenceSurface.scope = { kind: 'whole-building' }
    const standalone = await simulate(compileBioclimatic(alone, climate), { indicators: ['bbio'] })
    expect(standalone.bbio.status).toBe('computed')
    expect(standalone.bbio.value).toBeCloseTo(home.totalBbio, 9)

    input.parts[0].regulatoryInput.surfaceCombles = 4
    expect(home.regulatoryInput.surfaceCombles).toBe(0)
    expect(JSON.parse(JSON.stringify(result)).exactMaxBbio.numerator).toBe('92611')
  }, 90000)

  it('reads an office that was saved with the number 16', async () => {
    // Annexe III Tableau 4 (p. 57): 3 is an office and 16 a restaurant.
    const only = usage => {
      const { zoneIds, parts, ...rest } = globalThis.structuredClone(lesson)
      parts[1].declaration.building.zones[0].usage = usage
      return { ...rest, zoneIds: [zoneIds[1]], parts: [parts[1]] }
    }
    const [saved, now] = [await simulateBbioParts(only(16), climate), await simulateBbioParts(only(3), climate)]
    expect(saved.parts[0].usage).toBe(3)
    expect(saved.totalBbio).toBe(now.totalBbio)
    const restaurant = only(16)
    delete restaurant.parts[0].declaration.building.zones[0].groups[0].bureauxLighting
    await expect(simulateBbioParts(restaurant, climate)).rejects.toThrow()
  }, 90000)

  it.each([
    ['missing inventory', input => { delete input.zoneIds }, /inventory/i],
    ['missing zone', input => { input.zoneIds.pop() }, /inventory/i],
    ['unclaimed inventory entry', input => { input.zoneIds.push('forgotten') }, /forgotten/],
    ['duplicate entry', input => { input.zoneIds.push(input.zoneIds[0]) }, /Duplicate inventory/],
    ['zones sharing an ID', input => {
      input.parts[1].declaration.building.zones[0].id = input.zoneIds[0]
    }, /Duplicate source zone/],
    ['an office group assigned to the dwelling', input => {
      input.parts[1].declaration.building.zones[0].groups[0].zoneId = input.zoneIds[0]
    }, /does not belong/],
    ['a dwelling wall assigned to the office', input => {
      input.parts[0].declaration.building.envelope.walls[0].groupId = 'office-group'
    }, /outside part/],
    ['a thermal bridge counted twice', input => {
      const bridges = input.parts[1].declaration.building.envelope.linearThermalBridges
      bridges.push(JSON.parse(JSON.stringify(bridges[0])))
    }, /included more than once/],
    ['another usage with the same label', input => {
      const duplicate = globalThis.structuredClone(input.parts[1])
      duplicate.id = 'work2'
      const zone = duplicate.declaration.building.zones[0]
      zone.id = 'second-office'
      input.parts.push(duplicate)
      input.zoneIds.push(zone.id)
    }, /Repeated usage/],
    ['wrong common site', input => { input.parts[1].declaration.building.location.timeZone = 2 }, /timeZone/],
    ['alternate site hiding the office location', input => {
      const { declaration } = input.parts[1]
      declaration.site = globalThis.structuredClone(declaration.building.location)
      declaration.building.location.timeZone = 2
    }, /Unexpected declaration field/],
    ['department inconsistent with climate', input => {
      input.parts[1].declaration.building.location.department = '75'
    }, /department/i],
    ['foreign zone shared through a buffer', input => {
      for (const part of input.parts) part.declaration.building.bufferSpaces = [{ id: 'shared' }]
    }, /shared across parts/],
    ['unscoped surface', input => {
      input.parts[0].declaration.building.regulatoryReferenceSurface.scope = { kind: 'whole-building' }
    }, /scoped/],
    ['housing area used as office area', input => {
      input.parts[1].declaration.building.regulatoryReferenceSurface.basis = 'SHAB'
    }, /requires SU/],
    ['missing housing water', input => { delete input.parts[0].declaration.bbio.initialHumidity }, /humidity|water/i],
    ['missing office thermal start', input => { delete input.parts[1].declaration.bbio.initialization }, /initial/],
    ['missing office heating flag', input => { delete input.parts[1].declaration.building.zones[0].isHeated }, /isHeated/],
    ['missing office pressure geometry', input => {
      delete input.parts[1].declaration.building.zones[0].infiltrationGeometry
    }, /infiltrationGeometry/],
    ['missing office lighting', input => {
      delete input.parts[1].declaration.building.zones[0].groups[0].bureauxLighting
    }, /bureauxLighting/],
    ['missing office category', input => { delete input.parts[1].regulatoryInput.constraintCategory }, /constraintCategory/],
    ['different filing years', input => { input.parts[1].regulatoryInput.permitYear = 2024 }, /same permit year/],
    ['office lighting from an unverified edition', input => { input.parts[1].regulatoryInput.permitYear = 2026 }, /2022–2025/],
    ['an earlier office year than the exact residential filing date', input => {
      const filing = input.parts[0].regulatoryInput
      delete filing.permitYear
      filing.permitDepositDate = '2026-05-01'
      filing.edition = 'GTM_2026'
    }, /same permit year/],
    ['missing residential applicability', input => { delete input.parts[0].regulatoryInput.applicability }, /applicability/],
    ['wrong residential owner', input => { input.parts[0].regulatoryInput.applicability.partId = 'other' }, /applicability/],
    ['caller-supplied result', input => { input.parts[0].totalBbio = 0 }, /Unexpected declaration field/]
  ])('refuses %s before running the year', async (label, edit, message) => {
    const input = globalThis.structuredClone(lesson)
    edit(input)
    await expect(simulateBbioParts(input, climate), label).rejects.toThrow(message)
  })

  it('reads only stable declared values before cloning', async () => {
    const input = globalThis.structuredClone(lesson)
    let reads = 0
    Object.defineProperty(input.parts[0].declaration.building, 'location', {
      enumerable: true, get() { ++reads; return lesson.parts[0].declaration.building.location }
    })
    await expect(simulateBbioParts(input, climate)).rejects.toThrow(/Accessor/)
    expect(reads).toBe(0)
  })
})
