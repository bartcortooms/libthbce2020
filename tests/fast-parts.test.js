// Parts of a house that only some have, in the fast Bbio, DH and Cep beside the library (docs/fast.md).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compare } from '../fast/bridge/test/compare.js'
import { compareCep, randomEnergy } from '../fast/bridge/test/compare-cep.js'
import { compareDh, yearsAt } from '../fast/bridge/test/compare-dh.js'
import { comparePlant } from '../fast/bridge/test/compare-plants.js'
import { compile, compileDeclaration, compileShape, declaration, exampleAirUnit, exampleCombi, exampleExtractWater, exampleGroundCooling, exampleGroundSource, exampleLogs, exampleSolarWater, siteOf, teachingClimate, withBbioProfile, withComfortProfile, withEnergyProfile } from '../dist/index.js'

const both = ['published', 'closest']
/** Each hour from the state of the library: points of Bbio, °C·h or kWh/m². */
const indicators = [['Bbio', compare, withBbioProfile, 1e-8], ['DH', compareDh, withComfortProfile, 1e-6], ['Cep', compareCep, withEnergyProfile, 1e-8]]
function agrees(name, study, profiles = both) {
  for (const [indicator, run, withRules, limit] of indicators) for (const profile of profiles) it(`${name}, ${indicator}, ${profile}`, async () => {
    const found = await run(withRules(await study(), profile), 1e-6)
    expect(found.library ?? found.refused).toBeUndefined()
    expect(found.ledResult).toBeLessThan(limit)
    expect(found.first).toBeUndefined()
  })
}
/** Random houses that share a part, each with the rules of the text or with the closest ones, in turn. fast.test.js, fast-dh.test.js and fast-cep.test.js have every rule by itself. */
const inTurn = (seeds, study) => { for (const [i, seed] of seeds.entries()) agrees(`random house ${seed}`, () => study(seed), [both[i % 2]]) }
const compiled = async full => compileDeclaration(full, await yearsAt(full))

describe('boxes of roller shutters', () => {
  const house = boxes => {
    const full = randomEnergy(8), { envelope } = full.building, [{ id: windowId, groupId }] = envelope.windows
    if (boxes) envelope.vrBoxes = [
      { id: 'in-window', groupId, area: 0.6, uValue: 2, configuration: 'IN_WINDOW', windowId },
      { id: 'behind-lintel', groupId, area: 0.5, uValue: 1.4, configuration: 'BEHIND_LINTEL' },
      { id: 'towards-attic', groupId, area: 0.4, uValue: 1.4, configuration: 'BEHIND_LINTEL', bufferSpaceId: 'attic', bFactor: 0.6 }]
    return full
  }
  agrees('three boxes', () => compiled(house(true)))
  it('they lose heat', async () => {
    const [bare, boxed] = [await compare(await compiled(house(false))), await compare(await compiled(house(true)))]
    expect(boxed.value).toBeGreaterThan(bare.value + 1)
  })
})

describe('several fins and overhangs on one edge', () => agrees('of walls, a window and a bridge', () => {
  const full = randomEnergy(14), { envelope } = full.building, [width, height] = [3, 2]
  const fin = (side, depth, clearance, of = width) => ({ kind: 'vertical-' + side, depth, clearance, width: of }), overhang = (depth, clearance, of = width) => ({ kind: 'horizontal-head', depth, clearance, width: of, height, engineeringAssumption: 'AMB-043' })
  const masks = of => [fin('left', 1, 0.2, of), fin('left', 2, 1.5, of), fin('right', 0.5, 0, of), overhang(0.5, 0.1, of), overhang(1.5, 0.8, of)]
  for (const { opaqueSolar } of envelope.walls) if (opaqueSolar?.exposure === 'EXTERIOR') opaqueSolar.nearMasks = masks()
  // A window with a contour takes no other masks.
  const window = envelope.windows.find(({ inclination, revealNearMask }) => inclination === 90 && revealNearMask?.kind !== 'equivalent-contour-inclusive')
  window.baySolar.nearMasks = masks()
  const [{ radiation }] = envelope.linearThermalBridges
  envelope.linearThermalBridges[0].radiation = { sfC: 0.02, sfE: radiation.sfE ?? 0.02, mode: 'DETAILED', annexAzimuth: 30, inclination: 90, exposure: { kind: 'EXTERIOR' },
    masks: { kind: 'NEAR_AND_AZIMUTHAL', profile: 'VERTICAL', azimuthalMasks: [], nearMasks: masks(0.3) } }
  return compiled(full)
}))

describe('a described house', () => {
  // With an overhang, fins, a pergola, a garage, an attic and a Venetian blind. Its ceiling fans are not in the fast calculation.
  const text = readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8')
  const house = earth => {
    const target = JSON.parse(text)
    delete target.ceilingFanEnsemble
    target.scenario.actualEquipment.ceilingFans = 'NONE'
    if (earth) target.shape.earth = { floorThicknessM: 0.3, sides: [{ sideId: 'north', heightM: 0.8 }] }
    return compileShape(target, teachingClimate(siteOf(target)))
  }
  agrees('with overhangs', () => house(false))
  agrees('with soil against a wall', () => house(true))
  it('the soil counts', async () => {
    const [bare, dug] = [await compare(house(false)), await compare(house(true))]
    expect(Math.abs(dug.value - bare.value)).toBeGreaterThan(0.1)
  })
})

describe('ceiling fans', () => {
  // One type for the day and one for the night: by hand with automatic, automatic with by hand, and two thermostats. One fan: by hand or by thermostat
  // beside a heat pump with a tank, and automatic beside a boiler. One type for the night with a thermostat.
  inTurn([2, 15, 31, 8, 14, 13, 34], seed => compiled(randomEnergy(seed, undefined, 'fans')))
})

describe('a pellet stove beside electric heaters', () => {
  // Rooms out of its reach that share the heaters of the bedrooms, such rooms with heaters of their own, and none with solar panels.
  inTurn([0, 7, 15], seed => compiled(randomEnergy(seed, undefined, 'stove')))
})

describe('a gas water heater that stands alone', () => {
  // Too weak for some hours, in and outside the heated rooms, connected all the time or not.
  inTurn([2, 3, 10], seed => compiled(randomEnergy(seed, undefined, 'heater')))
})

/** An example house of the library in the climate of the tests. */
const exampleOf = house => compiled(declaration(compile(house, teachingClimate(siteOf(house)))))

describe('a gas boiler for the rooms and the hot water', () => {
  // Water as cool as its maker states, which only a rule closest to official results uses.
  agrees('one in a house', () => {
    const house = exampleCombi()
    house.installation.sharedGasHeatingInstallation.generator.lowestWaterC = 24
    return exampleOf(house)
  })
  it('two equal ones for the homes of two groups, closest', async () => {
    const { dh, cep, refused } = await comparePlant({ kind: 'boiler', equal: 2, inside: true }, { closest: true })
    expect(refused).toBeUndefined()
    expect(dh).toBeLessThan(1e-6)
    expect(cep).toBeLessThan(1e-8)
  })
})

describe('a stove for logs beside electric heaters', () => agrees('the example', () => exampleOf(exampleLogs())))

describe('a heat pump water heater on the air of the ventilation', () => {
  agrees('the example', () => exampleOf(exampleExtractWater()))
  // Little of the heat may be taken from the air, and its ducts pass through the cold.
  agrees('with too little air', () => {
    const house = exampleExtractWater(), { extractedAir } = house.installation.domesticHotWater.generator
    Object.assign(extractedAir, { lowestOutletC: 12, outsideDuctResistanceM2KPerW: 0.3, ductAmbientReductionFactor: 0.9 })
    return exampleOf(house)
  })
})

describe('a heat pump that blows warm air into some rooms beside electric heaters', () => agrees('the example', () => exampleOf(exampleAirUnit())))

/** An obstacle of this height in so many sectors of 10° around the south. */
const horizon = (sectors, degrees) => Array.from({ length: 36 }, (_, k) => Math.abs(k - 17.5) * 2 < sectors ? degrees : 0)

describe('a solar water heater', () => {
  agrees('the example', () => exampleOf(exampleSolarWater()))
  agrees('turned from the south behind a hill and trees, with other zones and an element that works at night', () => {
    const house = exampleSolarWater(), water = house.installation.domesticHotWater
    Object.assign(water.collectors, { azimuthDeg: 70, tiltDeg: 55, farMasks: { kind: 'DECLARED', verticalPlanes: [],
      azimuthalMasks: [{ kind: 'permanent', horizon: horizon(10, 25) }, { kind: 'deciduous', horizon: horizon(20, 40), vegetationStart: 2508, vegetationEnd: 7310 }] } })
    Object.assign(water.kit, { backupShare: 0.3, collectorAreaM2: 7, equivalentAreaM2: 5 })
    Object.assign(water.tank, { maximumTemperatureC: 62, exchangerHeightShare: 0.5 })
    water.controller = { programming: 'NIGHT_ONLY', hysteresis: { status: 'DECLARED', kelvin: 4 } }
    return exampleOf(house)
  })
})

describe('a heat pump on the ground', () => {
  const tested = { kind: 'DECLARED_COP', declaredCopPivot: 3.9, absorbedPowerPivotW: 1500 }
  agrees('the example', () => exampleOf(exampleGroundSource()))
  agrees('a short probe with a pump that follows the load', () => {
    const house = exampleGroundSource(), { hp } = house.installation
    Object.assign(hp.groundSource, { totalLengthM: 45, minimumGroundC: 4, coolingOfWater: { status: 'DECLARED', kelvin: 3 }, pump: { control: 'ON_DEMAND_VARIABLE_SPEED', powerW: 90 } })
    hp.heating.limits = { selector: 'EITHER', minimumSourceC: -6, maximumWaterC: 60 }
    return exampleOf(house)
  })
  agrees('pipes with refrigerant', () => {
    const house = exampleGroundSource(), { hp } = house.installation
    Object.assign(hp.groundSource, { kind: 'REFRIGERANT_PIPES_IN_GROUND', minimumGroundC: 3, maximumGroundC: 14, totalLengthM: 180 })
    for (const field of ['coolingOfWater', 'pump']) delete hp.groundSource[field]
    hp.heating.performance = hp.ecs.performance = tested
    return exampleOf(house)
  })
  // The flows on both sides of the exchanger differ here. Where they are equal, a rounding of the library changes its exchanger a little.
  agrees('a floor that the ground cools', () => {
    const house = exampleGroundCooling()
    house.installation.hp.groundCooling.exchanger.groundFlowM3PerHour = 1.1
    return exampleOf(house)
  })
})
