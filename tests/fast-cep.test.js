// The fast Cep and Cep,nr of fast/ beside the library (docs/fast.md). `npm run fast:compare-cep` does the same for as many random houses as you like.
import { describe, expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { nameInEngine, numbersOfCep, preparedCep, rulesOfCep, supportedCep } from '../fast/bridge/index.js'
import { compareCep, randomEnergy } from '../fast/bridge/test/compare-cep.js'
import { besides, boilers, compareCepBuilding, ducts, electricCoils, fanned, humidified, machines, network, parts, randomOffices, small, supplied, tanksOfParts, twoSources, twoUnits, withUnits } from '../fast/bridge/test/compare-cep-buildings.js'
import { compareBuilding } from '../fast/bridge/test/compare-buildings.js'
import { compareDhBuilding } from '../fast/bridge/test/compare-dh-buildings.js'
import { officeGroups } from '../fast/bridge/test/compare-office-groups.js'
import { withPlants } from '../fast/bridge/test/plants.js'
import { withScreens } from '../fast/bridge/test/random-blinds.js'
import { instantHouse } from '../fast/bridge/test/random-instant.js'
import { yearsAt } from '../fast/bridge/test/compare-dh.js'
import { fast, T } from '../fast/bridge/test/compare.js'
import { prepareDirectJouleTankHour } from '../dist/method/simulation/dh-direct-joule-tank-hour.js'
import { expectSameInFast } from './fast-beside-library.js'
import { addBoilerBehind, flatsOf, pumpIn } from './flats-fixture.js'
import { climateOfGroups, groupDeclaration } from './groups-fixture.js'
import { turnWindows } from './turned-windows.js'
import { component } from './rsee-homes.js'
import { compile, compileBioclimatic, compileDeclaration, declaration, exampleFloorCooling, exampleFloorPv, exampleHouse, officialDifferences, simulate, simulateGroups, siteOf, teachingClimate, withBbioProfile, withEnergyProfile } from '../dist/index.js'

const both = ['published', 'closest']
/** Each item with one of the two, in turn: every rule also has a test by itself below. */
const inTurn = items => items.map((item, i) => [item, both[i % 2]])
const example = kind => { const house = exampleHouse(kind); return compile(house, teachingClimate(siteOf(house))) }
/** The electric tank stands beside the heated rooms. */
function tankOutside(study) {
  const full = declaration(study), { installation: { components, house }, building: { zones: [{ usage, groups: [group] }] } } = full
  const { system, start } = components.find(({ kind }) => kind === 'DIRECT_JOULE_TANK_HOT_WATER'), place = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.4 }
  system.location = { ...place, source: 'test' }
  system.secondary.outsidePipe = { length: 1 }
  system.tank.position = place
  // Its losses warm no room, before the first hour neither.
  const tank = prepareDirectJouleTankHour(system, 'TH_C', { group, usage }).initialCheckpoint()
  start.thc.directJouleTank = tank
  house.thc.initialCheckpoint.state.recoveredWaterHeat = tank.tankRecoveredForNextHour
  return compileDeclaration(full, study.climate)
}
/** The heat pump water heater has a compressor of variable speed. */
const varies = ({ installation: { components } }) => Object.assign(components.find(({ kind }) => kind === 'THERMODYNAMIC_WATER_HEATER').system.generator,
  { compressorControl: 'VARIABLE', continuous: { status: 'CERTIFIED', minimumLoadingRatio: 0.3, copRatioAtMinimum: 1.1 } })
const random = async (seed, air, more, change) => { const full = randomEnergy(seed, air, more); change?.(full); return compileDeclaration(full, await yearsAt(full)) }
/** kWh/m² between the two when each hour starts from the library. */
async function agree(study) {
  const found = await compareCep(study, 1e-6)
  expect(found.library ?? found.refused).toBeUndefined()
  expect(found.ledResult).toBeLessThan(1e-8)
  expect(found.first).toBeUndefined()
}

describe('the fast Cep agrees with the library', () => {
  for (const kind of ['electric', 'air-air', 'electric-pv', 'air-water', 'gas', 'double-flow']) for (const profile of both) {
    // Closest to official results, the air around such a tank is at 20 °C only in the heated volume.
    const outside = kind === 'electric-pv' && profile === 'closest'
    it(`example ${kind}, ${profile}${outside ? ', with its tank outside' : ''}`, () => agree(withEnergyProfile(outside ? tankOutside(example(kind)) : example(kind), profile)))
  }
  // A heat pump with its tank, panels and extraction, in a house with plants on its walls; the same with balanced ventilation; a boiler with a heat pump for the water and extraction
  // by humidity; a heat pump that blows warm air, with a heat pump of variable speed for the water, extraction by humidity and panels.
  for (const [[seed, air, change], profile] of inTurn([[25, 'extract', full => expect(withPlants(full)).toBeGreaterThan(0)], [27, 'balanced'], [19, 'humidity'], [24, 'humidity', varies]])) {
    it(`random house ${seed}, ${profile}`, async () => agree(withEnergyProfile(await random(seed, air, undefined, change), profile)))
  }
})

describe('a heat pump beside another heater for the water, an element in a tank, and a boiler for both, agree with the library', () => {
  for (const profile of both) it(`a heated floor and a heat pump water heater with an element, ${profile}`, () => {
    const house = exampleFloorPv()
    return agree(withEnergyProfile(compile(house, teachingClimate(siteOf(house))), profile))
  })
  // A tank that the heat pump of the rooms warms, with an element by day; a heat pump on radiators and another for the water, with an element at all times;
  // a gas boiler that also makes the hot water.
  for (const [seed, profile] of inTurn([1, 11, 17])) {
    it(`random house ${seed}, ${profile}`, async () => agree(withEnergyProfile(await random(seed, undefined, 'pumps'), profile)))
  }
})

describe('an electric heater behind a weak heat pump agrees with the library', () => {
  // A heat pump for the rooms alone, and one with a tank.
  for (const [seed, profile] of inTurn([2, 1])) {
    it(`random house ${seed}, ${profile}`, async () => {
      const study = withEnergyProfile(await random(seed, undefined, 'pumps backup'), profile)
      await agree(study)
      const { heating } = fast.cep(study).bought, without = ({ installation: { components } }) => components.forEach(each => { delete (each.system ?? each).heatingBackup })
      const alone = withEnergyProfile(await random(seed, undefined, 'pumps backup', without), profile)
      expect(heating).toBeGreaterThan(fast.cep(alone).bought.heating)
    })
  }
})

describe('several equal machines agree with the library', () => {
  // Heat pumps with a tank beside air conditioners, and one kind of machine that heats and cools.
  for (const [[seed, more], profile] of inTurn([[1, 'pumps cooled several'], [2, 'cooled several']])) {
    it(`random house ${seed}, ${more}, ${profile}`, async () => {
      const full = randomEnergy(seed, undefined, more), study = withEnergyProfile(compileDeclaration(full, await yearsAt(full)), profile)
      await agree(study)
    })
  }
})

describe('one machine for the air of the rooms and the hot water agrees with the library', () => {
  // It heats beside another machine that cools, and it heats and cools (AMB-291 and AMB-300).
  for (const [seed, profile] of inTurn([34, 24])) {
    it(`random house ${seed}, ${profile}`, async () => agree(withEnergyProfile(await random(seed, undefined, 'cooled together'), profile)))
  }
})

describe('an electric heater without a tank agrees with the library', () => {
  for (const profile of both) it(`beside electric heaters, ${profile}`, () => {
    const house = instantHouse(exampleHouse('electric'))
    return agree(withEnergyProfile(compile(house, teachingClimate(siteOf(house))), profile))
  })
  // Beside a gas boiler and beside electric heaters.
  for (const [seed, profile] of inTurn([0, 4, 7])) {
    it(`random house ${seed}, ${profile}`, async () => agree(withEnergyProfile(await random(seed, undefined, 'instant'), profile)))
  }
})

it('takes the other name of a site with ordinary wind, and no first hours after the year change the result', async () => {
  const published = example('air-air'), full = globalThis.structuredClone(declaration(published))
  for (const part of ['dh', 'thc']) full.installation.house[part].windExposure = { kind: 'SOURCE_NORMAL_SCREENING' }
  full.installation.house.thc.heatingScenarioTail.selectors = [1, 0, -1, 0, 1, 1]
  const study = compileDeclaration(full, published.climate)
  expect(fast.cep(study)).toEqual(fast.cep(published))
  await agree(study)
})

describe('a cooled house agrees with the library', () => {
  for (const profile of both) it(`a heated floor and an air conditioner, ${profile}`, () => {
    const house = exampleFloorCooling()
    return agree(withEnergyProfile(compile(house, teachingClimate(siteOf(house))), profile))
  })
  // The heat pump that heats the rooms also cools them, behind Venetian blinds with screens against glare; a machine of its own beside electric heaters, with a speed that varies and without a clock; the same, on or off.
  for (const [seed, profile] of inTurn([24, 7, 11])) {
    it(`random house ${seed}, ${profile}`, async () => agree(withEnergyProfile(await (seed === 24 ? random(seed, undefined, 'cooled blinds', full => withScreens(full.building)) : random(seed, undefined, 'cooled')), profile)))
  }
})

// Offices with fan coils that machines on outdoor air warm and cool through pipes. The unit of the second also blows air of the rooms in again (type 2).
// Each has two sets of fan coils, a heated floor and an electric heater. In 8 the machines cool the fresh air too, and the warmest of their two waters counts (Eq. 1011, AMB-423).
describe('offices whose machines warm and cool water agree with the library', () => {
  it.each([[8, 'closest'], [2, 'published']])('invented offices %i, %s', async (seed, profile) => {
    const [[, by]] = await Array.fromAsync(parts(seed, 1)), found = await compareCepBuilding(by(profile), 1e-6)
    expect(found.library ?? found.reason).toBeUndefined()
    expect(found.result).toBeLessThan(1e-6)
    expect(found.first).toBeUndefined()
  })
})

// The coils of an air handling unit heat the rooms, by the flow of its air in 2, where they cool them too, and by its temperature in 3 (AMB-658). Neither blows any air in an empty hour until the rooms ask for heat. 22 shows that the DH calculates such an hour twice: with one calculation it was 0.1 °C·h off.
it.each([[2, 'published'], [3, 'closest']])('offices that a ventilation unit heats with its air agree with the library, %i, %s', async (seed, profile) => {
  const [[, by]] = await Array.fromAsync(supplied(seed, 1)), found = await compareCepBuilding(by(profile), 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  if (seed === 2) return
  const [[, other]] = await Array.fromAsync(supplied(22, 1))
  expect((await compareDhBuilding(other(profile))).result).toBeLessThan(1e-7)
}, 60_000)

// Beside it stand fan coils that dry the air after the unit, a heated floor and an electric heater in 0, and the electric heater alone in 2. In 4 the fan coils only heat and the unit only cools.
it.each([[0, 'published'], [2, 'closest'], [4, 'closest']])('offices with a ventilation unit for a part of the heat and the cold agree with the library, %i, %s', async (seed, profile) => {
  const [[, by]] = await Array.fromAsync(besides(seed, 1)), found = await compareCepBuilding(by(profile), 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  if (seed === 0) expect((await compareDhBuilding(by(profile))).result).toBeLessThan(1e-7)
}, 60_000)

// Each unit has a pump and pipes of its own (AMB-573). In 11 machines warm and cool the air of the first and only cool that of the second.
it('offices with coils on water in two ventilation units agree with the library', async () => {
  const [[, by]] = await Array.fromAsync(twoUnits(11, 1)), study = by('published'), found = await compareCepBuilding(study, 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(study)).result).toBeLessThan(1e-7)
}, 60_000)

// Electric heaters behind the machines of both (AMB-680). In 0 the machines also warm a tank. In 1 electric heaters without a tank make the hot water, and are too small in some hours (AMB-681).
it.each([[0, 'closest'], [1, 'published']])('small offices with electric heaters behind their machines agree with the library, %i, %s', async (seed, profile) => {
  const [[, by]] = await Array.fromAsync(small(seed, 1)), study = by(profile), found = await compareCepBuilding(study, 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(study)).result).toBeLessThan(1e-7)
}, 60_000)

// The air of two or three sets of ducts on each side of a unit cools off in each by itself, and has its own density at their end (AMB-420, Eqs. 562 to 564). In 2 one duct with the mean share would be 0.13 kWh/m² and 16 °C·h off. The unit of 13 blows air of the rooms in again, and each set has its own least fresh air (Eq. 433).
it.each([[2, 'published'], [13, 'closest']])('offices with several sets of ducts in their ventilation unit agree with the library, %i, %s', async (seed, profile) => {
  const [[, by]] = await Array.fromAsync(ducts(seed, 1)), study = by(profile), found = await compareCepBuilding(study, 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(study)).result).toBeLessThan(1e-7)
}, 60_000)

// Offices and higher education have the first day of cooling of `closest` under a name of its own in the engine, and primary schools have the text (AMB-590).
it.each([[1, '_IN_OFFICES_AND_UNIVERSITIES'], [2, undefined], [4, '_IN_OFFICES_AND_UNIVERSITIES']])('the first day of cooling of cooled offices and teaching agrees with the library, %i', async (seed, name) => {
  const offices = withUnits(seed), climate = await yearsAt(offices), rule = 'hypotheses:cooling-start'
  const [text, study] = ['published', rule].map(energyProfile => compileBioclimatic({ ...offices, officeEquipment: { ...offices.officeEquipment, energyProfile } }, climate)), found = await compareCepBuilding(study, 1e-4)
  expect(rulesOfCep(preparedCep(study)).filter(id => id.startsWith('COOLING_START'))).toEqual(name ? ['COOLING_START_THRESHOLD' + name] : [])
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  // A later start, so less cold.
  // Cooled rooms have a DH too, and not 0.
  expect(fast.cep(study).dh).toBe(fast.dh(study).dh)
  if (name) expect(fast.cep(study).bought.cooling).toBeLessThan(fast.cep(text).bought.cooling - 0.5)
  else expect(found.fast).toBe(fast.cep(text).cep)
  expect((await compareBuilding(withBbioProfile(study, rule))).points).toBeLessThan(1e-9)
}, 60_000)

// Electricity warms the fresh air, beside machines that warm the rooms with water (AMB-660).
it('offices with an electric coil in their ventilation unit agree with the library', async () => {
  const [[, by]] = await Array.fromAsync(electricCoils(3, 1)), study = by('published'), found = await compareCepBuilding(study, 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(study)).result).toBeLessThan(1e-7)
}, 60_000)

// In 0 electricity keeps frost out and a heat network warms the air behind the exchanger. In 1 it is the other way round.
it.each([[0, 'closest'], [1, 'published']])('offices with one coil on water and one with electricity in a unit agree with the library, %i, %s', async (seed, profile) => {
  const [[, by]] = await Array.fromAsync(twoSources(seed, 1)), study = by(profile), found = await compareCepBuilding(study, 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(study)).result).toBeLessThan(1e-7)
}, 60_000)

// Steam on electricity in 0, on the water of a coil in 1, and water that evaporates in 2 (AMB-661).
it.each([[0, 'published'], [1, 'closest'], [2, 'published']])('offices with a humidifier for winter agree with the library, %i, %s', async (seed, profile) => {
  const [[, by]] = await Array.fromAsync(humidified(seed, 1)), study = by(profile), found = await compareCepBuilding(study, 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(study)).result).toBeLessThan(1e-7)
}, 60_000)

// Ceiling fans with a thermostat in 1, an office, and a fully automatic control in 2, a canteen (§8.32, AMB-659).
it.each([[1, 'closest'], [2, 'published']])('ceiling fans in a building without homes agree with the library, %i, %s', async (seed, profile) => {
  const [[, by]] = await Array.fromAsync(fanned(seed, 1)), study = by(profile), found = await compareCepBuilding(study, 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(study)).result).toBeLessThan(1e-7)
  const hours = (await simulate(study, { indicators: ['cep'], hours: 'all' })).hours.office.filter(({ ceilingFansWh }) => ceilingFansWh > 0)
  expect(hours.length).toBeGreaterThan(10)
  for (const { uses, ceilingFansWh } of hours) expect(uses.ventilation).toBeGreaterThanOrEqual(ceilingFansWh)
}, 60_000)

// The machine makes the hot water first, then cold, then heat, and rests with another power while it cools.
it('offices with one machine for the floor, the tank and the cooling agree with the library', async () => {
  const [[, by]] = await Array.fromAsync(machines(0, 1)), found = await compareCepBuilding(by('closest'), 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(by('closest'))).result).toBeLessThan(1e-7)
})

// The part of a tank that an element warms is in the random houses and in the care home below.
it('flats whose boiler warms 30 % of two tanks behind a heat pump agree with the library', async () => {
  const flats = flatsOf(declaration(example('air-water')), 4), pump = pumpIn(flats)
  Object.assign(pump.system, { homes: 4, tanks: 2 })
  pump.system.heatPump.heating.identicalMachines = 2
  delete pump.start.thc.connected.storage
  addBoilerBehind(pump)
  const { storage } = pump.system
  storage.controller = { ...storage.controller, programming: 'NIGHT_ONLY' }
  storage.backup.heatedFraction = { status: 'ENTERED', fraction: 0.3 }
  await expectSameInFast(await simulate(compileDeclaration(flats, teachingClimate(siteOf(flats))), { indicators: ['dh', 'cep'] }), flats)
})

// 0 is a care home with radiators and an element that warms 99 % of the tank. 1 has two machines, several circuits and water of one temperature.
it.each([0, 1])('machines that warm several circuits and a tank agree with the library, invented building %i', async seed => {
  const [[, by]] = await Array.fromAsync(tanksOfParts(seed, 1)), found = await compareCepBuilding(by('closest'), 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
  expect((await compareDhBuilding(by('closest'))).result).toBeLessThan(1e-7)
})

// Closest to official results the leak of its roof stands at the top of a zone above 15 m (AMB-679). `tests/fast.test.js` has the Bbio of three groups.
describe('offices of 24 m agree with the library, with the leak of their roof at 15 m and at the top', () => {
  const tall = async declared => {
    for (const { building } of declared) Object.assign(building.zones[0].infiltrationGeometry, { hZone: 24, pressureHeightBand: 'FROM_15_TO_50_M' })
    const climate = await yearsAt(declared[0])
    return profile => declared.map(one => compileBioclimatic({ ...one, officeEquipment: { ...one.officeEquipment, comfortProfile: profile, energyProfile: profile } }, climate))
  }
  const rule = 'hypotheses:roof-leak'
  it('one group, in Bbio, DH and Cep', async () => {
    const by = await tall([randomOffices(0)]), [study] = by(rule), { dh, cep } = fast.cep(by('published')[0])
    const found = [await compareBuilding(withBbioProfile(study, rule)), await compareDhBuilding(study), await compareCepBuilding(study, 1e-6)]
    expect(found[0].points).toBeLessThan(1e-9)
    for (const { result } of found.slice(1)) expect(result).toBeLessThan(1e-7)
    // More air enters low and leaves at the top: cooler in summer, and more heating.
    expect(found[0].value).toBeGreaterThan(fast.bbio(study).bbio)
    expect(found[1].value).toBeLessThan(dh)
    expect(found[2].value).toBeGreaterThan(cep)
  })
  it('two groups that share their air, in DH and Cep', async () => {
    const { declared, options } = officeGroups(1), by = await tall(declared), studies = by(rule)
    const library = await simulateGroups(studies, { ...options, indicators: ['dh', 'cep'] }), own = fast.cepGroups(studies, options)
    expect(own.cep).toBeCloseTo(library.cep.value, 7)
    fast.dhGroups(studies, options).groups.forEach(({ dh }, i) => expect(dh).toBeCloseTo(library.groups[i].dh.value, 7))
    expect(own.cep).toBeGreaterThan(fast.cepGroups(by('published'), options).cep)
  })
})

// The network also warms the fresh air of the ventilation unit. In 14 that decides when the heating season ends, in the DH too (Eq. 2499, AMB-412). In 17 the unit has a heat exchanger and stands still at night.
describe('offices and schools on a heat network agree with the library', () => {
  it.each([[14, 'published'], [17, 'closest']])('invented building %i, %s', async (seed, profile) => {
    const [[, by]] = await Array.fromAsync(network(seed, 1)), found = await compareCepBuilding(by(profile), 1e-6)
    expect(found.library ?? found.reason).toBeUndefined()
    expect(found.result).toBeLessThan(1e-6)
    expect(found.first).toBeUndefined()
    if (seed === 14) expect((await compareDhBuilding(by(profile))).result).toBeLessThan(1e-7)
  })
})

// 2 burns gas and has a tank, which warms the rooms in the first hour already (AMB-650). 7 burns wood and has none.
describe('offices and schools with boilers for the rooms and the hot water agree with the library', () => {
  it.each([2, 7].flatMap(seed => ['published', 'closest'].map(profile => [seed, profile])))('invented building %i, %s', async (seed, profile) => {
    const [[, by]] = await Array.fromAsync(boilers(seed, 1)), found = await compareCepBuilding(by(profile), 1e-6)
    expect(found.library ?? found.reason).toBeUndefined()
    expect(found.result).toBeLessThan(1e-6)
    expect(found.first).toBeUndefined()
    if (seed === 2 || profile === 'closest') expect((await compareDhBuilding(by(profile))).result).toBeLessThan(1e-7)
  })
})

describe('a rule of the Cep by itself', () => {
  // Houses in which the rule makes a difference. 24 has panels and a heat pump water heater, and 17 a boiler that makes the hot water, which stands among the rooms in 47. In 134 the summer season begins while the heating runs, and in 5 the cooling season.
  const houses = { WINDOWS_ON_RETURN: 23, WINDOWS_IN_HEATING_SEASON: 23, ROOF_BY_SLOPE: 25, SMALL_HEAT_PUMP_IN_FROST: 25, HOUSE_HEIGHT_AS_ENTERED: 5, WINDOWS_TO_UNHEATED_SPACES: 5, ASSUMED_SHUTTER_LIMITS: 41, HOT_WATER_AT_FULL_LOAD: 17, BOILER_HEAT_BY_SERVICE: 47, BOILER_EFFICIENCY_IN_USE: 17, BOILER_ELECTRICITY_ON_ONE_LINE: 17, GAS_HEATER_WITHOUT_DEFAULT_LOSS: 2, HOT_WATER_TIME_PER_MACHINE: 25, WIND_SECTOR_LIMIT: 7, ROOF_WINDOWS_IN_WIND_SECTORS: 50, SEASON_AT_8_UTC: 35, SUMMER_SEASON_WITHOUT_COOLING: 134, WINDOWS_WITH_BOTH_SEASONS: 5, HEATING_START_SUM: 15, DOUBLE_FLOW_AIR_MASS: 3, EXCHANGER_RUNS_IN_FROST: 3 }
  const kinds = { 'cooling-standby': 'cooled', 'cooling-start': 'cooled', 'windows-both-seasons': 'cooled', 'hot-water-at-full-load': 'pumps', 'boiler-heat': 'pumps', 'boiler-efficiency': 'pumps', 'boiler-electricity': 'pumps', 'no-gas-default-loss': 'heater', 'hot-water-time-per-machine': 'several' }
  // These change nothing in a house. `npm run fast:compare-cep-buildings` has the first nine, in flats and offices. The tenth has the test of tall offices above. The others are about the common plant of flats.
  const ofBuildings = ['NO_ASSUMED_HOT_WATER', 'ROOM_DAYLIGHT_DIVIDED_TWICE', 'MEETING_ROOM_AT_500_LUX', 'NO_HALL_LIGHT', 'CAR_PARK_DETECTED_ALL_DAY', 'LIFT_TRIPS', 'EVAPORATION_AS_PRINTED', 'EXCHANGER_WITHOUT_BYPASS_STAYS_ON', 'DUCTS_LEAK_IN_EXTRA_VENTILATION', 'ROOF_LEAK_AT_ZONE_HEIGHT',
    'TANK_REFILLED_COLD', 'WOOD_BOILER_LOSS_OF_2012', 'WOOD_BOILER_IN_USE_OF_2012', 'DRAW_BY_THE_SECOND_TANK', 'TANK_EXCHANGER_BY_WHAT_IS_OWED']
  // An exchanger with a low efficiency hardly ever stops.
  const changes = { 'wind-sector-limit': turnWindows, frost: full => Object.assign(component(full, 'ventilation').system.exchanger, { efficiencyStatus: 'CERTIFIED', efficiency: 0.9 }) }
  const words = new Set(Object.keys(supportedCep).filter(id => ['engine', 'bridge'].includes(supportedCep[id]) && !ofBuildings.includes(id)).map(id => officialDifferences[id].words.cep))
  for (const word of words) it(word, async () => {
    const ids = Object.keys(officialDifferences).filter(id => officialDifferences[id].words.cep === word)
    const published = await random(houses[ids[0]] ?? 24, ['blown-air', 'frost'].includes(word) ? undefined : 'extract', kinds[word], changes[word]), study = withEnergyProfile(published, 'hypotheses:' + word)
    expect(Math.abs(fast.cep(study).cep - fast.cep(published).cep)).toBeGreaterThan(0.001)
    expect(rulesOfCep(preparedCep(study)).filter(id => !id.includes('=')).sort()).toEqual(ids.filter(id => supportedCep[id] === 'engine').flatMap(id => id === 'TANK_ROOM_20C' ? [id, 'ELECTRIC_TANK_ROOM_20C'] : [nameInEngine(id)]).sort())
    await agree(study)
  })
})

it('knows every rule of the register for the Cep', () => {
  for (const [id, { closest }] of Object.entries(officialDifferences)) if (closest.includes('cep')) expect(supportedCep).toHaveProperty(id)
})

describe('a refusal of the Cep', () => {
  const plain = kind => {
    const study = example(kind), { building: { zones: [zone], ...rest }, thc } = preparedCep(study)
    return { climate: study.climate, prepared: { building: { ...rest, zones: [{ ...zone }] }, thc: globalThis.structuredClone({ ...thc, weather: undefined }) } }
  }
  it.each([
    ['FANS', 'electric', thc => { thc.installedUses.ceilingFans = 'RESIDENTIAL_CEILING_FAN' }],
    ['EQUIPMENT', 'electric', thc => { thc.installedUses.parkingLighting = 'DECLARED' }],
    ['EQUIPMENT', 'electric', thc => { delete thc.directJouleTank; delete thc.initialCheckpoint.state.directJouleTank; thc.manualLogHeatingInstallation = {} }],
    ['EQUIPMENT', 'electric', thc => { delete thc.directJouleTank; delete thc.initialCheckpoint.state.directJouleTank }],
    ['SITE_WIND', 'electric', thc => { thc.windExposure = 'exposed' }],
    ['EQUIPMENT', 'electric-pv', thc => { thc.photovoltaic = { ...thc.photovoltaic, homes: 2 } }],
    ['EQUIPMENT', 'air-water', thc => { thc.sharedSystem = { ...thc.sharedSystem, heatingBackup: {} } }],
    ['VENTILATION', 'double-flow', thc => { thc.system.kind = 'FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY' }],
    ['UNKNOWN_FIELD', 'double-flow', thc => { thc.system.somethingNew = {} }],
    ['START', 'electric', thc => { thc.initialCheckpoint.state.restartHeatingTarget = 19 }],
    ['COOLING', 'electric', thc => { thc.cooling = {} }],
    ['COOLING', 'air-air', thc => { thc.cooling.distribution = 'DECLARED_COLD_WATER' }],
    ['COOLING', 'air-air', thc => { thc.generators = { ...thc.generators, cooling: { ...thc.generators.cooling, kind: 'SHARED_AIR_OUTDOOR_WATER' } } }],
    ['EQUIPMENT', 'air-air', thc => { thc.generators = { ...thc.generators, cooling: { ...thc.generators.cooling, others: [] }, heating: { ...thc.generators.heating, others: [] } } }],
    ['EQUIPMENT', 'air-air', thc => { for (const machine of Object.values(thc.generators)) machine.others = [{}] }],
    ['START', 'air-air', thc => { thc.initialCheckpoint.state.cooling.carry.remainingEnergy = 1 }],
    ['UNKNOWN_FIELD', 'electric', thc => { thc.somethingNew = {} }]
  ])('%s, %s', (code, kind, change) => {
    const { climate, prepared } = plain(kind)
    expect(numbersOfCep(prepared, climate).length).toBeGreaterThan(100)
    change(prepared.thc)
    expect(() => numbersOfCep(prepared, climate)).toThrow(expect.objectContaining({ name: 'Refused', code }))
  })
})

it('dries the air of offices at each coil behind a fan, one at 9 °C beside one that follows the need, and not where a unit has no fan', async () => {
  const declaration = withUnits(1), { heating } = declaration.officeEquipment, fans = { control: 'BY_HAND', highSpeedW: 200, middleSpeedW: 100, lowSpeedW: 20 }, air = { highSpeedM3PerHour: 1500, middleSpeedM3PerHour: 1000, lowSpeedM3PerHour: 600 }
  const set = (servedAreaRatio, own) => ({ ceilingBand: 'BELOW_4', heating: { ...heating.units[0].heating, servedAreaRatio }, cooling: { ...heating.units[0].cooling, servedAreaRatio }, ...own })
  heating.units = [set(0.3, { fans: { ...fans, ...air } }), set(0.2, { fans }), set(0.3)]
  expect((await compareCepBuilding(T.compileBioclimatic(declaration, await yearsAt(declaration)))).result).toBeLessThan(1e-7)
}, 60000)

it('the entry libthbce2020/fast gives the Cep of the report', async () => {
  const study = example('air-water'), report = await simulate(study, { indicators: ['cep', 'cepNr'] })
  const found = (await loadFast()).cep(study)
  expect(Object.keys(found)).toEqual(['cep', 'cepNr', 'dh', 'bought'])
  expect(found.cep).toBeCloseTo(report.cep.value, 4)
  expect(found.cepNr).toBeCloseTo(report.cepNr.value, 4)
})

// A house gives the engine the heat that its tank lost before the first hour. For flats and offices the engine works it out, so a difference in it stands in the first hour.
// The offices above have such a tank too. The lifts are those of lifts.test.js. They follow the movement of people, also when the light of the halls is left out.
it('two flats with an electric tank and three lifts agree with the library from the first hour, closest to official results', async () => {
  const flats = groupDeclaration('flats', 2, house => { Object.assign(house.ventilation.extract, { baseFlowM3PerHour: 180, peakFlowM3PerHour: 180 }) }), [{ id, dwellingInfo }] = flats.building.zones
  Object.assign(flats.installation.house.thc.installedUses, { occupantMobility: 'LIFTS', lifts: { zones: [{ id, numberOfDwellings: 2, averageDwellingArea: dwellingInfo.averageDwellingArea }],
    lifts: [
      { kind: 'GEARED', loadKg: 630, speedMPerS: 1, travelM: 15, floors: 5, balance: 0.5, standby: { powerW: 100, first: { dropW: 40, afterS: 120 }, second: { dropW: 30, afterS: 600 } } },
      { kind: 'GEARLESS', loadKg: 1000, speedMPerS: 1.6, travelM: 27, floors: 9, balance: 0.5, standby: 'DEFAULT' },
      { kind: 'HYDRAULIC', loadKg: 450, speedMPerS: 0.6, travelM: 8.4, floors: 3, balance: 'DEFAULT', standby: { powerW: 60 } }
    ].map((lift, i) => ({ id: 'lift-' + i, zones: [id], ...lift })) } })
  const found = await compareCepBuilding(withEnergyProfile(compileDeclaration(flats, climateOfGroups), 'closest'), 1e-6)
  expect(found.library ?? found.reason).toBeUndefined()
  expect(found.result).toBeLessThan(1e-6)
  expect(found.first).toBeUndefined()
})
