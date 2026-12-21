import { describe, expect, it } from 'vitest'
import { exampleHouse, exampleSystems } from '../dist/houses.js'

describe('classroom houses', () => {
  it('requires an explicit experiment even from JavaScript', () => {
    for (const invalid of [undefined, 'unknown', 'constructor', ['electric']]) {
      expect(() => exampleHouse(invalid)).toThrow(/Select one of/)
    }
    expect(new Set(exampleSystems.map(system => exampleHouse(system).id)).size).toBe(exampleSystems.length)
  })

  it.each(exampleSystems)('returns independent JSON declarations on the same site and shell for %s', system => {
    const house = exampleHouse(system)
    const baseline = exampleHouse('electric')
    const saved = JSON.parse(JSON.stringify(house))
    expect(house).toStrictEqual(saved)
    expect(house).not.toHaveProperty('weather')
    expect(house.site).toEqual(baseline.site)
    expect(house.geometry).toEqual(baseline.geometry)
    expect(house.envelope).toEqual(baseline.envelope)
    expect(house.scenario.actualEquipment.ventilation).toBe(house.ventilation.kind)
    expect(house.geometry.pressureHeightBand.band).toBe('BELOW_15_M')
    expect(house.bbioHumidity.kgPerKg).toBe(0.006)

    house.envelope.windowTypes.clear.uValue = 2
    house.initial.thDStartupSeeds[0].massC = 5
    house.installation.ecsEmitter.mixingShares.economic = 0
    expect(exampleHouse(system)).toStrictEqual(saved)
    expect(baseline.envelope.windowTypes.clear.uValue).toBe(1.35)
  })

  it('balances façade areas, junction lengths and cylinder temperature units', () => {
    const house = exampleHouse('electric')
    const { windows, bridges, wall } = house.envelope
    const { widthM, depthM, heightM, shabM2 } = house.geometry
    const gross = 2 * (widthM + depthM) * heightM
    const glass = windows.reduce((sum, window) => sum + window.areaM2, 0)
    expect(shabM2).toBe(76)
    expect(100 * glass / shabM2).toBeCloseTo(17.10526, 5)
    expect((gross - glass) * wall.uValue).toBeCloseTo(17.71, 8)
    expect(bridges.reduce((sum, bridge) => sum + bridge.lengthM * bridge.psiValue, 0)).toBeCloseTo(11.6, 8)
    expect(house.installation.domesticHotWater.tank.maximumTemperature - 273.15).toBeCloseTo(90, 8)
  })

  it('isolates the PV field and heat-recovery system from the common electric installation', () => {
    const ordinary = exampleHouse('electric')
    const pv = exampleHouse('electric-pv')
    const recovery = exampleHouse('double-flow')
    expect(ordinary.photovoltaic).toBeUndefined()
    expect(pv.installation).toEqual(ordinary.installation)
    expect(pv.initial).toEqual(ordinary.initial)
    expect(pv.ventilation).toEqual(ordinary.ventilation)
    expect(1000 * pv.photovoltaic.peakPowerKwp / pv.photovoltaic.moduleCount).toBe(400)
    expect(recovery.installation).toEqual(ordinary.installation)
    expect(recovery.ventilation.supply.baseFlowM3PerHour).toBe(ordinary.ventilation.extract.baseFlowM3PerHour)
    expect(recovery.ventilation.inlets).toBe('NONE')
    expect(recovery.initial.thC.previousSupplyDensityKgPerM3).toBeGreaterThan(0)
    for (const seed of recovery.initial.thDStartupSeeds) expect(seed.previousSupplyDensityKgPerM3).toBeGreaterThan(0)
    recovery.ventilation.supply.ducts.area = 5
    expect(recovery.ventilation.extract.ducts.area).toBe(0)
  })

  it('distinguishes a split and separate water heater from the shared compressor', () => {
    const split = exampleHouse('air-air')
    const shared = exampleHouse('air-water').installation
    expect(split.installation.emitter.servedAreasM2).toEqual([split.geometry.shabM2])
    expect(split.installation.heatPump.cooling.nominalCoolingPowerW).toBe(3000)
    expect(split.installation.domesticHotWater.generator.upstreamSource).toBe('EXTERIOR_AIR')
    expect(shared.hp.ecs.service).toBe('ECS')
    expect(shared.hp.heating.compressor.emitterTypology).toBe(2)
    expect(shared.tank.connection).toBe('LOWER_INDIRECT_CHARGE_EXCHANGER')
  })

  it('preserves the same design temperatures and losses on both radiator circuits', () => {
    const boiler = exampleHouse('gas')
    const gas = boiler.installation.gasHeatingInstallation
    const pump = exampleHouse('air-water').installation
    expect(gas.hydraulic.network).toEqual(pump.hydraulic.network)
    for (const { hydraulic, generationControl } of [gas, pump]) {
      expect(hydraulic.temperatureControl.designReturnC + hydraulic.nominalEmitterDropK / 2)
        .toBe(generationControl.distributionMaximumC)
    }
    const { thC, thD } = boiler.initial.gasHeating
    expect(thC.checkpoint.boiler.generatorId).toBe(gas.generator.generatorId)
    expect(thD.checkpoint.hydraulic.groupId).toBe(boiler.id + '-part-group')
    thC.checkpoint.boiler.suppliedEnergy = 50
    expect(thD.checkpoint.boiler.suppliedEnergy).toBe(0)
  })

  it('covers the pellet house once and starts its three generators independently in each mode', () => {
    const house = exampleHouse('pellet')
    const { emitter, generators } = house.installation.pelletHeatingInstallation
    expect(emitter.rooms.reduce((sum, room) => sum + room.areaM2, 0)).toBe(house.geometry.shabM2)
    expect(emitter.rooms.filter(room => room.use === 'NIGHT')).toHaveLength(3)
    for (const key of ['stove', 'electricB', 'electricBath']) {
      const owner = generators[key]
      expect(owner.groupId).toBe(house.id + '-part-group')
      expect(emitter[key].generatorId).toBe(owner.generatorId)
      const { thC, thD } = house.initial.pelletHeating
      expect(thC.checkpoint[key].generatorId).toBe(owner.generatorId)
      expect(thD.checkpoint[key].generationId).toBe(owner.generationId)
      thC.checkpoint[key].remainingEnergy = 20
      expect(thD.checkpoint[key].remainingEnergy).toBe(0)
    }
    const served = [...emitter.electricB.rooms, ...emitter.electricBath.rooms]
    expect(served.map(room => room.roomId).sort())
      .toEqual(emitter.rooms.filter(room => room.part !== 'A').map(room => room.roomId).sort())
  })
})
