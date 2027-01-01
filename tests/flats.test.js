import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, declaration, exampleCombi, exampleGroundCooling, exampleHouse, exampleLogs, exampleSolarWater,
  simulate, siteOf, teachingClimate, withComfortProfile
} from 'libthbce2020'
import { planOf } from '../dist/study.js'
import { weatherFor } from '../dist/climate.js'
import { UsageType } from '../dist/method/core/building/types.js'
import { prepareDhMiEcsDemand } from '../dist/method/core/thermal-model/dh-ecs-demand.js'
import { getResidentialDhWaterDraw } from '../dist/method/core/thermal-model/dh-domestic-hot-water.js'
import { commonPartsLight } from '../dist/method/core/common-parts-light.js'
import { simulateResidentialDhInstallation } from '../dist/method/simulation/annual-dh.js'
import { loadFast } from '../fast/index.js'
import { flatsOf, resize } from './flats-fixture.js'

const climate = teachingClimate(siteOf(exampleHouse('electric')))
const declared = house => declaration(compile(house, climate))
const electric = () => declared(exampleHouse('electric'))
const run = (study, ...indicators) => simulate(compileDeclaration(study, climate), indicators.length === 0 ? {} : { indicators })
const component = (study, kind) => study.installation.components.find(item => item.kind === kind)
const year = Array.from({ length: 8760 }, (_, i) => i)

describe('hot water of a flat', () => {
  const tapsOf = (usage, groupArea) => prepareDhMiEcsDemand({
    kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER', emitterId: 'e', groupId: 'g', generationId: 'w', secondaryNetworkId: 'n', usage, groupArea,
    servedAreaShare: 1, servedDwellingCount: 1, mixingShares: { ordinary: 1, economic: 0, timed: 0 }, applianceClass: 'STANDARD_OR_OTHER', greywaterRecovery: 'NONE'
  })
  const flat = area => tapsOf(UsageType.COLLECTIVE_HOUSING, area)
  const litres = emitter => year.reduce((sum, i) => sum + emitter.evaluate({
    groupId: 'g', emitterId: 'e', endHour: i + 1, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: i + 1, temperature: 10 }
  }).mixedWater40Litres, 0)

  it('follows Eqs. 1687 to 1690 with the area of the flat', () => {
    // 9 m²: one adult, 40 · 9 = 360 L a week. 15 m²: 1.75 − 0.01875 · 35 adults, 600 L. 60 m²: 0.035 · 60 = 2.1, so 1.75 + 0.3 · 0.35, at most 392 L each.
    expect(flat(9).nominalWeeklyMixed40Litres).toBeCloseTo(360, 10)
    expect(flat(15).equivalentAdults).toBeCloseTo(1.09375, 12)
    expect(flat(15).nominalWeeklyMixed40Litres).toBeCloseTo(392 * 1.09375, 10)
    expect(flat(60).equivalentAdults).toBeCloseTo(1.855, 12)
    expect(flat(60).nominalWeeklyMixed40Litres).toBeCloseTo(727.16, 10)
  })

  it('adds the weeks of homes with different taps, and shares them out (Eq. 1693)', () => {
    const outlets = [{ homes: 1, areaShare: 0.4, mixingShares: { ordinary: 0, economic: 1, timed: 0 }, applianceClass: 'SHOWERS_ONLY' },
      { homes: 2, areaShare: 0.6, mixingShares: { ordinary: 1, economic: 0, timed: 0 }, applianceClass: 'LARGE_BATH' }]
    const mean = changes => prepareDhMiEcsDemand({ kind: 'MEAN_HOME_ECS_EMITTER', emitterId: 'e', groupId: 'g', generationId: 'w', secondaryNetworkId: 'n', usage: UsageType.COLLECTIVE_HOUSING, groupArea: 50,
      servedAreaShare: 1, servedDwellingCount: 1, greywaterRecovery: 'NONE', outlets, ...changes })
    // 150 m²: one flat of 60 m² has 1.855 adults and two of 45 m² have 1.75 − 0.01875 · 5 = 1.65625 each, all at the most of 392 L.
    // Thermostatic taps take 5 % off, showers alone 0.8 · 0.05, and a large bath adds 0.8 · 0.025.
    const first = 1.855 * 392 * 0.95 * 0.96, others = 2 * 1.65625 * 392 * 1.02
    expect(mean().correctedWeeklyMixed40Litres).toBeCloseTo((first + others) / 3, 9)
    expect(mean().equivalentAdults).toBeCloseTo((1.855 + 2 * 1.65625) / 3, 12)
    const alike = mean({ groupArea: 60, outlets: [1, 2].map(homes => ({ ...outlets[1], homes, areaShare: homes / 3, applianceClass: 'STANDARD_OR_OTHER' })) })
    expect(alike.correctedWeeklyMixed40Litres).toBeCloseTo(flat(60).correctedWeeklyMixed40Litres, 9)
    // Two flats of 75 m² where the taps count three: the same emitters, so the same water for the building, shared by two (Eqs. 1687–1691).
    expect(mean({ groupArea: 75, groupHomes: 2 }).correctedWeeklyMixed40Litres).toBeCloseTo((first + others) / 2, 9)
    expect(() => mean({ groupHomes: 0 })).toThrow()
    for (const wrong of [[], [outlets[0]], [{ ...outlets[0], homes: 0 }, outlets[1]]]) expect(() => mean({ outlets: wrong })).toThrow()
  })

  it('draws the weeks and hours of sheet LC', () => {
    // A weekday has 0.143 of the week and a day of the weekend too: 1.001 in all. 26 weeks at 1.05, 25 at 0.95, one at 0, and 31 December at 1.05, as the first week of January (AMB-315).
    expect(litres(flat(60)) / 727.16).toBeCloseTo((26 * 1.05 + 25 * 0.95) * 1.001 + 0.143 * 1.05, 6)
    const drawn = usage => year.filter(i => getResidentialDhWaterDraw(i, 10, usage)).length
    // Eight hours a day instead of seven, on 358 days.
    expect(drawn(UsageType.COLLECTIVE_HOUSING)).toBe(8 * 358)
    expect(drawn(UsageType.SINGLE_FAMILY_HOUSE)).toBe(7 * 358)
    const emitter = flat(60)
    for (const i of year) {
      const { energyDemand } = emitter.evaluate({ groupId: 'g', emitterId: 'e', endHour: i + 1, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: i + 1, temperature: 10 } })
      if (energyDemand > 0 !== getResidentialDhWaterDraw(i, 10, UsageType.COLLECTIVE_HOUSING)) throw new Error('hour ' + i)
    }
  })
})

describe('light of halls and stairs', () => {
  it('is 2.19 W per m² times the movement of sheet LC', () => {
    // 1.45 hours at full movement on a weekday and 1.5 on Saturday and Sunday: 10.25 a week, in 51 weeks, and 1.45 on 31 December.
    const wattHours = year.reduce((sum, i) => sum + commonPartsLight(100, i), 0)
    expect(wattHours).toBeCloseTo(100 * 2.19 * (51 * 10.25 + 1.45), 6)
    // Monday 1 January from 7 to 8, legal time.
    expect(commonPartsLight(100, 6)).toBeCloseTo(100 * 2.19 * 0.3, 10)
  })

  it('is part of the lighting of flats and never of a house', async () => {
    const { finalEnergy, flats } = await run(flatsOf(electric(), 4), 'finalEnergy')
    const { annual } = finalEnergy.detail, house = (await run(electric(), 'finalEnergy')).finalEnergy.detail.annual
    expect(flats).toBe(4)
    expect(annual.commonParts.lightingWh).toBeCloseTo(76 * 2.19 * 524.2, 6)
    expect(annual.electricity.consumed.lighting - annual.commonParts.lightingWh).toBeCloseTo(house.electricity.consumed.lighting, 6)
    expect(house).not.toHaveProperty('commonParts')
    for (const [study, use] of [[flatsOf(electric(), 1), 'NONE'], [electric(), 'HALLS_AND_STAIRS']]) {
      study.installation.house.thc.installedUses.commonAreaLighting = use
      const refused = await run(study, 'finalEnergy')
      expect(refused.finalEnergy.reasons[0].inputPaths).toEqual(['installedUses.commonAreaLighting'])
    }
  })
})

describe('equal flats and one flat', () => {
  // The calculation in Rust, written from the specification alone, has the DH and the Cep of flats with this equipment (docs/fast.md).
  const inRust = new Set(['electric heaters and a tank', 'balanced ventilation', 'an air unit and a heat pump water heater'])
  it.each([
    ['electric heaters and a tank', () => exampleHouse('electric')], ['balanced ventilation', () => exampleHouse('double-flow')],
    ['an air unit and a heat pump water heater', () => exampleHouse('air-air')], ['a combi boiler', exampleCombi],
    ['a ground source heat pump that cools', exampleGroundCooling]
  ])('have the same results per m², with %s', async (name, example) => {
    const study = declared(example()), one = await run(flatsOf(study, 1)), three = await run(flatsOf(study, 3))
    for (const key of ['bbio', 'dh', 'cep', 'cepNr']) {
      expect(one[key].status, key).toBe('computed')
      expect(three[key].value / one[key].value, key).toBeCloseTo(1, 9)
    }
    expect(three.flats).toBe(3)
    if (!inRust.has(name)) return
    const { dh, cep, cepNr } = (await loadFast()).cep(compileDeclaration(flatsOf(study, 3), climate))
    expect(dh).toBeCloseTo(three.dh.value, 3)
    // With the air unit, 1e-10 more or less in the U-value of the walls moves the Cep of the library by 1.8 kWh/m²: the cooling season begins days apart.
    if (name.startsWith('an air unit')) return
    for (const [found, { value }] of [[cep, three.cep], [cepNr, three.cepNr]]) expect(found).toBeCloseTo(value, 2)
  }, 60000)

  it('agree with a calculation of the whole building at once', async () => {
    // Th-D can also take several flats with instantaneous electric water heating as they are. Here every flow and network is written for all three.
    const study = flatsOf(electric(), 3), tank = component(study, 'DIRECT_JOULE_TANK_HOT_WATER'), { emitter, generator, secondary } = tank.system
    const { storageAssemblyId, networkId, kind, ...network } = secondary
    void [storageAssemblyId, networkId, kind]
    const water = { ...network, kind: 'SINGLE_DWELLING_INSTANTANEOUS_JOULE', storage: 'NONE' }
    study.installation.components[study.installation.components.indexOf(tank)] = {
      id: tank.id, kind: 'INSTANTANEOUS_JOULE_HOT_WATER', generator, emitter, declaration: water, start: {}
    }
    for (const equipment of [study.actualEquipment, study.scenario.equipment]) equipment.domesticHotWater = 'INSTANTANEOUS_JOULE'
    const mean = await run(study, 'dh')
    expect(mean.dh.status).toBe('computed')

    const { plan } = planOf(compileDeclaration(study, climate)), whole = globalThis.structuredClone(plan.dh.value.declarations)
    const { extract } = whole.system
    for (const key of ['baseFlow', 'peakFlow']) extract[key] *= 3
    extract.ducts.area *= 3
    whole.airInlets.module *= 3
    whole.inertia.area *= 3
    const { degreeHours } = simulateResidentialDhInstallation({ ...whole, building: plan.getBuilding(), weather: weatherFor(climate).dh,
      domesticHotWater: { ...water, kind: 'COLLECTIVE_IDENTICAL_NETWORKS_INSTANTANEOUS_JOULE', identicalNetworks: 3 } })
    expect(degreeHours / mean.dh.value).toBeCloseTo(1, 9)
  }, 60000)
})

describe('a flat beside a house', () => {
  it('differs only by the timetable of the taps and the halls where the text says the same of both', async () => {
    // Under 10 m² both have one adult. All floor area belongs to the flat, the windows are fixed, and there are no ducts, hot-water pipes or stairs that matter.
    const house = electric(), [zone] = house.building.zones, tank = component(house, 'DIRECT_JOULE_TANK_HOT_WATER').system
    resize(house, 8 / 76)
    zone.dwellingInfo.averageDwellingArea = zone.groups[0].area
    tank.emitter.groupArea = zone.groups[0].area
    tank.secondary.heatedPipeLength = 0
    for (const bay of house.building.envelope.windows) bay.aouvMaxFraction = 0
    house.installation.house.dh.bayOpenings = 'NONE'
    house.installation.house.thc.bayOpenings = 'NONE'
    house.installation.house.thc.initialCheckpoint.state.openingStates = []
    house.installation.house.dh.inertia.area = zone.groups[0].area
    Object.assign(component(house, 'FIXED_SINGLE_FLOW_VENTILATION').system.extract.ducts, { area: 0, heatedVolumeLeakageFraction: 0 })
    const flat = flatsOf(house, 1)
    Object.assign(flat.building.zones[0].dwellingInfo, { dwellingAreaFraction: 1, averageDwellingArea: zone.groups[0].area })
    const [a, b] = [await run(house, 'dh', 'finalEnergy'), await run(flat, 'dh', 'finalEnergy')]
    const [used, other] = [a, b].map(report => report.finalEnergy.detail.annual)
    // The loss of the tank into the room follows the hour of the draw a little.
    expect(b.dh.value / a.dh.value).toBeCloseTo(1, 3)
    expect(other.electricity.consumed.heating / used.electricity.consumed.heating).toBeCloseTo(1, 4)
    expect(other.electricity.consumed.ventilationAuxiliary).toBe(used.electricity.consumed.ventilationAuxiliary)
    expect(other.electricity.consumed.lighting - other.commonParts.lightingWh).toBeCloseTo(used.electricity.consumed.lighting, 6)
  }, 60000)
})

describe('what a flat cannot have yet', () => {
  it.each([['a log stove', exampleLogs, /houses/], ['a solar water heater', exampleSolarWater, /solar water heater for flats/]])('refuses %s', async (_, example, message) => {
    const { dh, cep } = await run(flatsOf(declared(example()), 2), 'dh', 'cep')
    for (const { status, reasons } of [dh, cep]) {
      expect(status).toBe('unsupported')
      expect(reasons[0].message).toMatch(message)
    }
  })

  it('refuses equipment with the usage of a house', async () => {
    const study = flatsOf(electric(), 2)
    component(study, 'DIRECT_JOULE_TANK_HOT_WATER').system.emitter.usage = UsageType.SINGLE_FAMILY_HOUSE
    const { dh } = await run(study, 'dh')
    expect(dh.reasons[0].inputPaths[0]).toMatch(/system\.emitter\.usage$/)
  })
})

describe('sun on the walls of flats in summer', () => {
  it('compares the winter factor all year with the published summer factor (Eqs. 291 and 292)', async () => {
    const withFactors = sfE => {
      const study = flatsOf(electric(), 3)
      for (const surface of [...study.building.envelope.walls, ...study.building.envelope.roofs]) {
        delete surface.opaqueSolar.colorClass
        Object.assign(surface.opaqueSolar, { factorSource: 'DECLARED', sfC: 0.01, sfE })
      }
      return compileDeclaration(study, climate)
    }
    const dh = async study => (await simulate(study, { indicators: ['dh'] })).dh
    const profile = 'hypotheses:opaque-sun', study = withFactors(0.02)
    const [published, winter, equal] = [await dh(study), await dh(withComfortProfile(study, profile)), await dh(withFactors(0.01))]
    expect(winter.detail.calculationBasis).toMatchObject({ kind: 'OWN_HYPOTHESES', profile })
    expect(winter.value).toBeCloseTo(equal.value, 9)
    expect(published.value).toBeGreaterThan(winter.value)
    const every = await dh(withComfortProfile(study, profile + '+bridge-sun+tank-room'))
    expect(every).toMatchObject({ status: 'execution_error' })
  }, 60000)
})
