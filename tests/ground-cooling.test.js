import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declaration, exampleFloorCooling, exampleGroundCooling, exampleGroundSource, exampleHouse, HouseInputError, simulate, siteOf, teachingClimate
} from 'libthbce2020'

const total = (rows, value) => rows.reduce((sum, row) => sum + value(row), 0)
const without = () => { const house = exampleGroundCooling(); delete house.installation.hp.groundCooling; return house }
async function run (house, options = {}) {
  const report = await simulate(compile(house, teachingClimate(siteOf(house))), { hours: 'all', ...options })
  for (const key of options.indicators ?? ['bbio', 'dh', 'cep']) expect(report[key].status, `${key} ${report[key].reasons?.[0]?.message}`).toBe('computed')
  return report
}
const WATER = 1006 * 4190 / 3600

describe('a heated floor cooled with the ground', () => {
  it('lowers DH, adds electricity for pumps and keeps Bbio', async () => {
    const [plain, cooled] = [await run(without()), await run(exampleGroundCooling())]
    expect(cooled.bbio.value).toBe(plain.bbio.value)
    expect(cooled.dh.value).toBeLessThan(plain.dh.value)
    const pumps = total(cooled.hours.energy, ({ groundSource: { cooling } }) => cooling.floorPumpWh + cooling.pumpGroundWh)
    expect(pumps).toBeGreaterThan(0)
    const distribution = report => report.finalEnergy.detail.annual.electricity.consumed.distributionAuxiliary
    // The cooled house is a touch cooler in autumn, and its windows answer to that. Its heating pumps then differ by less than 0.001 Wh in the year.
    expect(distribution(cooled) - distribution(plain)).toBeCloseTo(pumps, 3)
    // It is no air conditioning: no electricity for cooling, and the same ceilings.
    expect(cooled.finalEnergy.detail.annual.electricity.consumed.cooling).toBe(0)
    expect(cooled.dh.maximum).toBe(plain.dh.maximum)
    expect(cooled.cep.maximum).toBe(plain.cep.maximum)
    expect(plain.hours.energy.every(row => row.groundSource.cooling === undefined)).toBe(true)
    expect(plain.hours.comfort.every(row => row.groundCooling === undefined)).toBe(true)
  }, 120000)

  it('takes nothing out without permission, and gives all of it to the ground', async () => {
    const house = exampleGroundCooling()
    house.installation.hp.groundCooling.warmestGroundWaterC = 13.5
    const { hours } = await run(house), seen = new Set()
    for (const [rows, of] of [[hours.energy, row => ({ ...row.groundSource.cooling, waterC: row.groundSource.fluidC })],
      [hours.comfort, row => ({ ...row.groundCooling, waterC: row.groundCooling.groundWaterC })]]) {
      let running = 0
      for (const row of rows) {
        const hour = of(row)
        seen.add(hour.permission)
        if (hour.permission === 'ALLOWED') expect(hour.waterC).toBeLessThan(13.5)
        if (hour.permission === 'GROUND_TOO_WARM') expect(hour.waterC).toBeGreaterThanOrEqual(13.5)
        expect(hour.removedWh).toBeLessThanOrEqual(hour.neededWh)
        if (hour.removedWh === 0) { expect([hour.heatIntoGroundWh, hour.flowM3PerHour, hour.floorPumpWh, hour.pipesWh]).toEqual([0, 0, 0, 0]); continue }
        running++
        expect(hour.permission).toBe('ALLOWED')
        expect(hour.supplyC).toBeGreaterThanOrEqual(18.5)
        // The room, the pipes and the 10 % from below: together what the water carries.
        const carried = WATER * hour.flowM3PerHour * (hour.returnC - hour.supplyC)
        expect(hour.heatIntoGroundWh).toBeCloseTo(carried, 6)
        expect(hour.heatIntoGroundWh).toBeCloseTo(hour.removedWh / 0.9 + hour.pipesWh, 6)
      }
      expect(running).toBeGreaterThan(20)
    }
    expect([...seen].sort()).toEqual(['ALLOWED', 'GROUND_TOO_WARM', 'HEATING_SEASON'])
  }, 120000)

  it('shares the ground with hot water in one hour, and warms the water of the next', async () => {
    const { hours: { energy } } = await run(exampleGroundCooling(), { indicators: ['finalEnergy'] })
    let before = 0, together = 0
    for (const { month, groundSource: source, storage, airWater: hp, heatingAuthorized } of energy) {
      const { cooling } = source
      // 11 ± 1 °C and 0.1 K·m/W over 100 m, as in the example without cooling. The mean is 1.5 K warmer after heat went in.
      const fluidC = 11 - Math.cos(2 * Math.PI * (month - 2) / 12) + before / 1000
      expect(source.fluidC).toBeCloseTo(fluidC, 9)
      expect(source.sourceC).toBeCloseTo(fluidC + (before > 0 ? 1.5 : before < 0 ? -2.5 : 0), 9)
      const machine = storage.baseChargeWh > 0 || hp.suppliedWh > 0
      if (cooling.removedWh > 0) expect(heatingAuthorized).toBe(false)
      // One pump of 50 W for both, for the whole hour.
      expect(source.pumpHeatingWh + source.pumpEcsWh + cooling.pumpGroundWh).toBeCloseTo(machine || cooling.removedWh > 0 ? 50 : 0, 9)
      if (machine && cooling.removedWh > 0) { together++; expect(source.heatIntoGroundWh).toBeLessThan(cooling.heatIntoGroundWh) }
      if (!machine) expect(source.heatIntoGroundWh).toBeCloseTo(cooling.heatIntoGroundWh, 9)
      before = source.heatIntoGroundWh
    }
    expect(together).toBeGreaterThan(5)
  }, 60000)

  it('closes the heat balance of the rooms in every hour', async () => {
    const { hours } = await run(exampleGroundCooling(), { indicators: ['dh'], ledger: true })
    const worst = { residual: 0, floor: 0, pipes: 0 }, note = (key, value) => { worst[key] = Math.max(worst[key], Math.abs(value)) }
    const lines = Array.from({ length: 8760 }, () => ({}))
    for (const { hour, component, quantity } of hours.comfortLedger) lines[hour][component] = (lines[hour][component] ?? 0) + quantity
    lines.forEach((line, i) => {
      note('residual', line['balance-residual'] ?? 0)
      note('floor', (line['ground-cooling'] ?? 0) - hours.comfort[i].groundCooling.removedWh)
      if (i > 0) note('pipes', (line['ground-cooling-pipes'] ?? 0) - hours.comfort[i - 1].groundCooling.pipesWh)
    })
    for (const [key, value] of Object.entries(worst)) expect(value, key).toBeLessThan(1e-6)
    expect(total(lines, line => line['ground-cooling-pipes'] ?? 0)).toBeGreaterThan(0)
  }, 60000)

  it('gives the same from its full declaration, which has the same limits', async () => {
    const house = exampleGroundCooling(), climate = teachingClimate(siteOf(house)), full = declaration(compile(house, climate))
    const [first, again] = [await run(house), await simulate(compileDeclaration(full, climate))]
    expect([again.bbio.value, again.dh.value, again.cep.value]).toEqual([first.bbio.value, first.dh.value, first.cep.value])
    expect(first.cep.assumptionsUsed.some(({ description }) => /Condensation on the floor is not calculated/.test(description))).toBe(true)
    const reasons = async study => (await simulate(compileDeclaration(study, climate), { indicators: ['cep'] })).cep.reasons
      .map(({ inputPaths, message }) => inputPaths.join() + ' ' + message).join()
    const refusal = async edit => {
      const copy = JSON.parse(JSON.stringify(full))
      edit(copy.installation.components.find(({ system }) => system?.heatPump).system.heatPump)
      return reasons(copy)
    }
    expect(await refusal(hp => { hp.groundCooling.supplyWaterC = 14 })).toContain('system.heatPump.groundCooling.supplyWaterC')
    expect(await refusal(hp => { hp.groundSource.kind = 'REFRIGERANT_PIPES_IN_GROUND' })).toContain('system.heatPump.ground')

    // A cooler beside it.
    const beside = (service, component, use) => {
      const copy = JSON.parse(JSON.stringify(full))
      copy.installation.components.push(component)
      copy.installation.services[service] = component.id
      Object.assign(copy.actualEquipment, use)
      return reasons(copy)
    }
    const withCooler = declaration(compile({ ...exampleFloorCooling(), id: house.id }, climate))
    expect(await beside('COOLING', withCooler.installation.components.find(({ id }) => id === 'cooler'), { cooling: 'INDEPENDENT_COOLING_ONLY' }))
      .toMatch(/alone in a house without air conditioning/)
  }, 60000)

  it('refuses what the method does not calculate, at the address of the field', () => {
    const refusal = (edit, house = exampleGroundCooling()) => {
      edit(house.installation, house)
      try { compile(house, teachingClimate(siteOf(house))) } catch (error) {
        expect(error).toBeInstanceOf(HouseInputError)
        return error.message
      }
      throw new Error('not refused')
    }
    const path = 'installation.hp.groundCooling', { groundCooling } = exampleGroundCooling().installation.hp
    const cooling = change => i => change(i.hp.groundCooling)
    for (const [edit, text] of [
      [cooling(c => { c.kind = 'DIRECT' }), path + '.kind'],
      [cooling(c => { delete c.exchanger }), path + '.exchanger'],
      [cooling(c => { c.supplyWaterC = 14 }), path + '.supplyWaterC'],
      [cooling(c => { c.supplyWaterC = 26 }), path + '.supplyWaterC'],
      [cooling(c => { c.warmestGroundWaterC = 18 }), path + '.warmestGroundWaterC'],
      [cooling(c => { c.floor.exchangeAtLowFlowWPerK = 301 }), path + '.floor.exchangeAtLowFlowWPerK'],
      [cooling(c => { c.floor.shareFromBelow = 1 }), path + '.floor.shareFromBelow'],
      [cooling(c => { c.floor.nominalFlowM3PerHour = 0.0001 }), path + '.floor.nominalFlowM3PerHour'],
      [cooling(c => { c.pump.control = 'NONE' }), path + '.pump.control'],
      [cooling(c => { c.pump.powerW = -1 }), path + '.pump.powerW'],
      [cooling(c => { c.source = ' ' }), path + '.source'],
      [cooling(c => { c.dewPointC = 15 }), path + '.dewPointC'],
      [(i, house) => { i.cooling = exampleFloorCooling().installation.cooling; house.scenario.actualEquipment.cooling = 'INDEPENDENT_COOLING_ONLY' }, path]
    ]) expect(refusal(edit), text).toContain(text)
    expect(refusal(i => { i.hp.groundCooling = groundCooling }, exampleGroundSource())).toMatch(/Only a heated floor/)
    expect(refusal(i => { i.hp.groundSource = { kind: 'REFRIGERANT_PIPES_IN_GROUND', minimumGroundC: 4, maximumGroundC: 16, coldestMonth: 2,
      thermalResistanceMKPerW: 0.2, totalLengthM: 200, source: 'test' }
    i.hp.heating.performance = { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1600 }
    i.hp.ecs.performance = { kind: 'DECLARED_COP', declaredCopPivot: 3, absorbedPowerPivotW: 1500 } })).toMatch(/Pipes with refrigerant cannot/)
    const onAir = exampleFloorCooling()
    expect(refusal(i => { i.hp.groundCooling = groundCooling }, onAir)).toContain('groundCooling')
  })

  it('refuses ceiling fans in every kind of declaration when it is compiled, and says where', () => {
    const fan = {
      count: 1, mounting: 'CEILING_FIXED', period: 'DAY', control: 'MANUAL', maxFlow: 12000, maxPower: 40,
      flowStatus: 'CERTIFIED', powerStatus: 'CERTIFIED', source: 'invented', basis: 'REFERENCE_EQUIPMENT',
      servedRoom: { kind: 'ENCLOSED_LIVING_ROOM', activity: 'DAY', id: 'living', area: 40, ceilingHeight: 2.5, source: 'invented' }
    }
    const { servedRoom, ...product } = fan
    const several = { kind: 'SEPARATE_DAY_NIGHT_ROOMS', ensembleId: 'fans', ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: 'invented' },
      day: { ...fan, fanTypeId: 'living' },
      night: { ...product, fanTypeId: 'bedroom', period: 'NIGHT', servedRooms: [{ ...servedRoom, kind: 'ENCLOSED_BEDROOM', activity: 'NIGHT', id: 'bedroom', area: 11 }] } }
    const issue = run => {
      try { run() } catch (error) {
        expect(error).toBeInstanceOf(HouseInputError)
        return error.issues.find(({ message }) => /whether ceiling fans change the set temperature.*AMB-140/.test(message))?.path
      }
      throw new Error('not refused')
    }
    const withFan = (house, fans = { ceilingFan: fan }) => {
      const copy = { ...JSON.parse(JSON.stringify(house)), ...fans }
      copy.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
      return copy
    }
    const house = exampleGroundCooling(), climate = teachingClimate(siteOf(house)), path = 'installation.hp.groundCooling'
    expect(issue(() => compile(withFan(house), climate))).toBe(path)
    expect(issue(() => compile(withFan(house, { ceilingFanEnsemble: several }), climate))).toBe(path)
    // The same fan is accepted beside the same floor when the ground does not cool it.
    expect(compile(withFan(without()), climate).preflight.dh.status).toBe('ready')

    const { geometry, envelope: { wall, roof, slab, windowTypes }, ...rest } = house, source = 'test'
    const junction = { psiValue: 0.1, sfC: 0.002, sfE: 0.002, source }
    const described = { ...rest,
      shape: { outline: [[0, 0], [10.7, 0], [10.7, 8.3], [0, 8.3]].map(([xM, yM]) => ({ xM, yM })), rotationClockwiseDegrees: 0, wallThicknessM: 0.35,
        sides: ['south', 'east', 'north', 'west'].map(id => ({ id, beyond: 'OUTSIDE' })), roof: { kind: 'FLAT' }, source,
        levels: [{ heightM: geometry.ceilingHeightM ?? 2.5, habitableM2: 70, mainRooms: 4, openings: ['south', 'west', 'north'].map((sideId, i) =>
          ({ id: 'window-' + i, sideId, typeId: 'clear', startM: 1, sillM: 0.5, widthM: 3, heightM: 1.5 })) }] },
      envelope: { wall, roof, slab, windowTypes, ceiling: { uValue: 0.11, source }, attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source },
        junctions: Object.fromEntries(['wallRoof', 'wallFloor', 'outsideCorner', 'insideCorner', 'intermediateFloor', 'ridge'].map(name => [name, junction])) } }
    expect(compileShape(described, climate).preflight.dh.status).toBe('ready')
    expect(issue(() => compileShape(withFan(described), climate))).toBe(path)

    const full = declaration(compile(house, climate))
    const { components } = declaration(compile({ ...withFan(exampleHouse('electric')), id: house.id }, climate)).installation
    full.installation.components.push(components.find(({ kind }) => kind === 'CEILING_FAN'))
    full.installation.services.CEILING_FANS = full.installation.components.at(-1).id
    full.actualEquipment.ceilingFans = 'CEILING_FAN'
    expect(issue(() => compileDeclaration(full, climate))).toMatch(/^installation\.components\[\d+\]\.system\.heatPump\.groundCooling$/)
  })
})
