import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declaration, exampleFloorCooling, exampleGroundSource, exampleHouse, HouseInputError, simulate, siteOf, teachingClimate
} from 'libthbce2020'
import { requireGroundPump } from '../dist/method/composition/ground-pump-declaration.js'

const total = (rows, value) => rows.reduce((sum, row) => sum + value(row), 0)
async function run (house, indicators = ['finalEnergy'], study = compile(house, teachingClimate(siteOf(house)))) {
  const report = await simulate(study, { hours: 'all', indicators })
  for (const key of indicators) expect(report[key].status, `${key} ${report[key].reasons?.[0]?.message}`).toBe('computed')
  return { report, rows: report.hours.energy }
}
const ground = house => house.installation.hp.groundSource

/** The heated floor of another example, on the ground and without its cooler. */
function onFloor () {
  const house = exampleFloorCooling()
  delete house.installation.cooling
  house.scenario.actualEquipment.cooling = 'NONE'
  const { hp } = exampleGroundSource().installation
  return { ...house, id: 'ground-floor', installation: { ...house.installation, kind: 'SHARED_GROUND_WATER_HP_UNDERFLOOR_INDIRECT_TANK',
    hp: { ...hp, heating: { ...hp.heating, compressor: { kind: 'ON_OFF', emitterTypology: 1 } } } } }
}
/** Refrigerant pipes in the soil. Nothing is known of the machine but its power. */
function inSoil () {
  const house = exampleGroundSource(), { hp } = house.installation
  hp.groundSource = { kind: 'REFRIGERANT_PIPES_IN_GROUND', minimumGroundC: 4, maximumGroundC: 16, coldestMonth: 2, thermalResistanceMKPerW: 0.2, totalLengthM: 200, source: 'test' }
  hp.heating.performance = { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1600 }
  hp.ecs.performance = { kind: 'DECLARED_COP', declaredCopPivot: 3, absorbedPowerPivotW: 1500 }
  return house
}

/**
 * Heat out of the machine is its electricity plus the heat from the ground, in every hour. The electronics take 2 % of the
 * power at the reference point and give no heat (the default of the method). Hot water carries that for its own time in the
 * heating season, and for the whole hour outside it.
 */
function checkBalance (rows, { heating, ecs }, pivotW) {
  expect([heating.idleRatio.status, ecs.service]).toEqual(['SOURCE_DEFAULT', 'ECS'])
  const electronicsW = 0.02 * pivotW
  let worst = 0
  for (const { airWater: hp, storage, groundSource, electricityWh, heatingAuthorized } of rows) {
    const heat = hp.suppliedWh + storage.baseChargeWh
    const hotWater = electricityWh.ecs - groundSource.pumpEcsWh - electronicsW * (heatingAuthorized ? hp.ecsRuntimeFraction : 1)
    worst = Math.max(worst, Math.abs(hp.compressorWh + hp.cyclingWh + hotWater - groundSource.heatIntoGroundWh - heat))
    expect(groundSource.heatIntoGroundWh).toBeLessThanOrEqual(0)
  }
  expect(worst).toBeLessThan(1e-6)
}

describe('a ground-source heat pump for heating and hot water', () => {
  it('follows the ground, the heat of the hour before and the pump through the year', async () => {
    const house = exampleGroundSource()
    const { rows } = await run(house)
    expect(rows).toHaveLength(8760)
    checkBalance(rows, house.installation.hp, 1100)
    // By hand from Eqs. 1408–1410, 1440 and 1444: 11 ± 1 °C, coldest in February, 0.1 K·m/W over 100 m, 5 K across the machine, 50 W.
    let before = 0
    for (const { groundSource: source, month, airWater: hp, storage } of rows) {
      const groundC = 11 - Math.cos(2 * Math.PI * (month - 2) / 12)
      const fluidC = groundC + before * 0.1 / 100
      expect(source.groundC).toBeCloseTo(groundC, 9)
      expect(source.fluidC).toBeCloseTo(fluidC, 9)
      expect(source.sourceC).toBeCloseTo(before === 0 ? fluidC : fluidC - 2.5, 9)
      const runs = hp.suppliedWh > 0 || storage.baseChargeWh > 0
      expect(source.pumpHeatingWh + source.pumpEcsWh).toBeCloseTo(runs ? 50 : 0, 9)
      if (hp.suppliedWh === 0) expect(source.pumpHeatingWh).toBeCloseTo(0, 9)
      before = source.heatIntoGroundWh
    }
    expect(rows.some(row => row.groundSource.fluidC < row.groundSource.groundC - 3)).toBe(true)
  }, 60000)

  it('reads the performance at the temperature of the source, not at that of the outdoor air', async () => {
    const { rows } = await run(exampleGroundSource())
    // The entered cells give COP 4.5 at -1.5 °C and 5 at 3.5 °C with water of 32.5 °C, 3.5 and 4 at 42.5 °C. The method completes
    // 8.5 and 13.5 °C with 1.2 and 1.3 times the value at -1.5 °C (Table 164). The radiators work with water of 40 °C on average.
    const at = (table, x) => { const i = x < 3.5 ? 0 : x < 8.5 ? 1 : 2; return table[i] + (table[i + 1] - table[i]) * (x - (-1.5 + 5 * i)) / 5 }
    const running = rows.filter(row => row.airWater.suppliedWh > 0 && row.airWater.operatingWaterC === 40)
    expect(running.length).toBeGreaterThan(500)
    for (const { airWater: hp, groundSource: { sourceC } } of running) {
      const [cold, hot] = [at([4.5, 5, 5.4, 5.85], sourceC), at([3.5, 4, 4.2, 4.55], sourceC)]
      expect(hp.fullLoadCop).toBeCloseTo(cold + 0.75 * (hot - cold), 6)
    }
  }, 60000)

  it('keeps Bbio and DH of the house on air, and books the pump with the two services', async () => {
    const three = ['bbio', 'dh', 'finalEnergy']
    const [air, probe] = [await run(exampleHouse('air-water'), three), await run(exampleGroundSource(), three)]
    expect(probe.report.dh.value).toBe(air.report.dh.value)
    expect(probe.report.bbio.value).toBe(air.report.bbio.value)
    expect(air.rows.every(row => row.groundSource === undefined)).toBe(true)
    const silent = exampleGroundSource()
    ground(silent).pump.powerW = 0
    const quiet = await run(silent)
    for (const [use, key] of [['heating', 'pumpHeatingWh'], ['ecs', 'pumpEcsWh']]) {
      expect(total(probe.rows, row => row.electricityWh[use]) - total(quiet.rows, row => row.electricityWh[use]))
        .toBeCloseTo(total(probe.rows, row => row.groundSource[key]), 6)
    }
    const always = exampleGroundSource()
    ground(always).pump = { control: 'PERMANENT', powerW: 50 }
    expect(total((await run(always)).rows, row => row.groundSource.pumpHeatingWh + row.groundSource.pumpEcsWh)).toBeCloseTo(50 * 8760, 4)
  }, 120000)

  it('works with refrigerant in the soil, without a pump', async () => {
    const house = inSoil(), { rows } = await run(house)
    checkBalance(rows, house.installation.hp, 1600)
    let before = 0
    for (const { groundSource: source, month } of rows) {
      const fluidC = 10 - 6 * Math.cos(2 * Math.PI * (month - 2) / 12) + before * 0.2 / 200
      expect(source.fluidC).toBeCloseTo(fluidC, 9)
      // Table 245: 0, 5 and 10 °C in the soil are 1.5, 4 and 6.5 °C in the test bath. -5 °C is -4 °C.
      expect(source.sourceC).toBeCloseTo(fluidC < 0 ? 1.5 + 1.1 * fluidC : Math.min(6.5, 1.5 + fluidC / 2), 9)
      expect(source.pumpHeatingWh + source.pumpEcsWh).toBe(0)
      before = source.heatIntoGroundWh
    }
  }, 60000)

  it('takes a heated floor, and colder water makes it use less', async () => {
    const house = onFloor(), { rows } = await run(house)
    checkBalance(rows, house.installation.hp, 1100)
    const radiators = (await run(exampleGroundSource())).rows
    const cop = list => total(list, row => row.airWater.suppliedWh) / total(list, row => row.airWater.consumedWh)
    expect(cop(rows)).toBeGreaterThan(cop(radiators))
  }, 60000)

  it('keeps the tank outside the heated volume and both backups of the machine on air', async () => {
    const outside = exampleGroundSource()
    outside.installation.tank.position = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 1 }
    const { rows } = await run(outside)
    checkBalance(rows, outside.installation.hp, 1100)
    for (const row of rows) expect(row.storage.ambientC).toBeCloseTo(row.outdoorC, 6)

    const small = exampleGroundSource(), { installation } = small
    installation.hp.heating.performance = { kind: 'DECLARED_COP', declaredCopPivot: 4, absorbedPowerPivotW: 500 }
    installation.heatingBackup = { nominalPowerW: 4000, heatingPriority: { heatPump: 1, backup: 2 }, source: 'test', basis: 'REFERENCE_EQUIPMENT' }
    Object.assign(installation.tank, { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, backup: {
      nominalPowerW: 1500, zone: 3, sensorZone: 3, relativeHeight: 0.5, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' },
      heatedFraction: { status: 'SOURCE_DEFAULT_HALF' }, source: 'test', basis: 'REFERENCE_EQUIPMENT' } })
    const backed = (await run(small)).rows
    expect(total(backed, row => row.services.heating.remainingWh)).toBeLessThan(total(backed, row => row.airWater.remainingWh))
    expect(total(backed, row => row.airWater.remainingWh)).toBeGreaterThan(0)
    expect(backed.some(row => row.storage.backupControlActive !== undefined)).toBe(true)
  }, 120000)

  it('gives the same from its full declaration, and names what is left out', async () => {
    const house = exampleGroundSource(), climate = teachingClimate(siteOf(house)), model = compile(house, climate)
    const full = declaration(model)
    const { report } = await run(house, ['bbio', 'dh', 'cep'])
    const again = await simulate(compileDeclaration(full, climate))
    expect([again.bbio.value, again.dh.value, again.cep.value]).toEqual([report.bbio.value, report.dh.value, report.cep.value])
    expect(report.cep.assumptionsUsed.some(({ description }) => /buffer tank for heating is not calculated/.test(description))).toBe(true)
    const refusal = async edit => (await simulate(compileDeclaration(change(edit), climate), { indicators: ['cep'] })).cep.reasons.map(({ inputPaths }) => inputPaths[0]).join()
    const change = edit => { const copy = JSON.parse(JSON.stringify(full)); edit(copy.installation.components.find(({ system }) => system?.heatPump).system.heatPump); return copy }
    expect(await refusal(hp => { hp.groundSource.totalLengthM = 0 })).toContain('system.heatPump.groundSource.totalLengthM')
    expect(await refusal(hp => { hp.ecs.performance.cop = [[0]] })).toContain('system.heatPump.ecs.performance.cop[0][0]')
    expect(await refusal(hp => { hp.kind = 'SHARED_AIR_OUTDOOR_WATER' })).toContain('system.heatPump.groundSource')
  }, 60000)

  it('heats a house of any shape', async () => {
    const house = exampleGroundSource()
    const { envelope, ...rest } = house
    delete rest.geometry
    const side = id => ({ id, beyond: 'OUTSIDE' })
    const shape = {
      outline: [[0, 0], [10.7, 0], [10.7, 8.3], [0, 8.3]].map(([xM, yM]) => ({ xM, yM })), rotationClockwiseDegrees: 0, wallThicknessM: 0.35,
      sides: ['south', 'east', 'north', 'west'].map(side), roof: { kind: 'FLAT' }, source: 'test',
      levels: [{ heightM: 2.5, habitableM2: 70, mainRooms: 4, openings: ['south', 'west', 'north'].map((sideId, i) =>
        ({ id: 'window-' + i, sideId, typeId: 'clear', startM: 1, sillM: 0.5, widthM: 3, heightM: 1.5 })) }]
    }
    const junction = { psiValue: 0.1, sfC: 0.002, sfE: 0.002, source: 'test' }
    const described = { ...rest, shape, envelope: { wall: envelope.wall, roof: envelope.roof, slab: envelope.slab, windowTypes: envelope.windowTypes,
      ceiling: { uValue: 0.11, source: 'test' }, attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source: 'test' },
      junctions: Object.fromEntries(['wallRoof', 'wallFloor', 'outsideCorner', 'insideCorner', 'intermediateFloor', 'ridge'].map(name => [name, junction])) } }
    const { rows } = await run(described, ['finalEnergy'], compileShape(described, teachingClimate(siteOf(described))))
    checkBalance(rows, house.installation.hp, 1100)
    expect(total(rows, row => row.airWater.suppliedWh)).toBeGreaterThan(0)
  }, 60000)

  it('refuses what it cannot calculate, at the address of the field', () => {
    const refusal = edit => {
      const house = exampleGroundSource()
      edit(house.installation, house)
      try { compile(house, teachingClimate(siteOf(house))) } catch (error) {
        expect(error).toBeInstanceOf(HouseInputError)
        return error.message
      }
      throw new Error('not refused')
    }
    const { hp: onAir } = exampleHouse('air-water').installation
    for (const [edit, text] of [
      [i => { delete i.hp.groundSource }, 'installation.hp.groundSource'],
      [i => { i.hp = onAir }, 'installation.hp.groundSource'],
      [i => { i.kind = 'SHARED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK' }, 'installation.hp.groundSource'],
      [i => { i.hp.groundSource.kind = 'GROUND_WATER' }, 'installation.hp.groundSource.kind'],
      [i => { i.hp.groundSource.maximumGroundC = 5 }, 'installation.hp.groundSource.maximumGroundC'],
      [i => { i.hp.groundSource.coldestMonth = 13 }, 'installation.hp.groundSource.coldestMonth'],
      [i => { i.hp.groundSource.pump.powerW = -1 }, 'installation.hp.groundSource.pump.powerW'],
      [i => { i.hp.groundSource.depthM = 100 }, 'installation.hp.groundSource.depthM'],
      [i => { i.hp.heating.kind = 'AIR_OUTDOOR_WATER_HEATING' }, 'installation.hp.heating.kind'],
      [i => { i.hp.heating.performance.sourceTemperaturesC = [3.5, 8.5] }, 'installation.hp.heating.performance.sourceTemperaturesC'],
      [i => { i.hp.ecs.performance.performanceStatus = [['DECLARED']] }, 'installation.hp.ecs.performance.performanceStatus[0][0]'],
      [i => { i.hp.ecs.limits = { selector: 'EITHER', minimumOutdoorAirC: -5, maximumWaterC: 55 } }, 'installation.hp.ecs.limits'],
      [i => { i.hp.heating.compressor = { kind: 'VARIABLE' } }, 'installation.hp.heating.compressor']
    ]) expect(refusal(edit), text).toContain(text)
  })

  it('refuses a ground-source machine that also cools', () => {
    expect(() => requireGroundPump({ kind: 'SHARED_GROUND_WATER' }, 'heatPump', true)).toThrow(/also cools/)
  })

  it('stops below the lowest temperature of the source that is entered', async () => {
    const house = exampleGroundSource()
    house.installation.hp.heating.limits = { selector: 'EITHER', minimumSourceC: 5, maximumWaterC: 60 }
    const { rows } = await run(house)
    expect(rows.some(row => row.airWater.outsideLimits)).toBe(true)
    for (const { airWater: hp, groundSource } of rows) expect(hp.outsideLimits).toBe(groundSource.sourceC < 5)
  }, 60000)
})
