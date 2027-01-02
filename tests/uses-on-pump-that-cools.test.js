// One heat pump that heats and cools several uses, with fan coils, floors and electric heaters in them (AMB-683). Everything is invented: no study with such a plant has been compared.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, simulateUses } from '../dist/index.js'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { prepareAirWaterHeatPump } from '../dist/method/core/generation/air-water-heat-pump.js'
import { prepareReversibleWaterMachine, reversibleWaterHour } from '../dist/method/core/generation/reversible-water-machine.js'
import { coldAskedOfPlant, coldLeftOver } from '../dist/method/simulation/common-pump-that-cools.js'
import { officeDhYear } from '../dist/method/simulation/office-dh.js'
import { officeEnergyYear } from '../dist/method/simulation/office-thc.js'
import { tankOfMachine } from '../dist/method/simulation/office-one-machine.js'
import { runZonesOfGroups } from '../dist/method/simulation/shared-zone-dh.js'
import { networksIn, usesTogether } from '../dist/uses-on-one-plant.js'
import { loadFast } from '../fast/index.js'
import { coolsToo } from './flats-fixture.js'
import { climate, coolingMode, coolsSchool, electricOfPart, fanCoil, floorOfPart, heatsWithAir, homesWithFloors, homesWithTank, machineIn, rooms, together, warmCoil } from './uses-on-pump-fixture.js'

const near = (found, wanted, name, precision = 1e-8) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const groupsOf = ({ uses }) => uses.map(({ zones: [{ groups: [group] }] }) => group)
/** The DH and the Cep of every use in the fast calculation, beside those of the library. */
const sameInFast = async (uses, report, precision) => {
  const fast = await loadFast(), cep = fast.cepUses(uses), dh = fast.dhUses(uses)
  expect([cep.reason, dh.reason]).toEqual([undefined, undefined])
  const pairs = [[cep, report], ...cep.uses.map((use, i) => [use, report.uses[i]])]
  pairs.forEach(([found, wanted], i) => { near(found.cep, wanted.cep.value, 'the fast Cep ' + i, precision); near(found.cepNr, wanted.cepNr.value, 'the fast Cep,nr ' + i, precision) })
  groupsOf(dh).forEach((group, i) => near(group.dh, groupsOf(report)[i].dh.value, 'the fast DH of use ' + i))
}
const yearOf = async (of, school, precision) => {
  const uses = together(of, school), report = await simulateUses(uses, { hours: 'all' }), groups = groupsOf(report)
  expect([...groups.map(({ dh }) => dh), report.cep, report.cepNr].map(({ status, reasons }) => reasons ?? status)).toEqual(Array(4).fill('computed'))
  await sameInFast(uses, report, precision)
  return groups[0].hours.energy.map((hour, i) => [hour, groups[1].hours.office[i]])
}

describe('the cold that several uses ask of one machine', () => {
  const zone = { homes: 1, homesTogether: 1, areaShare: 0.5, withUses: true, idle: { heating: 0.5, hotWater: 0.5, cooling: 0.25 } }
  const own = { askedWh: 1000, on: true, waterC: 12, designC: 10, restarting: false, authorized: true }, chilled = { askedWh: 3000, on: true, waterC: 14, designC: 9, restarting: false, authorized: true }
  const asked = (mine, theirs, left = 200, previous = { waterC: 11, othersCarryWh: 600 }, constant) => coldAskedOfPlant(mine, { zone, other: { chilled: theirs } }, left, previous, constant)
  it('adds up with what was left, at the temperature of the warmest network (Eqs. 994, 997, 1011 and 1015)', () => {
    // 1000 + 3000 Wh, and 200 + 600 Wh of before. A quarter is ours.
    expect(asked(own, chilled)).toEqual({ waterC: 14, freshWh: 4000, requestedWh: 4800, part: 0.25, authorized: true })
    expect(asked(own, { ...chilled, restarting: true }).waterC).toBe(9)
    expect(asked(own, chilled, 200, undefined, 8).waterC).toBe(8)
  })
  it('is divided by the cooled floor when nobody asks, and nothing of it goes to a use that is not cooled', () => {
    const still = one => ({ ...one, askedWh: 0, on: false })
    expect(asked(still(own), still(chilled))).toMatchObject({ waterC: 11, requestedWh: 800, part: 0.25 })
    expect(asked(undefined, chilled, 0)).toMatchObject({ waterC: 14, requestedWh: 3600, part: 0 })
  })
  it('goes by the part of each emitter in the sum of all, where they leave rooms out (Eqs. 797 and 890)', () => {
    const air = { kind: 'SUPPLIED_AIR', heating: { servedAreaRatio: 0.1 }, cooling: { servedAreaRatio: 0.2 } }, coil = { ...fanCoil, cooling: { ...fanCoil.cooling, servedAreaRatio: 0.6 } }
    const networks = emitters => networksIn(coolsSchool(rooms(homesWithFloors()), { emitters }), 480)
    // Heat: 0.5 + 0.2 on water of 0.5 + 0.2 + 0.1 + 0.1. Cold: 0.6 of 0.6 + 0.2.
    expect(networks([coil, { ...floorOfPart, servedAreaRatio: 0.2 }, { ...electricOfPart, servedAreaRatio: 0.1 }, air])).toEqual({ heatingM2: expect.closeTo(480 * 7 / 9, 9), hotWaterM2: 0, coolingM2: expect.closeTo(480 * 3 / 4, 9) })
    // One emitter gives all heat and all cold, whatever it leaves out.
    expect(networks([coil])).toMatchObject({ heatingM2: 480, coolingM2: 480 })
  })
  it('leaves what the machine could not give to each by what it asked', () => {
    expect(coldLeftOver(asked(own, chilled), 800)).toEqual({ ownWh: 200, state: { waterC: 14, othersCarryWh: 600 } })
  })
  it('has one season for the uses that the machine cools, when it is always connected (Eqs. 839 and 840)', () => {
    const plant = usesTogether({ machines: {}, isAlwaysConnected: true }, [{ areaM2: 1, networks: { heatingM2: 1, hotWaterM2: 0 } }]).place(0), [one, other, heated] = [true, true, false].map(plant.season)
    one.cooling.own[5] = true
    heated.own[5] = true
    expect([other.cooling.others(5), one.cooling.others(5), other.others(5), heated.cooling]).toEqual([true, false, true, undefined])
  })
})

describe('a machine that cools, when no other use asks for anything', () => {
  const none = { zone: { homes: 1, homesTogether: 1, areaShare: 1, withUses: true } }
  const alone = year => runZonesOfGroups([{ groupId: 'group-school', homes: 1, year, endAir: ({ endAir }) => endAir, within: body => body() }], [{ places: [0] }], [[0]])[0]
  it('is that of the school by itself, with fan coils, a floor, electric heaters and a tank', () => {
    const own = coolsSchool(rooms(homesWithTank(), { sharedAs: false })), { prepared: { building } } = planOf(compileBioclimatic(own, climate)), equipment = own.officeEquipment, { heating, hotWater } = equipment
    const plant = { ...none, machines: { pumps: heating.machine, cooling: { machine: heating.cooling.machine }, hotWater: { mode: heating.machine.hotWater, tank: tankOfMachine(hotWater, heating, 'group'), tanks: 1, departureC: 53 } } }, weather = weatherFor(climate)
    for (const [name, year, result] of [['dh', officeDhYear, ({ count }) => [count.degreeHours]], ['thc', officeEnergyYear, ({ uses }) => Object.values(uses)]]) {
      const input = { building, weather: weather[name].data, equipment }, [one, other] = [year(input), year({ ...input, among: { zoneAreaM2: 1, onTanksM2: 1, onHeatersM2: 1, plant } })].map(begun => result(alone(begun)))
      one.forEach((value, i) => near(other[i], value, `${name} ${i}`))
      if (name === 'thc') expect(alone(year(input)).uses.cooling).toBeGreaterThan(1000)
    }
  }, 120000)
})

describe('a school with fan coils, a floor, electric heaters and a unit that follows the need of its rooms on a machine that only heats', () => {
  it('is the same in the fast calculation', async () => {
    const of = homesWithTank({ count: 3 }), coil = { ...warmCoil, heating: { ...warmCoil.heating, servedAreaRatio: 0.2 } }, uses = together(of, rooms(of, { edit: declared => { declared.officeEquipment.heating.emitters = [coil, floorOfPart, electricOfPart]; heatsWithAir(declared, 0.3) } }))
    // Where the machines still owe heat, to the homes or to the school, the unit works the whole next hour (Tableau 61, Eq. 588).
    await sameInFast(uses, await simulateUses(uses))
  }, 120000)
})

describe('a school that is cooled by the machine of homes', () => {
  it('has with flats that it cools too what the machine gives and uses for both', async () => {
    // With one cooling season for all: with a season of their own the open windows of these flats already part the two calculations without a school (AMB-217).
    const of = coolsToo(homesWithFloors({ connection: 'PERMANENT' }), (_cooling, pump) => { pump.installation.cooling.machine = coolingMode }), flats = 3, rows = await yearOf(of, coolsSchool(rooms(of), { emitters: [fanCoil, { ...floorOfPart, servedAreaRatio: 0.2 }] }), 1e-6)
    const { generator } = machineIn(of), mode = { ...generator, compressor: { ...generator.compressor, emitterTypology: 1 } }, machine = prepareReversibleWaterMachine(prepareAirWaterHeatPump(mode), coolingMode)
    let shared = 0
    for (const [i, [flat, school]] of rows.entries()) {
      const given = flats * flat.services.cooling.suppliedWh + school.coolingGivenWh
      if (given === 0) continue
      // The electric heaters of the school may still work.
      expect(flat.services.heating.suppliedWh, 'heat in hour ' + i).toBe(0)
      if (flat.services.cooling.suppliedWh === 0 || school.coolingGivenWh === 0) continue
      // Both pay the same electricity for each Wh of cold, which is what one machine has.
      near(flat.electricityWh.cooling / flat.services.cooling.suppliedWh, school.uses.cooling / school.coolingGivenWh, 'electricity in hour ' + i)
      const { machineWaterC, plantRequestWh } = flat.coolingWater
      const whole = reversibleWaterHour(machine, { endHour: i + 1, seasonType: 'COOLING', outdoorAirC: flat.outdoorC, heatingWh: 0, heatingWaterC: 35, coolingWh: plantRequestWh, coolingWaterC: machineWaterC, hotWaterTime: 0 }).cooling
      near(given, whole.suppliedEnergy, 'cold in hour ' + i)
      near(flats * flat.electricityWh.cooling + school.uses.cooling, whole.consumedEnergy, 'electricity of both in hour ' + i)
      shared++
    }
    expect(shared).toBeGreaterThan(50)
  }, 180000)
  it('makes flats wait for their heat while it cools the school, after the tank', async () => {
    const of = homesWithTank({ count: 3, connection: 'PERMANENT' }), rows = await yearOf(of, coolsSchool(rooms(of)))
    const cold = rows.filter(([, school]) => school.coolingGivenWh > 0)
    expect(cold.length).toBeGreaterThan(50)
    for (const [flat] of cold) expect([flat.services.heating.suppliedWh, flat.electricityWh.cooling ?? 0]).toEqual([0, 0])
    expect(cold.some(([flat]) => flat.services.ecs.suppliedWh > 0)).toBe(true)
  }, 180000)
  it('is refused when the uses describe the cooling differently', async () => {
    const of = coolsToo(homesWithFloors()), school = coolsSchool(rooms(of))
    await expect(simulateUses(together(of, school), { indicators: ['dh'] })).rejects.toThrow(/describe their cooling in the same words/)
  }, 60000)
  // Closest to official results: by the text these flats follow the last digit of a wall (docs/fast.md).
  it('gives its season to a use that it reaches only through a ventilation unit, when it is always connected (Eqs. 839 and 840)', async () => {
    const of = homesWithFloors({ connection: 'PERMANENT', profile: 'closest' }), uses = together(of, rooms(of, { edit: declared => { declared.officeEquipment.heating.emitters = []; heatsWithAir(declared, 1) } }))
    await sameInFast(uses, await simulateUses(uses))
  }, 120000)
})
