import { describe, expect, it } from 'vitest'
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const total = (rows, value) => rows.reduce((sum, row) => sum + value(row), 0)

// docs/energy.md, "Why is more cold delivered than the Bbio asks for?"
describe('cooling need of the Bbio beside the cold delivered by the machine', () => {
  it('follows the conditions of each calculation and only postpones what a small machine cannot give', async () => {
    const house = exampleHouse('air-air')
    const report = await simulate(compile(house, teachingClimate(siteOf(house))),
      { indicators: ['bbio', 'finalEnergy'], hours: 'all' })
    const need = report.hours.bbio.map(row => row.groups[0])
    const energy = report.hours.energy
    expect(energy).toHaveLength(8760)

    // Same 26 °C in both. Th-C adds the default drift of the emitter, −1.8 K (Table 87, p. 518, and Eq. 800, p. 521).
    const both = energy.filter(row => row.coolingAuthorized && need[row.hour].coolingAuthorized && need[row.hour].occupied)
    expect(both.length).toBeGreaterThan(0)
    for (const row of both) {
      expect(need[row.hour].coolingSetpointC).toBe(26)
      expect(row.coolingTargetC).toBeCloseTo(26 - 1.8, 9)
    }
    // Th-B lets windows open in the cooling season (§5.13.1, p. 255).
    const airing = need.filter(row => row.coolingAuthorized && row.bays.some(bay => bay.opening.actualM2 > 0))
    expect(airing.length).toBeGreaterThan(0)

    const bbioWh = total(need, row => row.coolingW)
    const freshWh = total(energy, row => row.services.cooling.freshWh)
    const suppliedWh = total(energy, row => row.services.cooling.suppliedWh)
    expect(freshWh).toBeGreaterThan(bbioWh)

    // Eq. 1015, p. 673: what is not delivered moves to the next hour. Nothing is added or lost over the year.
    expect(suppliedWh + energy.at(-1).services.cooling.remainingWh).toBeCloseTo(freshWh, 3)
    const late = energy.filter(row => row.services.cooling.suppliedWh > row.services.cooling.freshWh + 1)
    expect(late.length).toBeGreaterThan(0)
    for (const row of late) expect(energy[row.hour - 1].services.cooling.remainingWh).toBeGreaterThan(0)
  })
})
