// One invented house that combines the parts of a described house: examples/combined-house.json. The tests of a
// part try it with the simplest partners. This one finds a part that refuses another, or that counts something twice.
//
// To add a part: put it in the JSON, add how to leave it out to `parts`, and record the four results again. A part that
// cannot stand beside another becomes an entry of `variants`, not a second house. A combination that the library refuses
// goes into `refused`, with its reason. When one is accepted at last, its test fails: move it to the house or to `variants`.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  compileShape, declareShape, exampleGasWater, exampleHouse, HouseInputError, measureShape, simulate, siteOf, teachingClimate
} from '../dist/index.js'

// Our own figures for this version, from the synthetic climate. They show that something changed and are no proof that the
// method is right. If the house is the same and one of them moves, a calculated result changed: see docs/releases.md.
const recorded = { bbio: 83.28901, dh: 1514.33085, cep: 127.64183, cepNr: 127.64183 }
const tolerance = 1e-5

const text = readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8')
/** The house of the file, with a change. */
const house = (...edits) => {
  const copy = JSON.parse(text)
  for (const edit of edits) edit(copy)
  return copy
}
const climate = teachingClimate(siteOf(house()))
const opening = ({ shape }, id) => shape.levels.flatMap(level => level.openings).find(window => window.id === id)
const side = ({ shape }, id) => shape.sides.find(one => one.id === id)
const hotWater = (target, kind, installed) => {
  target.installation.domesticHotWater = installed
  target.scenario.actualEquipment.domesticHotWater = kind
}
const withoutFan = target => {
  delete target.ceilingFan
  target.scenario.actualEquipment.ceilingFans = 'NONE'
}

/**
 * `without` leaves the part out, with what only that part needs. Hot water has to come from somewhere, so its part gives way
 * to an electric tank. `nothing` gives the part a size at which it does nothing, where it has one. `equipment` marks what
 * Bbio does not see. The electric heaters and the extraction are the base of the house and stay.
 */
const parts = [
  { name: 'garage', without: target => { delete target.shape.garage; delete target.envelope.garage; delete target.envelope.junctions.garageEdge } },
  { name: 'overhang', without: target => { delete opening(target, 'living').overhang; opening(target, 'living').typeId = 'clear' },
    nothing: target => { opening(target, 'living').overhang.depthM = 0; opening(target, 'living').typeId = 'clear' } },
  { name: 'fins', without: target => { delete opening(target, 'living-west').fins; opening(target, 'living-west').typeId = 'clear' },
    nothing: target => {
      const window = opening(target, 'living-west')
      window.fins.left.depthM = window.fins.right.depthM = 0
      window.typeId = 'clear'
    } },
  // Lower than the middle of every window and wall behind it, an obstacle gives no shade.
  { name: 'obstacle', without: target => { delete side(target, 'south').obstacle }, nothing: target => { side(target, 'south').obstacle.heightM = 0.1 } },
  { name: 'heat pump water heater', equipment: true,
    without: target => hotWater(target, 'DIRECT_JOULE_STORAGE', exampleHouse('electric').installation.domesticHotWater) },
  { name: 'ceiling fan', equipment: true, without: withoutFan }
]

/** A fan in the living room and one in a bedroom, which the library takes as one for the day and one for the night. */
const bedroomFans = target => {
  const { period, servedRoom, ...fan } = target.ceilingFan
  withoutFan(target)
  target.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
  target.ceilingFanEnsemble = { kind: 'SEPARATE_DAY_NIGHT_ROOMS', ensembleId: 'fans',
    ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: 'Invented: closed rooms, each with its own fan' },
    day: { ...fan, fanTypeId: 'living-fan', period, servedRoom },
    night: { ...fan, fanTypeId: 'bedroom-fan', period: 'NIGHT', servedRoom: { ...servedRoom, kind: 'ENCLOSED_BEDROOM', activity: 'NIGHT', id: 'bedroom-1', area: 14 } } }
}
const instantWater = target => hotWater(target, 'INSTANTANEOUS_JOULE', { kind: 'INSTANTANEOUS',
  generator: { nominalPowerW: 18000, source: 'Invented: heater without a tank' }, distribution: exampleGasWater().installation.domesticHotWater.distribution })

const variants = [
  // The library takes these fans only without a hot-water tank.
  { name: 'fans in a bedroom too, with hot water without a tank', edits: [bedroomFans, instantWater] }
]

const refused = [
  { name: 'a second fan in the living room', edit: target => { target.ceilingFan.count = 2 },
    path: 'ceilingFan.count', reason: 'explicitly declared count1' },
  { name: 'a fan in a bedroom too, beside a water heater with a tank', edit: bedroomFans,
    path: 'ceilingFanEnsemble', reason: 'requires ordinary direct-Joule heating, independent instantaneous ECS and no cooling' },
  { name: 'the heat pump water heater outside the heated rooms', edit: target => { target.installation.domesticHotWater.location = 'OUTSIDE_HEATED_VOLUME' },
    path: 'installation.domesticHotWater.location', reason: 'inside the heated volume' },
  { name: 'a garage as high as the upper floor', edit: target => { target.shape.garage.heightM = 4 },
    path: 'shape.garage.heightM', reason: 'rises along the upper floor' }
]

/** Compiled, and accepted for each of the three yearly calculations. */
function valid(target) {
  const study = compileShape(target, climate)
  for (const [mode, { status, issues }] of Object.entries(study.preflight)) expect(status, mode + ' ' + JSON.stringify(issues)).toBe('ready')
  return study
}
const worst = values => values.reduce((most, value) => Math.max(most, Math.abs(value)), 0)
/** Signed sum of the lines of each hour. */
function closure(ledger, signs) {
  const hours = Array(8760).fill(0)
  for (const { hour, kind, quantity } of ledger) hours[hour] += signs[kind] * quantity
  return worst(hours)
}
// Every hour of the house is calculated once for the tests of a process. Each test can also run alone.
let year
const whole = () => year ??= simulate(valid(house()), { hours: 'all', ledger: true })

describe('the house with every part', () => {
  it('has two storeys, five main rooms and each part', () => {
    const { shape } = house(), { garage, habitableM2 } = measureShape(shape)
    expect(shape.levels.map(({ mainRooms }) => mainRooms)).toEqual([2, 3])
    expect(habitableM2).toBe(106)
    expect(garage.wallM2).toBeCloseTo(6 * 2.4, 10)
  })

  it.each(parts)('can leave out: $name', ({ without }) => {
    const target = house(without)
    expect(target).not.toEqual(house())
    valid(target)
  })

  it('can leave out every part together', () => { valid(house(...parts.map(({ without }) => without))) })

  // Equal declarations give equal results, so no year has to run.
  it.each(parts.filter(({ nothing }) => nothing))('is the same house with nothing of: $name', ({ without, nothing }) => {
    const absent = declareShape(house(without), climate)
    expect(declareShape(house(nothing), climate)).toEqual(absent)
    expect(declareShape(house(), climate)).not.toEqual(absent)
  })

  it.each(variants)('has a variant: $name', ({ edits }) => { valid(house(...edits)) })

  it.each(refused)('does not take yet: $name', ({ edit, path, reason }) => {
    let error
    try { compileShape(house(edit), climate) } catch (caught) { error = caught }
    expect(error).toBeInstanceOf(HouseInputError)
    expect(error.issues).toContainEqual(expect.objectContaining({ path, message: expect.stringContaining(reason) }))
  })

  it('keeps its four results, closes its balances every hour and adds up its electricity', async () => {
    const report = await whole(), { hours, finalEnergy: { detail: energy } } = report
    // Soft: a changed figure does not hide whether the balances still close.
    for (const [key, value] of Object.entries(recorded)) expect.soft(Math.abs(report[key].value / value - 1), key + ' is ' + report[key].value).toBeLessThan(tolerance)

    // Heat in W: the year of Bbio, then the year of DH.
    expect.soft(closure(hours.ledger, { gain: 1, 'need-heating': 1, 'need-cooling': -1, loss: -1, storage: -1, residual: 0, lighting: 0 })).toBeLessThan(1e-6)
    expect.soft(closure(hours.comfortLedger, { gain: 1, loss: -1, storage: -1, residual: 0 })).toBeLessThan(1e-6)
    // Air in kg/s.
    expect(hours.comfort).toHaveLength(8760)
    expect.soft(worst(hours.comfort.map(({ pressureResidualKgPerS }) => pressureResidualKgPerS))).toBeLessThan(1e-9)
    // Hot water in Wh: what goes into the tank, comes out, leaks and stays. Then the draws, with what the hour before left.
    expect(hours.energy).toHaveLength(8760)
    expect.soft(worst(hours.energy.map(({ storage: tank }) => tank.suppliedChargeWh - tank.deliveredDrawWh - tank.signedStandingLossWh -
      tank.capSinkWh - tank.storedEnergyChangeWh))).toBeLessThan(1e-6)
    expect.soft(worst(hours.energy.map(({ services: { ecs }, ecsWaterWh, ecsPipeLossWh, storage }, i) => Math.max(
      Math.abs(ecsWaterWh + ecsPipeLossWh + (hours.energy[i - 1]?.services.ecs.remainingWh ?? 0) - ecs.suppliedWh - ecs.remainingWh),
      Math.abs(ecs.suppliedWh - storage.deliveredDrawWh))))).toBeLessThan(1e-6)

    // Electricity by use, from the hours and from the year.
    const { consumed } = energy.annual.electricity, total = Object.values(consumed).reduce((sum, wh) => sum + wh, 0)
    for (const [use, wh] of Object.entries(consumed)) {
      expect.soft(hours.energy.reduce((sum, { electricityWh }) => sum + electricityWh[use], 0), use).toBeCloseTo(wh, 3)
    }
    expect.soft(total / 1000).toBeCloseTo(energy.electricityKWh, 6)
    expect.soft(energy.electricityKWh).toBeCloseTo(report.finalEnergy.value, 6)
    for (const use of ['heating', 'ecs', 'lighting', 'ventilationAuxiliary']) expect.soft(consumed[use], use).toBeGreaterThan(0)
  }, 120000)

  it('keeps its Bbio with other equipment, and has a lower DH with the fan than without', async () => {
    const report = await whole(), equipment = parts.filter(part => part.equipment).map(({ without }) => without)
    const bare = await simulate(valid(house(...equipment)), { indicators: ['bbio'] })
    expect(bare.bbio.value).toBe(report.bbio.value)
    const still = await simulate(valid(house(withoutFan)), { indicators: ['dh'] })
    expect(report.dh.value).toBeLessThan(still.dh.value)
  }, 120000)
})
