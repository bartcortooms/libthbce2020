import { describe, expect, it } from 'vitest'
import { loadClimate, teachingClimate, weatherFor } from '../dist/climate.js'
import { exampleHouse, exampleSystems } from '../dist/houses.js'
import { siteOf } from '../dist/house.js'
import { authorCompactResidential } from '../dist/method/authoring/compact-residential.js'
import { residentialAssumptionWarnings } from '../dist/method/authoring/residential-assumption-paths.js'
import { compileInstallationGraph, placeInstallationDh } from '../dist/method/composition/compose-residential.js'

const site = siteOf(exampleHouse('electric'))
const full = weatherFor(teachingClimate(site))

function declaration(system) {
  const house = exampleHouse(system)
  // The public compiler owns the humidity declaration separately.
  delete house.bbioHumidity
  return house
}

function authored(input, weather) {
  const result = authorCompactResidential(input, weather)
  if (result.status !== 'authored') throw new Error(JSON.stringify(result.reasons).slice(0, 800))
  return result.request
}

function refused(input, weather, path) {
  const result = authorCompactResidential(input, weather)
  expect(result.status).toBe('invalid')
  expect(result.reasons.map(reason => reason.inputPath)).toContain(path)
}

function placedDh({ installation, building }) {
  const zone = building.zones[0]
  const group = zone.groups[0]
  const stage = compileInstallationGraph(installation, {
    zoneId: zone.id, groupId: group.id, groupArea: group.area, groupVolume: group.volume,
    location: building.location,
    dwellingReferenceSurface: { partId: building.id, declaration: building.regulatoryReferenceSurface }
  })
  return placeInstallationDh(stage, installation.house.dh)
}

describe('compact house weather requirements', () => {
  it.each(exampleSystems)('assembles %s with either year alone', system => {
    const input = declaration(system)
    const both = authored(input, full)
    const onlyB = authored(input, { bbio: full.bbio })
    const onlyD = authored(input, { dh: full.dh })
    expect(onlyB.installation).toStrictEqual(both.installation)
    expect(placedDh(onlyD)).toStrictEqual(placedDh(both))
    expect(residentialAssumptionWarnings(onlyD)).toEqual(residentialAssumptionWarnings(both))
  })

  it('leaves the shared machine without a connected Th-C predecessor for a Th-D year alone', () => {
    const { installation } = authored(declaration('air-water'), { dh: full.dh })
    expect(installation.house).not.toHaveProperty('thc')
    const machine = installation.components.find(component => component.id === installation.services.HEATING)
    expect(machine.start).not.toHaveProperty('thc')
    expect(machine.start.dh.operatingWaterC).toBe(20)
  })

  it('uses the corrected Th-BC outdoor temperature even when no cold-water series was supplied', async () => {
    // Invented constant conditions. The declared altitude corrects the outdoor temperature to 10 °C.
    const csv = ['h,Te0,Teciel,we0,IDn,Idi,Gamma,Psi,Vent',
      ...Array.from({ length: 8760 }, (_, i) => i + ',10.5,2,6,0,0,0,0,3')].join('\n')
    const climate = await loadClimate({ location: site, thBC: { csv, source: 'Synthetic test', id: 'bc', bbioOnly: true } })
    const weather = weatherFor(climate)
    expect(weather.thc).toBeUndefined()
    expect(climate.hour('Th-BC', 0).outdoorC).toBe(10)

    const input = declaration('air-water')
    const tank = input.installation.tank
    tank.position = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 1 }
    tank.standingLossStatus = 'CERTIFIED'
    tank.standingLossCoefficient = 2
    function sensorLoss(weather) {
      const { installation } = authored(input, weather)
      const machine = installation.components.find(component => component.id === installation.services.HEATING)
      return machine.start.thc.connected.storage.tank.previousSensorLoss
    }
    // Four equal zones share UA = 2 W/K at initial water temperature 50 °C.
    expect(sensorLoss(weather)).toBeCloseTo((2 / 4) * (50 - 10), 8)
    // An actual Th-C year takes precedence over a distinct Bbio year for this checkpoint.
    expect(sensorLoss({ ...full, bbio: weather.bbio })).toBeCloseTo((2 / 4) * (50 - full.thc.data.getHour(0).temperature), 8)
  })

  it('rejects a mismatched or invalid selected year without switching to another one', () => {
    const input = declaration('air-water')
    refused(input, { ...full, thc: full.dh }, 'weather.thc')
    refused(input, { bbio: full.dh }, 'weather.bbio')
    const replace = changes => ({ bbio: { ...full.bbio, data: { ...full.bbio.data,
      getHour: i => full.bbio.data.getHour(i), ...changes } } })
    refused(input, replace({ location: { ...site, timeZone: 2 } }), 'weather.bbio.data.location')
    refused(input, replace({ getHour: () => ({ temperature: NaN }) }), 'weather.bbio.data.data[0].temperature')
    refused(input, replace({ getHour: () => { throw new Error('test failure') } }), 'weather.bbio.data.data[0].temperature')
  })

  it('does not access unused weather to assemble separate electric equipment', () => {
    const request = authored(declaration('electric'), { get thc() { throw new Error('unexpected weather read') } })
    expect(request.installation.services.HEATING).toBeDefined()
  })
})

describe('compact input diagnostics', () => {
  it('keeps caller assumptions visible, including warnings on unaddressed claims', () => {
    const input = declaration('air-water')
    const claim = { inputPath: 'installation.house.thc.initialCheckpoint', basis: 'CALLER_ASSUMPTION',
      description: 'Exercise provenance on an intentionally absent predecessor', source: 'Test' }
    input.assumptions = [claim]
    const result = authored(input, { dh: full.dh })
    expect(result.assumptions.at(-1)).toEqual(claim)
    expect(residentialAssumptionWarnings(result)).toContainEqual({ inputPath: claim.inputPath, reason: 'ADDRESSES_NOTHING' })
  })

  it.each([
    ['electric', 'thermostat', house => { house.thermostat = 21 }],
    ['electric', 'installation', house => { house.installation = null }],
    ['electric', 'installation.fuel', house => { house.installation.fuel = 'wood' }],
    ['electric', 'installation.emitter.setpoint', house => { house.installation.emitter.setpoint = 20 }],
    ['electric', 'installation.heatingGenerator.nominalPower', house => { house.installation.heatingGenerator.nominalPower = 5 }],
    ['electric', 'installation.domesticHotWater.mass', house => { house.installation.domesticHotWater.mass = 200 }],
    ['electric', 'assumptions[0]', house => { house.assumptions = [null] }],
    ['gas', 'scenario', house => { house.scenario = null }],
    ['gas', 'scenario.actualEquipment', house => { house.scenario.actualEquipment = null }],
    ['pellet', 'scenario.deviations[0]', house => { house.scenario.deviations = [null] }],
    ['pellet', 'scenario.actualEquipment.heating', house => { house.scenario.actualEquipment.heating = 'typo' }],
    ['electric', 'initial.heatingScenarioTail.selectors[2]', house => { house.initial.heatingScenarioTail.selectors[2] = 2 }],
    ['electric', 'initial.thC.airC', house => { house.initial.thC.airC = -51 }],
    ['electric', 'initial.bbioMassC', house => { house.initial.bbioMassC = NaN }],
    ['electric', 'initial.thDStartupSeeds[0].extra', house => { house.initial.thDStartupSeeds[0].extra = 0 }],
    ['double-flow', 'initial.thC.previousSupplyDensityKgPerM3', house => { house.initial.thC.previousSupplyDensityKgPerM3 = 0 }],
    ['air-water', 'initial.operatingWaterC', house => { house.initial.operatingWaterC = 101 }],
    ['air-water', 'installation.heatingProgramming.kind', house => { house.installation.heatingProgramming.kind = 'OTHER' }],
    ['electric', 'installation.heatingProgramming.exteriorBaseTemperature', house => {
      house.installation.heatingProgramming.exteriorBaseTemperature = 15
    }],
    ['electric', 'installation.heatingProgramming.setpoint', house => { house.installation.heatingProgramming.setpoint = 23 }]
  ])('refuses %s at %s', (system, path, change) => {
    const input = declaration(system)
    change(input)
    refused(input, full, path)
  })
})
