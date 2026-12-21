import { describe, expect, it } from 'vitest'
import {
  bioclimaticDeclaration, compile, compileBioclimatic, exampleHouse, exampleShading, simulate, siteOf, teachingClimate
} from 'libthbce2020'

const weather = teachingClimate(siteOf(exampleHouse('electric')))
const options = { indicators: ['bbio'], hours: [0, 12, 4000, 4380, 4500, 5000] }

function reconcile(group) {
  const { bays, flows, model } = group
  const sum = key => bays.reduce((total, bay) => total + bay[key], 0)
  // The lesson has no separate roller-box conductance.
  expect(sum('transmissionWK')).toBeCloseTo(model.surfaceOutsideWK, 11)
  expect(sum('fs2W') + sum('ftvcW')).toBeCloseTo(flows.glazingReemissionW, 9)
  expect(sum('fs1W') + sum('fs3W')).toBeCloseTo(flows.solarAirW + flows.solarSurfaceW + flows.solarMassW, 9)
}

describe('Window observations at selected Th-B hours', () => {
  it('uses the same incident light for the bare bay and the manual shutter, then shares Rprot across optics, U and opening', async () => {
    const bare = await simulate(compile(exampleHouse('electric'), weather), options)
    const model = compile(exampleShading(), weather)
    const shaded = await simulate(model, options)
    expect(bare.bbio.status).toBe('computed')
    expect(shaded.bbio.status).toBe('computed')
    expect(shaded.hours.bbio.map(row => row.hour)).toEqual(options.hours)
    let sunlitClosure = false
    for (const [index, hour] of shaded.hours.bbio.entries()) {
      const current = hour.groups[0]
      const clear = bare.hours.bbio[index].groups[0]
      reconcile(current)
      reconcile(clear)
      expect(current.bays.map(b => b.bayIndex)).toEqual([0, 1, 2, 3])
      for (const bay of current.bays) {
        const original = clear.bays[bay.bayIndex]
        expect(original).not.toHaveProperty('shade')
        expect(bay.orientation).toBe(original.orientation)
        expect(bay.areaM2).toBe(original.areaM2)
        expect(bay.irradianceWm2).toBe(original.irradianceWm2)
        expect(bay.illuminanceLux).toBe(original.illuminanceLux)
        expect(bay.ftvcW).toBe(0)
        expect(bay.shade).toMatchObject({ type: 'volet', control: 'manual' })
        expect(bay.shade).not.toHaveProperty('rprot2ForLight')
        const r = bay.shade.rprot
        expect(bay.shade.uApShare).toBe(r)
        const incident = bay.areaM2 * bay.irradianceWm2
        // Annexe III Eqs. 210, 214, 219–221. The lesson declares two products.
        expect(original.fs1W).toBeCloseTo(incident * 0.45, 10)
        expect(bay.fs1W).toBeCloseTo(incident * ((1 - r) * 0.45 + r * 0.02), 10)
        expect(bay.fs2W).toBeCloseTo(incident * ((1 - r) * 0.09 + r * 0.045), 10)
        expect(bay.fs3W).toBe(0)
        expect(bay.transmissionWK).toBeCloseTo(bay.areaM2 * ((1 - r) * 1.35 + r * 1.12), 11)
        if (incident > 0 && r > 0) {
          expect(bay.fs1W).toBeLessThan(original.fs1W)
          sunlitClosure = true
        }
        // Eqs. 238–240 and Table 40. The perforated class 1 shutter passes 10%.
        const opening = bay.opening
        expect(opening.noiseZone).toBe('BR1')
        expect(opening.maximumM2).toBeCloseTo(0.4 * bay.areaM2, 12)
        expect(opening.requestedM2).toBeCloseTo(opening.rouv * opening.maximumM2, 12)
        expect(opening.actualM2).toBeCloseTo(Math.min(opening.requestedM2, (1 - 0.9 * r) * opening.maximumM2), 12)
        expect(original.opening.actualM2).toBeCloseTo(original.opening.requestedM2, 12)
      }
    }
    expect(sunlitClosure).toBe(true)
    const first = shaded.hours.bbio[0].groups[0].bays[0]
    first.shade.rprot = -1
    first.opening.noiseZone = 'edited'
    const quiet = await simulate(model, { indicators: ['bbio'] })
    expect(quiet.hours.bbio).toHaveLength(0)
    expect(quiet.bbio.value).toBe(shaded.bbio.value)
    expect(shaded.hours.bbio[1].groups[0].bays[0].opening.noiseZone).toBe('BR1')
    expect(bioclimaticDeclaration(model).building.noiseZone).toBe('BR1')
  }, 90000)

  it('keeps duplicate bay labels separate and skips the fixed bay in the opening law', async () => {
    const input = bioclimaticDeclaration(compile(exampleHouse('electric'), weather))
    const [south, west, east, north] = input.building.envelope.windows
    input.building.noiseZone = { kind: 'per-bay' }
    south.id = east.id = 'repeated-label'
    south.noiseZone = 'BR1'
    east.noiseZone = north.noiseZone = 'BR3'
    // One fixed inclined test bay. No opening noise class is needed for it.
    west.inclination = 45
    west.aouvMaxFraction = 0
    delete west.openingType
    const model = compileBioclimatic(input, weather)
    const result = await simulate(model, { hours: [0] })
    expect(result.bbio.status).toBe('computed')
    const group = result.hours.bbio[0].groups[0]
    reconcile(group)
    const [a, fixed, b] = group.bays
    expect(a.bayId).toBe(b.bayId)
    expect(a.bayIndex).toBe(0)
    expect(b.bayIndex).toBe(2)
    expect(a.opening.noiseZone).toBe('BR1')
    expect(b.opening.noiseZone).toBe('BR3')
    expect(fixed).not.toHaveProperty('opening')
    // Eqs. 17 and 222 use the signed cold-sky term, including at night.
    const { skyC, outdoorC } = weather.hour('Th-BC', 0)
    const qer = 5.5 * (skyC - outdoorC) * Math.cos(Math.PI / 4)
    expect(fixed.ftvcW).toBeCloseTo(2.5 * 1.35 * qer / 25, 10)
    expect(fixed.ftvcW).toBeLessThan(0)
  }, 90000)

  it('gives each position an identity even if a JS input reuses the same object', async () => {
    const input = bioclimaticDeclaration(compile(exampleHouse('electric'), weather))
    const windows = input.building.envelope.windows
    windows[2] = windows[1]
    const model = compileBioclimatic(input, weather)
    const result = await simulate(model, { hours: [0], heatBudget: true })
    expect(result.bbio.status).toBe('computed')
    const bays = result.hours.bbio[0].groups[0].bays
    expect(bays.map(b => b.bayIndex)).toEqual([0, 1, 2, 3])
    expect(bays[1].bayId).toBe(bays[2].bayId)
    expect(result.heatBudget.lines.filter(line => line.componentId === windows[1].id)
      .map(line => line.bayIndex)).toEqual([1, 2])
    expect(windows[2]).toBe(windows[1])
  }, 30000)
})
