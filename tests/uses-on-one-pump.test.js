// Homes and a school on one heat pump, with a tank for both and for the rooms alone (AMB-677). Everything is invented: no study with such a plant has been compared.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, compileDeclaration, simulate, simulateUses } from '../dist/index.js'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { calculateAirWaterHeatPumpHour, prepareAirWaterHeatPump } from '../dist/method/core/generation/air-water-heat-pump.js'
import { officeDhYear } from '../dist/method/simulation/office-dh.js'
import { officeEnergyYear } from '../dist/method/simulation/office-thc.js'
import { tankOfMachine } from '../dist/method/simulation/office-one-machine.js'
import { runZonesOfGroups } from '../dist/method/simulation/shared-zone-dh.js'
import { loadFast } from '../fast/index.js'
import { tankByHand } from './tank-by-hand.js'
import { tank } from './uses-on-plant-fixture.js'
import { climate, homesWithFloors, homesWithTank, machineIn, rooms, together } from './uses-on-pump-fixture.js'

const near = (found, wanted, name, precision = 1e-8) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const groupsOf = ({ uses }) => uses.map(({ zones: [{ groups: [group] }] }) => group)
/** The calculation in Rust, which was written from the specification alone. */
async function expectSameInFast(uses, report, within) {
  const fast = await loadFast(), cep = fast.cepUses(uses)
  expect(cep.reason).toBeUndefined()
  report.uses.forEach((use, i) => near(cep.uses[i].cep, use.cep.value, 'the fast Cep of use ' + i, within))
  groupsOf(fast.dhUses(uses)).forEach(({ dh }, i) => near(dh, groupsOf(report)[i].dh.value, 'the fast DH of use ' + i, 1e-8))
}
const yearOf = async (of, school, within = 1e-8) => {
  const uses = together(of, school), report = await simulateUses(uses, { hours: 'all' }), groups = groupsOf(report)
  expect([...groups.map(({ dh }) => dh), report.cep, report.cepNr].map(({ status, reasons }) => reasons ?? status)).toEqual(Array(4).fill('computed'))
  await expectSameInFast(uses, report, within)
  return groups[0].hours.energy.map((hour, i) => [hour, groups[1].hours.office[i]])
}

describe('one house and a school on one heat pump with one tank, always connected', () => {
  let rows
  beforeAll(async () => {
    const of = homesWithTank({ connection: 'PERMANENT' })
    // Without pipes to its taps, the school asks for the heat in the water at the taps.
    rows = await yearOf(of, rooms(of, { edit: ({ officeEquipment: own }) => { own.hotWater.pipes.lengthM = 0 } }))
  }, 180000)

  it('have one tank, which follows the equations with the draws of both', () => {
    const hours = rows.map(([flat, school]) => ({ heatingAuthorized: flat.heatingAuthorized, services: { ecs: { freshWh: flat.services.ecs.freshWh + school.hotWaterWh } }, storage: { baseChargeWh: flat.storage.baseChargeWh + school.hotWaterGivenWh } }))
    for (const { i, request, water } of tankByHand({ hours, coldC: hour => climate.hour('Th-BC', hour).coldWaterC, tank, homes: 1 })) {
      rows[i][0].storage.zoneTemperaturesC.forEach((t, z) => near(t, water[z], `zone ${z + 1} in hour ${i}`))
      near(hours[i].storage.baseChargeWh, request, 'charge in hour ' + i, 1e-6)
    }
  })

  it('divide the heat and the electricity by what each asks in the hour (Eqs. 996 to 998)', () => {
    const both = { heating: 0, water: 0 }
    for (const [i, [flat, school]] of rows.entries()) {
      const asked = [flat.services.ecs.freshWh, school.hotWaterWh], used = [flat.electricityWh.ecs, school.uses.hotWater], all = asked[0] + asked[1]
      if (all > 0) near(used[1], (used[0] + used[1]) * asked[1] / all, 'electricity for water in hour ' + i)
      if (asked[0] > 0 && asked[1] > 0) both.water++
      if (flat.electricityWh.heating > 0 && school.uses.heating > 0 && flat.services.heating.suppliedWh > 0) {
        near(school.uses.heating / flat.electricityWh.heating, school.heatingGivenWh / flat.services.heating.suppliedWh, 'electricity for the rooms in hour ' + i)
        both.heating++
      }
    }
    expect(both.heating).toBeGreaterThan(200)
    expect(both.water).toBeGreaterThan(200)
  })
})

describe('flats with heated floors and a school with radiators on machines for the rooms alone', () => {
  // By the text the water heaters of these flats differ a little in the fast calculation, also without the school (docs/fast.md).
  it('have together what the machines give and use for both, with the rule for small heat pumps in frost (AMB-720)', async () => {
    const rule = 'hypotheses:heat-pump-in-frost', of = homesWithFloors({ edit: ({ installation: { house } }) => { house.thc.comparisonProfile = rule } })
    const flats = 3, rows = await yearOf(of, rooms(of, { edit: ({ officeEquipment: own }) => { own.energyProfile = rule } }), 2e-5), { generator } = machineIn(of)
    const product = { ...generator, compressor: { ...generator.compressor, emitterTypology: typeof generator.compressor.emitterTypology === 'number' ? generator.compressor.emitterTypology : 1 } }
    const [byRule, byText] = ['OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST', undefined].map(frost => prepareAirWaterHeatPump(product, frost)), { generatorId, generationId, groupId } = byRule
    let shared = 0, inFrost = 0
    for (const [i, [flat, school]] of rows.entries()) {
      const given = flats * flat.services.heating.suppliedWh + school.heatingGivenWh, used = flats * flat.electricityWh.heating + school.uses.heating
      if (given === 0) continue
      const { operatingWaterC } = flat.airWater
      const [electricity, other] = [byRule, byText].map(pump => calculateAirWaterHeatPumpHour(pump, { generatorId, generationId, groupId, service: 'HEATING', endHour: i + 1, requestedEnergyIncludingCarry: given, outdoorAirC: flat.outdoorC, operatingWaterC, availableFraction: 1, authorized: true }).consumedEnergy)
      near(used, electricity, 'electricity in hour ' + i)
      if (flat.services.heating.suppliedWh > 0 && school.heatingGivenWh > 0) {
        shared++
        if (electricity < 0.999 * other) inFrost++
      }
    }
    expect(shared).toBeGreaterThan(100)
    expect(inFrost).toBeGreaterThan(5)
  }, 180000)
})

describe('a heat pump that no other use asks for anything', () => {
  const none = { zone: { homes: 1, homesTogether: 1, areaShare: 1, withUses: true } }
  const alone = year => runZonesOfGroups([{ groupId: 'group-school', homes: 1, year, endAir: ({ endAir }) => endAir, within: body => body() }], [{ places: [0] }], [[0]])[0]
  // A plant takes the rules of homes. One of them, for small machines in frost, is not taken by other uses alone, so 'closest' would differ.
  it.each([undefined, 'hypotheses:hot-water-time-per-machine'])('is that of the school by itself, with the rules %s', energyProfile => {
    const of = homesWithTank(), own = rooms(of, { sharedAs: false, edit: ({ officeEquipment }) => { if (energyProfile) officeEquipment.energyProfile = energyProfile } }), { prepared: { building } } = planOf(compileBioclimatic(own, climate)), equipment = own.officeEquipment, { heating, hotWater } = equipment
    const plant = { ...none, machines: { pumps: heating.machine, hotWater: { mode: heating.machine.hotWater, tank: tankOfMachine(hotWater, heating, 'group'), tanks: 1, departureC: 53 } } }, weather = weatherFor(climate)
    for (const [name, year, result] of [['dh', officeDhYear, ({ count }) => [count.degreeHours]], ['thc', officeEnergyYear, ({ uses }) => Object.values(uses)]]) {
      const input = { building, weather: weather[name].data, equipment }, [one, other] = [year(input), year({ ...input, among: { zoneAreaM2: 1, onTanksM2: 1, onHeatersM2: 1, plant } })].map(begun => result(alone(begun)))
      one.forEach((value, i) => near(other[i], value, `${name} ${i}`))
      expect(one.some(value => value > 0)).toBe(true)
    }
  }, 120000)
})

describe('a heat pump that is not described alike, or does more', () => {
  const refused = (of, school) => expect(Promise.resolve().then(() => simulateUses(together(of, school), { indicators: ['dh'] }))).rejects
  it('is refused, with what is in the way', async () => {
    const of = homesWithTank({ count: 3 }), change = edit => rooms(of, { edit: ({ officeEquipment: own }) => edit(own) })
    await refused(of, change(({ heating }) => { heating.machine.identicalMachines = 1 })).toThrow(/common heat pumps in the same words/)
    await refused(of, change(({ hotWater }) => { hotWater.count = 1 })).toThrow(/describe the same tank/)
    await refused(of, change(({ heating }) => { heating.backup = { nominalPowerW: 2000 } })).toThrow(/the electric heaters.* behind them/)
    const marked = edit => homesWithTank({ count: 3, edit })
    await refused(marked(study => { delete machineIn(study).servesOtherUses }), rooms(of)).toThrow(/Give servesOtherUses: true/)
    const floors = homesWithFloors()
    await refused(floors, rooms(floors, { edit: ({ officeEquipment: { heating } }) => { heating.machine.identicalMachines = 1 } })).toThrow(/common heat pumps in the same words/)
  }, 60000)
  it('is refused for each use by itself', async () => {
    const of = homesWithTank(), homes = await simulate(compileDeclaration(of, climate), { indicators: ['dh', 'cep'] }), school = await simulate(compileBioclimatic(rooms(of), climate), { indicators: ['dh', 'cep'] })
    for (const { status, reasons } of [homes.dh, homes.cep, school.dh, school.office.cep]) expect([status, reasons[0].message]).toEqual(['unsupported', expect.stringContaining('simulateUses calculates them together')])
    const fast = await loadFast()
    for (const found of [fast.cep(compileDeclaration(of, climate)), fast.dh(compileDeclaration(of, climate))]) expect(found).toMatchObject({ refused: 'EQUIPMENT', reason: expect.stringContaining('of several uses') })
  }, 60000)
})
