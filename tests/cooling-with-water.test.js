// AMB-351: a heat pump on outdoor air that heats the floors with water and cools them in summer (Annexe III §§8.2, 8.7 to 8.10, 8.17 and 8.23). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleFloorCet, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { coolsToo, flatsOf, heatingPumpIn, zonesOnOneHeatingPump } from './flats-fixture.js'

const climate = teachingClimate(siteOf(exampleFloorCet())), all = { indicators: ['dh', 'finalEnergy', 'cep'], hours: 'all' }
const house = declaration(compile(exampleFloorCet(), climate)), copy = value => globalThis.structuredClone(value), cooled = change => coolsToo(copy(house), change)
const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const computed = report => {
  for (const key of ['dh', 'finalEnergy', 'cep']) expect(report[key], JSON.stringify(report[key]).slice(0, 400)).toMatchObject({ status: 'computed' })
  return report
}
const run = async study => computed(await simulate(compileDeclaration(study, climate), all))
const buildingOf = async studies => {
  const compiled = studies.map(study => compileDeclaration(study, climate)), { zones, cep } = await simulateZones(compiled, all)
  return { compiled, cep, zones: zones.map(computed) }
}
const runZones = async studies => (await buildingOf(studies)).zones
/** Every zone with its own name for its group, which the fast calculation asks. */
const ownGroups = studies => studies.map((study, i) => {
  const { groupId } = heatingPumpIn(study).installation.generator
  return JSON.parse(JSON.stringify(study).replaceAll(`"${groupId}"`, `"${groupId}-${i}"`))
})
const sumOf = (hours, of) => hours.reduce((total, hour) => total + of(hour), 0)

describe('a house whose heat pump also cools the floor', () => {
  let study, report, hours, alone
  beforeAll(async () => { study = compileDeclaration(cooled(), climate); report = computed(await simulate(study, all)); hours = report.hours.energy; alone = await run(copy(house)) }, 120000)
  const cold = () => hours.filter(({ coolingWater }) => coolingWater.floorWh > 0)

  it('takes the cold of an hour through the circuit, by hand', () => {
    expect(cold().length).toBeGreaterThan(300)
    let least = 0
    hours.forEach(({ outdoorC, services: { heating, cooling }, airWater, coolingWater: water, electricityWh }) => {
      if (water.floorWh === 0) return
      // Eq. 863: a change of 5 K at 998 kg/m³ and 1.163 Wh/(kg·K), and never less than 0.1 m³/h. Eq. 865: the return stays at 23 °C.
      const flow = Math.max(0.1, water.floorWh / (998 * 1.163 * 5)), rise = water.floorWh / (998 * 1.163 * flow), mean = 23 - rise / 2
      near(water.flowM3PerHour, flow, 'flow')
      near(water.departureC, 23 - rise, 'departure')
      if (flow === 0.1) least++
      // Eqs. 881 and 882: 30 m at 0.24 among the rooms, and 10 m at 0.3 in a space between the rooms and outdoors. The heating circuit rests, so its water leaves at the mean air temperature of the rooms.
      const b = heatingPumpIn(house).installation.unheatedBufferFactor, air = airWater.departureC
      expect(heating.freshWh).toBe(0)
      near(water.heatedLossWh, 7.2 * Math.min(0, mean - air), 'loss inside', 1e-6)
      near(water.unheatedLossWh, 3 * Math.min(0, mean - b * outdoorC - (1 - b) * air), 'loss outside', 1e-6)
      near(cooling.freshWh, water.floorWh - water.heatedLossWh - water.unheatedLossWh, 'asked of the machine')
      // Eq. 870: 40 W · (q / 0.9)^(2/3). Tableau 324: the losses, and 60 % of the half of the pump that warms the rooms.
      const pump = 40 * (flow / 0.9) ** (2 / 3)
      near(electricityWh.distributionAuxiliary, pump, 'pump')
      near(water.producedRecoveryWh, water.heatedLossWh + 0.6 * 0.5 * pump, 'to the rooms')
    })
    expect(least).toBeGreaterThan(0)
    expect(least).toBeLessThan(cold().length)
  })

  it('has the same DH and Cep in the fast calculation', async () => {
    const fast = await loadFast()
    near(fast.dh(study).dh, report.dh.value, 'dh', 1e-6)
    near(fast.cep(study).cep, report.cep.value, 'cep', 1e-6)
  })

  it('gives in the next hour what the pipes took', () => {
    for (let i = 1; i < hours.length; i++) near(hours[i].coolingWater.injectedRecoveryWh, hours[i - 1].coolingWater.producedRecoveryWh, `hour ${i}`)
  })

  it('never heats and cools in one hour, and leaves nothing out', () => {
    let before = 0
    for (const { services: { heating, cooling }, electricityWh } of hours) {
      expect(heating.suppliedWh > 0 && cooling.suppliedWh > 0).toBe(false)
      near(cooling.requestedWh, cooling.freshWh + before, 'asked')
      near(cooling.suppliedWh + cooling.remainingWh, cooling.requestedWh, 'given and left')
      if (cooling.suppliedWh > 0) expect(electricityWh.cooling).toBeGreaterThan(0)
      before = cooling.remainingWh
    }
  })

  it('leaves the DH as it is without cooling', () => {
    near(report.dh.value, alone.dh.value, 'DH')
    expect(sumOf(alone.hours.energy, hour => hour.electricityWh.cooling)).toBe(0)
  })
})

describe('homes on one machine', () => {
  const homes = 5, counts = [2, 3], commonPipes = { pumpControl: 'VARIABLE_CONSTANT_PRESSURE', pumpPowerW: 300, bufferFactor: 1, heatedLengthM: 40, heatedLinearUWattsPerMK: 0.25, unheatedLengthM: 60, unheatedLinearUWattsPerMK: 0.2 }
  const flats = change => { const study = flatsOf(copy(house), homes); return coolsToo(study, change) }
  const common = (cooling, { installation }) => { installation.homes = homes; installation.generator.identicalMachines = homes }
  const piped = (cooling, pump) => { common(cooling, pump); cooling.commonPipes = commonPipes }
  const zones = (change, sizes = {}) => zonesOnOneHeatingPump(house, { counts, ...sizes, change: (pump, i, study) => coolsToo(study, change) })

  it('get what a machine of their own would give', async () => {
    const own = await run(flats(() => {})), one = await run(flats(common))
    for (const key of ['dh', 'finalEnergy', 'cep']) near(one[key].value, own[key].value, key)
  }, 120000)

  it('get the same in two zones that are alike, with common pipes', async () => {
    const whole = await run(flats(piped)), without = await run(flats(common))
    // Wind crosses the flats of one zone only, which changes the air in May a little.
    for (const zone of await runZones(zones(piped))) for (const key of ['dh', 'finalEnergy', 'cep']) near(zone[key].value, whole[key].value, key, 5e-3)
    expect(whole.cep.value).toBeGreaterThan(without.cep.value)
  }, 180000)

  it('share the machine by what each zone asks in two zones that differ', async () => {
    const studies = ownGroups(zones(piped, { sizes: [1, 1.5] }))
    for (const { installation } of studies) installation.house.thc.seasonalNetworkConnections.connection = 'PERMANENT'
    const { compiled, cep, zones: both } = await buildingOf(studies), [first, second] = both.map(({ hours }) => hours.energy)
    // Eqs. 839 and 840: a machine that is always connected gives both zones one season of heating and one of cooling.
    for (const use of ['heatingAuthorized', 'coolingAuthorized']) expect(first.map(hour => hour[use]), use).toEqual(second.map(hour => hour[use]))
    let ran = 0, unequal = 0
    first.forEach((one, i) => {
      const pair = [one, second[i]], sum = of => pair.reduce((total, hour, zone) => total + counts[zone] * of(hour), 0)
      near(one.coolingWater.machineWaterC, second[i].coolingWater.machineWaterC, 'one water')
      near(one.coolingWater.plantRequestWh, second[i].coolingWater.plantRequestWh, 'one request')
      near(sum(hour => hour.services.cooling.requestedWh), one.coolingWater.plantRequestWh, 'asked by all', 1e-6)
      const flow = sum(hour => hour.coolingWater.flowM3PerHour)
      if (flow === 0) return
      ran++
      const floors = pair.map((hour, zone) => counts[zone] * hour.coolingWater.floorWh)
      if (floors[0] === 0 || floors[1] === 0) unequal++
      // Eqs. 917 and 918: 300 W · (q / (5 · 0.9))^(2/3), with never less than 5 · 0.1 m³/h, beside the pumps of the homes.
      const own = sum(hour => 40 * (hour.coolingWater.flowM3PerHour / 0.9) ** (2 / 3))
      near(sum(hour => hour.coolingWater.pumpWh), own + 300 * (Math.max(0.5, flow) / 4.5) ** (2 / 3), 'pumps', 1e-6)
    })
    expect(ran).toBeGreaterThan(300)
    expect(unequal).toBeGreaterThan(0)
    const quick = (await loadFast()).cepZones(compiled)
    quick.zones.forEach(({ groups: [{ dh }] }, i) => near(dh, both[i].dh.value, 'fast DH', 1e-6))
    near(quick.cep, cep.value, 'fast Cep', 1e-5)
  }, 180000)

  it('must be described with one machine', async () => {
    const issue = await runZones(zonesOnOneHeatingPump(house, { counts, change: (pump, i, study) => coolsToo(study, (cooling, one) => { piped(cooling, one); cooling.machine.nominalCoolingPowerW += i }) }))
      .catch(error => error.issues[0].path)
    expect(issue).toMatch(/^zones\[1\].*installation\.cooling\.machine$/)
  }, 60000)
})

describe('what is refused', () => {
  const reason = async change => JSON.stringify(await Promise.resolve().then(() => simulate(compileDeclaration(cooled(change), climate), all)).then(({ cep }) => cep, error => error.issues ?? error.message))
  it('is a declaration that is incomplete, unknown or of another machine', async () => {
    expect(await reason(cooling => { cooling.fans = 1 })).toMatch(/fans/)
    expect(await reason(cooling => { cooling.circuit.nominalDifferenceK = 5 })).toMatch(/nominalDifferenceK/)
    expect(await reason(cooling => { cooling.emitter.kind = 'COOLED_CEILING' })).toMatch(/COOLED_FLOOR/)
    expect(await reason((_, pump) => { delete pump.installation.cooling })).toMatch(/installation\.cooling/)
    expect(await reason((_, pump) => { pump.coolingLink.generationId = 'another' })).toMatch(/coolingLink/)
    expect(await reason((_, pump) => { pump.kind = 'HEATING_ONLY_AIR_WATER_HEAT_PUMP'; delete pump.coolingLink })).toMatch(/cool/i)
  })
})
