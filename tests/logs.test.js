import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, declaration, exampleHouse, exampleLogs, examplePitched, indicators, simulate, siteOf, teachingClimate, tryCompile
} from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleLogs()))
const owner = (input, service) => input.installation.components.find(c => c.id === input.installation.services[service])
const path = 'installation.manualLogHeatingInstallation'

function twoCircuits() {
  const house = exampleLogs()
  const { emitter, generators } = house.installation.manualLogHeatingInstallation
  const principal = emitter.electricOwnership.electricAB
  const electric = generators.electricAB
  const { thC, thD } = house.initial.manualLogHeating
  delete generators.electricAB
  delete thC.electricAB
  delete thD.electricAB
  emitter.electricOwnership = { kind: 'DISTINCT_AB' }
  for (const part of ['A', 'B']) {
    const key = 'electric' + part
    const source = 'Independent panels serving part ' + part
    const ids = { generatorId: key, generationId: key + '-generation' }
    const selected = emitter.rooms.filter(room => room.part === part)
    for (const room of selected) room.principalEmitter = part + '_ELECTRIC'
    emitter.electricOwnership[key] = { ...principal, ...ids, source, emitterId: key + '-panels',
      rooms: selected.map(({ roomId, areaM2, source }) => ({ roomId, areaM2, source })) }
    generators[key] = { ...electric, ...ids, nominalPower: part === 'A' ? 2000 : 2400 }
    for (const start of [thC, thD]) start[key] = { ...ids, remainingEnergy: 0, undersizedHours: 0 }
  }
  return house
}

describe('manual log stove with principal electric panels', () => {
  it('keeps the existing envelope and tank and binds each mode to its own real heating state', () => {
    const house = exampleLogs()
    const { thC, thD } = house.initial.manualLogHeating
    thC.stove.remainingEnergy = 35
    thC.electricAB.remainingEnergy = 45
    thD.electricBath.remainingEnergy = 12
    const model = compile(JSON.parse(JSON.stringify(house)), climate)
    const expanded = declaration(model)
    const heating = owner(expanded, 'HEATING')
    const electric = exampleHouse('electric')
    expect(house.envelope).toEqual(electric.envelope)
    expect(house.installation.domesticHotWater).toEqual(electric.installation.domesticHotWater)
    expect(owner(expanded, 'DOMESTIC_HOT_WATER').kind).toBe('DIRECT_JOULE_TANK_HOT_WATER')
    expect(heating.kind).toBe('MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL')
    expect(heating.installation).toEqual(house.installation.manualLogHeatingInstallation)
    expect(heating.start.thc.manualLogHeating).toEqual(thC)
    expect(heating.start.dh).toEqual(thD)
    expect(heating.start.thc.carry.remainingEnergy).toBe(35)
    expect(heating.start.thc.carry.generatorId).toBe(thC.stove.generatorId)
    expect(heating.start.dh.stove.remainingEnergy).toBe(0)
    expect(exampleLogs().initial.manualLogHeating.thC.stove.remainingEnergy).toBe(0)
    expect(expanded.scenario.equipment.heating).toBe('MANUAL_LOG_PRINCIPAL_ELECTRIC')
    expect(expanded.scenario.deviations).toEqual([])
    expect(model.provenance.referenceEquipment).toContain('installation.domesticHotWater.tank')
    expect(expanded.assumptions.find(a => a.inputPath.endsWith('.generators.electricBath')).componentId)
      .toBe(thC.electricBath.generatorId)
    for (const study of [model, compileDeclaration(expanded, climate)]) {
      for (const mode of ['bbio', 'dh', 'thc']) expect(study.preflight[mode].status).toBe('ready')
    }
  })

  it('retains separate A and B circuits alongside PV, including a real reference equipment difference', () => {
    const house = twoCircuits()
    house.photovoltaic = exampleHouse('electric-pv').photovoltaic
    house.scenario.actualEquipment.heating = 'DIRECT_JOULE'
    expect(tryCompile(house, climate).issues.map(item => item.path)).toContain('scenario.deviations')
    house.scenario.deviations = [{ service: 'heating', reason: 'Evaluate adding the stove and two separate panel circuits.' }]
    const model = compile(house, climate)
    const expanded = declaration(model)
    const heating = owner(expanded, 'HEATING')
    expect(model.preflight.thc.status).toBe('ready')
    expect(model.preflight.dh.status).toBe('ready')
    expect(expanded.scenario.deviations).toEqual(house.scenario.deviations)
    expect(expanded.actualEquipment.heating).toBe('DIRECT_JOULE')
    expect(owner(expanded, 'LOCAL_PRODUCTION').kind).toBe('BUILDING_PHOTOVOLTAIC')
    expect(heating.installation.generators).not.toHaveProperty('electricAB')
    expect(heating.installation.generators.electricA.nominalPower).toBe(2000)
    expect(heating.installation.generators.electricB.nominalPower).toBe(2400)
    expect(heating.start.thc.manualLogHeating.electricA.generatorId).toBe('electricA')
    expect(heating.start.dh.electricB.generatorId).toBe('electricB')
  })

  it('matches the heated floors by name and useful area even when the room inventory is reversed', () => {
    const { id, installation, initial, scenario } = exampleLogs()
    const drawing = { ...examplePitched(), id, installation, initial, scenario }
    const { emitter } = installation.manualLogHeatingInstallation
    // Downstairs has 26 m² living, 10 m² bedroom and 2 m² WC. Upstairs has two 16 m² bedrooms and the bath.
    const upstairs = ['bedroom-2', 'bedroom-3', 'bath']
    emitter.levelInventory = drawing.regulatorySurface.levels.map(({ levelId, shabM2, source }) =>
      ({ levelId, areaM2: shabM2, source })).reverse()
    for (const room of emitter.rooms) {
      if (upstairs.includes(room.roomId)) room.levelId = 'upper'
      if (room.roomId === 'living') room.areaM2 = 26
      if (room.levelId === 'upper' && room.part === 'B') room.areaM2 = 16
      room.source = 'Invented pitched plan, ' + room.areaM2 + ' m² on ' + room.levelId
    }
    for (const door of emitter.connections) {
      if (upstairs.includes(door.secondRoomId)) door.source = 'Open stair from living room to the upper landing and a door into the room.'
    }
    for (const circuit of [emitter.electricOwnership.electricAB, emitter.electricBath]) {
      circuit.rooms = circuit.rooms.map(({ roomId }) => {
        const { areaM2, source } = emitter.rooms.find(r => r.roomId === roomId)
        return { roomId, areaM2, source }
      })
    }
    const model = compile(drawing, climate)
    expect(model.preflight.thc.status).toBe('ready')
    expect(model.preflight.dh.status).toBe('ready')
    const levels = drawing.regulatorySurface.levels
    levels[0].shabM2 = 37
    levels[1].shabM2 = 39
    expect(tryCompile(drawing, climate).issues.map(item => item.path)).toContain(path + '.emitter.levelInventory')
  })

  it.each([
    ['no room thermostat', (_, h) => { h.emitter.electricOwnership.electricAB.temperatureRegulation = 'MANUAL' }, path],
    ['no door connection', (_, h) => { h.emitter.connections[0].kind = 'NON_OPENABLE_BARRIER' }, path],
    ['missing room', (_, h) => { h.emitter.rooms.pop() }, path],
    ['pellet product', (_, h) => { h.generators.stove.fuel = 'WOOD_PELLETS' }, path + '.generators.stove'],
    ['missing rating', (_, h) => { delete h.generators.stove.nominalPowerKW }, path + '.generators.stove.nominalPowerKW'],
    ['wrong group', (_, h) => { h.emitter.groupAreaM2 = 80 }, path],
    ['floor heating', (_, h) => { h.emitter.electricBath.spatialClass = 'A' }, path + '.emitter.electricBath'],
    ['crossed mode', h => { h.initial.manualLogHeating.thC.mode = 'TH_D' }, 'initial.manualLogHeating.thC'],
    ['missing bathroom start', h => { delete h.initial.manualLogHeating.thD.electricBath }, 'initial.manualLogHeating.thD'],
    ['competing start', h => { h.initial.manualLogHeating.stove = {} }, 'initial.manualLogHeating.stove'],
    ['instantaneous water', h => { h.installation.domesticHotWater.kind = 'INSTANTANEOUS' }, 'installation.domesticHotWater.kind'],
    ['second heater', h => { h.installation.heatingGenerator = {} }, 'installation.heatingGenerator'],
    ['cooling', h => { h.installation.cooling = {} }, 'installation.cooling'],
    ['ceiling fan', h => { h.ceilingFan = {} }, 'ceilingFan'],
    ['unused level binding', h => { h.installation.levelBindings = {} }, 'installation.levelBindings']
  ])('refuses %s at the responsible declaration', (_, edit, inputPath) => {
    const house = exampleLogs()
    edit(house, house.installation.manualLogHeatingInstallation)
    const result = tryCompile(house, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(issue => issue.path)).toContain(inputPath)
  })

  it('accounts for the stove and both panel circuits independently each month and for the year', async () => {
    const report = await simulate(compile(exampleLogs(), climate))
    for (const indicator of indicators) expect(report[indicator].status).toBe('computed')
    expect(report.assumptionWarnings).toHaveLength(0)
    const { annual, monthly, woodKWh, electricityKWh } = report.finalEnergy.detail
    expect(woodKWh).toBeGreaterThan(0)
    expect(electricityKWh).toBeGreaterThan(0)
    expect(report.finalEnergy.value).toBeCloseTo(electricityKWh + woodKWh, 8)
    expect(report.cep.value - report.cepNr.value).toBeCloseTo(woodKWh / 76, 8)
    expect(monthly).toHaveLength(12)
    for (const period of [...monthly, annual]) {
      const { stove, electricAB, electricBath } = period.manualLogHeating
      const demand = period.heatingNeed.emitterRequestWh
      // Annexe III §8.2.4.2.1. A = 34, B = 36, bathroom = 6 m².
      expect(stove.freshDemand).toBeCloseTo(demand * (0.5 * 34 + 0.25 * 36) / 76, 5)
      expect(electricAB.freshDemand).toBeCloseTo(demand * (0.5 * 34 + 0.75 * 36) / 76, 5)
      expect(electricBath.freshDemand).toBeCloseTo(demand * 6 / 76, 5)
      for (const circuit of [stove, electricAB, electricBath]) {
        expect(circuit.freshDemand + circuit.openingRemainder).toBeCloseTo(circuit.suppliedEnergy + circuit.closingRemainder, 5)
      }
      // §8.22 and the explicit kW conversion for Eq. 1228. No second room gain.
      expect(stove.woodEnergy).toBeCloseTo(stove.suppliedEnergy / 0.78, 5)
      expect(stove.auxiliaryEnergy).toBeCloseTo(stove.suppliedEnergy * 18 / 4500, 6)
      expect(stove.componentAmbientEnergy).toBe(0)
      expect(period.wood.totalImported).toBeCloseTo(stove.woodEnergy, 6)
      expect(period.electricity.consumed.heating).toBeCloseTo(
        stove.auxiliaryEnergy + electricAB.suppliedEnergy + electricBath.suppliedEnergy, 5)
    }
  }, 90000)
})
