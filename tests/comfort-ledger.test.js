import { describe, expect, it } from 'vitest'
import {
  compile, compileBioclimatic, bioclimaticDeclaration, exampleCombi, exampleHouse, examplePitched, exampleShading,
  simulate, siteOf, teachingClimate, withComfortProfile
} from 'libthbce2020'
import { planOf } from '../dist/study.js'
import { weatherFor } from '../dist/climate.js'
import { UsageType } from '../dist/method/core/building/types.js'
import { createStandardCollectiveDwellingInfo } from '../dist/method/core/internal-gains/collective-scenario.js'
import { simulateResidentialDhInstallation } from '../dist/method/simulation/annual-dh.js'
import { energyBalanceToleranceW } from '../dist/method/validation/energy-balance-tolerance.js'

const climate = teachingClimate(siteOf(exampleHouse('electric')))
const study = house => compile(house, climate)
const electric = edit => {
  const house = exampleHouse('electric')
  edit?.(house)
  return house
}
const sum = (lines, component) => lines.reduce((total, line) =>
  component === undefined || component.includes(line.component) ? total + line.quantity : total, 0)
const only = (lines, component, componentId) => {
  const found = lines.filter(l => l.component === component && (componentId === undefined || l.componentId.endsWith(componentId)))
  expect(found, component + ' ' + componentId).toHaveLength(1)
  return found[0].quantity
}

// Declared daily capacity in Wh/K for 76 m², Table 53.
const capacityWhK = kJPerM2K => kJPerM2K * 76 / 3.6
const heavyInertia = {
  daily: { inertiaClass: 4 }, sequential: { type: 5 }, annual: { type: 0, capacityPerArea: 1200 },
  sequentialExchangeAreaRatio: 1.5, annualExchangeAreaRatio: 1
}
const fan = {
  count: 1, mounting: 'CEILING_FIXED', period: 'DAY', control: 'MANUAL', maxFlow: 12000, maxPower: 40,
  flowStatus: 'CERTIFIED', powerStatus: 'CERTIFIED', source: 'invented', basis: 'REFERENCE_EQUIPMENT',
  servedRoom: { kind: 'ENCLOSED_LIVING_ROOM', activity: 'DAY', id: 'living', area: 40, ceilingHeight: 2.5, source: 'invented' }
}

// Each house, its daily capacity and what its year must contain or lack.
const houses = {
  'light, with openable windows': [electric(h => { h.inertia.daily.inertiaClass = 1 }), 80, ['window-airing'], []],
  'heavy, with two slower masses': [electric(h => { h.inertia = heavyInertia }), 260,
    ['sequential-mass-storage', 'annual-mass-storage'], []],
  'fixed windows': [electric(h => {
    Object.assign(h.envelope.windowTypes.clear, { aouvMaxFraction: 0, openingType: 'fixe' })
  }), 165, ['air-inlets'], ['window-airing']],
  'roller shutters': [exampleShading(), 165, ['window'], []],
  'ceiling fan': [electric(h => {
    h.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
    h.ceilingFan = fan
  }), 165, ['ceiling-fan'], []],
  'balanced ventilation': [exampleHouse('double-flow'), 165, ['mechanical-supply'], ['air-inlets']],
  'boiler for heating and hot water': [exampleCombi(), 165, ['generator-recovery', 'heating-network-recovery', 'hot-water-recovery'], []],
  'pitched roof': [examplePitched(), 165, ['roof'], []]
}

describe('Th-D heat ledger', () => {
  it.each(Object.keys(houses))('closes every hour of the year on the recorded terms, %s', async name => {
    const [house, kJPerM2K, present, absent] = houses[name]
    const { dh, hours } = await simulate(study(house), { indicators: ['dh'], hours: 'all', ledger: true })
    expect(dh.status).toBe('computed')
    const byHour = Array.from({ length: 8760 }, () => [])
    for (const line of hours.comfortLedger) byHour[line.hour].push(line)

    let worst = 0
    const differences = {}
    const compare = (key, a, b) => { differences[key] = Math.max(differences[key] ?? 0, Math.abs(a - b)) }
    for (const [i, lines] of byHour.entries()) {
      const row = hours.comfort[i], { solar, mean, outdoorC } = row
      const of = kind => sum(lines.filter(l => l.kind === kind))
      const net = of('gain') - of('loss') - of('storage')
      const gross = lines.reduce((total, l) => total + Math.abs(l.quantity), 0)
      worst = Math.max(worst, Math.abs(net) / energyBalanceToleranceW(gross))
      compare('residual', net, only(lines, 'balance-residual'))

      compare('solar', sum(lines, ['solar-gain-air', 'solar-gain-surface', 'solar-gain-mass']), solar.fs1W + solar.fs3W)
      compare('window solar', sum(lines, ['window-absorbed-solar']), solar.fs2W)
      compare('window sky', sum(lines, ['window-cold-sky']), -solar.glazingColdSkyW)
      compare('internal', sum(lines, ['internal-gain-convective', 'internal-gain-radiative-surface', 'internal-gain-radiative-mass']),
        row.internalConvectiveW + row.internalRadiativeW)
      compare('hot water', sum(lines, ['hot-water-recovery']), row.hotWaterRecovery.convectiveW + row.hotWaterRecovery.radiativeW)
      compare('heating', sum(lines, ['heating-system']), row.usefulHeatingW)
      compare('fan', sum(lines, ['ceiling-fan']), row.fan?.injectedHeatW ?? 0)
      compare('window', sum(lines, ['window']), row.glazingConductanceWK * (mean.surfaceC - outdoorC))
      compare('air', sum(lines, ['mechanical-supply', 'air-inlets', 'infiltration', 'window-airing']),
        row.enteringAirConductanceWK * (mean.airC - outdoorC) - row.enteringAirCorrectionW)
      // The startup state precedes the first record.
      if (i > 0) compare('storage', sum(lines, ['mass-storage']),
        capacityWhK(kJPerM2K) * (row.end.massC - hours.comfort[i - 1].end.massC))
    }
    expect(worst).toBeLessThan(1e-6)
    for (const [key, value] of Object.entries(differences)) expect(value, key).toBeLessThan(1e-8)
    const components = new Set(hours.comfortLedger.map(l => l.component))
    for (const component of present) expect(components).toContain(component)
    for (const component of absent) expect(components).not.toContain(component)
  }, 30000)

  it('gives the lines of one hot hour calculated by hand from the declared house', async () => {
    const hour = 4936
    const { hours } = await simulate(study(electric()), { indicators: ['dh'], hours: [hour - 1, hour], ledger: true })
    const [before, row] = hours.comfort
    const lines = hours.comfortLedger.filter(l => l.hour === hour)
    expect(row.openingAreaM2).toBeGreaterThan(0)
    const { mean, outdoorC, solar } = row

    // Eqs. 295 and 304: 77 m² of wall, 80 m² of slab and of roof, three junctions.
    const HTH = 77 * 0.23 + 80 * 0.22 + 80 * 0.16 + 36 * 0.18 + 36 * 0.12 + 10 * 0.08
    expect(HTH).toBeCloseTo(59.71, 10)
    // Eqs. 326 and 339 with 2.5 m² of heavy surface per m² of floor.
    const Hgmqs = 9.1 * 2.5 * 76
    const Hgem = 1 / (1 / HTH - 1 / Hgmqs)
    const massMeanC = (before.end.massC + row.end.massC) / 2
    expect(only(lines, 'wall', 'wall-north')).toBeCloseTo(Hgem * 23 * 0.23 / HTH * (massMeanC - outdoorC), 8)
    expect(only(lines, 'floor')).toBeCloseTo(Hgem * 17.6 / HTH * (massMeanC - outdoorC), 8)
    expect(only(lines, 'roof')).toBeCloseTo(Hgem * 12.8 / HTH * (massMeanC - outdoorC), 8)
    expect(only(lines, 'thermal-bridge', 'bridge-1')).toBeCloseTo(Hgem * 6.48 / HTH * (massMeanC - outdoorC), 8)
    // Eq. 344: outdoor terms reach the mass multiplied by Hgmqs / (Hgmqs − HTH).
    const factor = Hgmqs / (Hgmqs - HTH)
    expect(only(lines, 'opaque-absorbed-solar')).toBeCloseTo(factor * solar.opaqueSolarW, 8)
    expect(only(lines, 'bridge-absorbed-solar')).toBeCloseTo(factor * solar.bridgeSolarW, 8)
    expect(only(lines, 'opaque-cold-sky')).toBeCloseTo(-factor * solar.opaqueColdSkyW, 8)
    expect(only(lines, 'opaque-cold-sky')).toBeGreaterThan(0)
    // Eq. 210: 6 m² of south glazing at 1.35 W/(m²·K).
    expect(only(lines, 'window', 'bay-1')).toBeCloseTo(6 * 1.35 * (mean.surfaceC - outdoorC), 8)
    // Eqs. 347–350 and 361: 342 m² of inside surfaces, 190 m² heavy, 13 m² glazed.
    const radiantW = row.internalRadiativeW
    expect(only(lines, 'internal-gain-radiative-mass')).toBeCloseTo(radiantW * 190 / 342, 8)
    expect(only(lines, 'internal-gain-radiative-surface')).toBeCloseTo(radiantW * 152 / 342, 8)
    expect(only(lines, 'internal-gain-radiative-bay-loss')).toBeCloseTo(radiantW * 13 / 342 * 1.35 / 9.1, 8)
    // Eq. 255: dry air weighs 1.2 kg/m³ at 19 °C. Eq. 333: moist air holds 1006 + 1830 w J/(kg·K).
    const density = 1.2 * (273 + 19) / (273 + outdoorC)
    const airing = row.openingFlowM3PerHour * density / 3600 * (1006 + 1830 * row.outdoorHumidityKgPerKg)
    expect(only(lines, 'window-airing')).toBeCloseTo(airing * (mean.airC - outdoorC), 8)
    // Eq. 365: 165 kJ/(m²·K).
    expect(only(lines, 'mass-storage')).toBeCloseTo(capacityWhK(165) * (row.end.massC - before.end.massC), 8)
  })

  it('splits the heating of a winter hour into heat for the room and heat lost through the glazing', async () => {
    const { hours } = await simulate(study(electric()), { indicators: ['dh'], hours: [7], ledger: true })
    const lines = hours.comfortLedger, [row] = hours.comfort
    expect(row.usefulHeatingW).toBeGreaterThan(0)
    expect(only(lines, 'heating-system')).toBe(row.usefulHeatingW)
    // Eq. 372, AMB-040: 30% radiant panels, 17.55 W/K of glazing over 9.1 × 342 W/K.
    expect(only(lines, 'system-radiative-bay-loss')).toBeCloseTo(row.usefulHeatingW * 0.3 * 17.55 / (9.1 * 342), 8)
  })

  it.each(['hypotheses:opaque-sun', 'hypotheses:opaque-sun+bridge-sun',
    'hypotheses:opaque-sun+bridge-sun+air-density+tank-room', 'hypotheses:opaque-sun+bridge-sun+air-between-storeys'])('closes on the %s comparison', async profile => {
    const hours = Array.from({ length: 48 }, (_, i) => 4900 + i)
    const report = await simulate(withComfortProfile(study(electric()), profile), { indicators: ['dh'], hours, ledger: true })
    const residuals = report.hours.comfortLedger.filter(l => l.kind === 'residual')
    expect(residuals).toHaveLength(48)
    for (const { quantity } of residuals) expect(Math.abs(quantity)).toBeLessThan(1e-8)
  })

  // A declaration of flats is calculated as its mean flat. The calculation underneath can also take identical dwellings together.
  it('closes every hour for two dwellings of a collective building', () => {
    const plan = planOf(study(electric())).plan.dh.value
    const building = globalThis.structuredClone(plan.building), declarations = globalThis.structuredClone(plan.declarations)
    const { directJouleTank: { secondary }, ...input } = declarations
    delete input.directJouleHeatingInstallation
    const [zone] = building.zones, [group] = zone.groups
    zone.area = group.area
    zone.usage = UsageType.COLLECTIVE_HOUSING
    zone.dwellingInfo = createStandardCollectiveDwellingInfo(group.area, 2)
    group.surventilationTraversant = true
    for (const part of [input.system, input.system.extract, input.airInlets]) part.usage = 'COLLECTIVE_HOUSING'
    for (const value of Object.values(input)) if (value?.kind === 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER') value.usage = UsageType.COLLECTIVE_HOUSING
    const gross = new Float64Array(8760), residual = new Float64Array(8760).fill(NaN)
    simulateResidentialDhInstallation({
      ...input, building, weather: weatherFor(climate).dh,
      domesticHotWater: { ...secondary, kind: 'COLLECTIVE_IDENTICAL_NETWORKS_INSTANTANEOUS_JOULE',
        groupId: group.id, identicalNetworks: 2, storage: 'NONE' }
    }, { retainHourly: false, ledger: { selects: () => true, emit: ({ hour, kind, quantity }) => {
      if (kind === 'residual') residual[hour] = quantity
      else gross[hour] += Math.abs(quantity)
    } } })
    expect(residual.every((value, i) => Math.abs(value) <= 1e-6 * energyBalanceToleranceW(gross[i]))).toBe(true)
  }, 30000)

  it('leaves the result unchanged and keeps the two calculations apart', async () => {
    const model = study(exampleShading()), hours = [0, 4932]
    const options = { indicators: ['bbio', 'dh'], hours }
    const plain = await simulate(model, options)
    const both = await simulate(model, { ...options, ledger: true })
    const bbio = await simulate(model, { indicators: ['bbio'], hours, ledger: true })
    const { ledger, comfortLedger, ...observed } = both.hours
    expect(plain.hours).not.toHaveProperty('comfortLedger')
    expect(bbio.hours).not.toHaveProperty('comfortLedger')
    expect(ledger).toEqual(bbio.hours.ledger)
    expect(ledger.every(l => !('calculation' in l))).toBe(true)
    expect({ ...both, hours: { ...observed, ledger: [] } }).toEqual(plain)
    expect(new Set(comfortLedger.map(l => l.hour))).toEqual(new Set(hours))
    for (const line of comfortLedger) {
      expect(line).toMatchObject({ calculation: 'dh', subjectType: 'group', subjectId: both.hours.comfort[0].groupId })
      expect(line.citation).toBeTruthy()
    }
    const pooled = new Set(comfortLedger.filter(l => l.attribution === 'aggregate').map(l => l.component))
    expect([...pooled].sort()).toEqual(['bridge-absorbed-solar', 'opaque-absorbed-solar', 'opaque-cold-sky'])
  }, 30000)

  it('needs hours and an indicator that has a ledger', async () => {
    const model = study(electric())
    await expect(simulate(model, { indicators: ['dh'], ledger: true })).rejects.toThrow(/Select hours/)
    await expect(simulate(model, { indicators: ['dh'], hours: [], ledger: true })).rejects.toThrow(/Select hours/)
    await expect(simulate(model, { indicators: ['cep'], hours: [0], ledger: true })).rejects.toThrow(/bbio or dh/)
    const shell = compileBioclimatic(bioclimaticDeclaration(model), climate)
    const refused = await simulate(shell, { indicators: ['dh'], hours: [0], ledger: true })
    expect(refused.dh.status).toBe('unsupported')
    expect(refused.hours.comfortLedger).toEqual([])
    expect(() => simulateResidentialDhInstallation({}, { retainHourly: false, ledger: {} })).toThrow(/hooks/)
  })
})
