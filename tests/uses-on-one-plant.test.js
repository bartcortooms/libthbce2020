// Flats and a school on one boiler with one tank, and on one heat network (AMB-462). Everything is invented: no study with such a plant has been compared.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileBioclimatic, compileDeclaration, declaration, exampleCombi, exampleFloorPv, simulate, simulateUses, siteOf, teachingClimate } from '../dist/index.js'
import { flatsOf, onHeatNetwork } from './flats-fixture.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'
import { tankByHand } from './tank-by-hand.js'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { officeDhYear } from '../dist/method/simulation/office-dh.js'
import { officeEnergyYear } from '../dist/method/simulation/office-thc.js'
import { runZonesOfGroups } from '../dist/method/simulation/shared-zone-dh.js'

const climate = teachingClimate(siteOf(exampleCombi())), flats = 3
const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const tank = { tankId: 'tank', count: 1, volume: 500, maximumTemperature: 363.15, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4,
  chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }
const plantIn = study => study.installation.components.find(({ kind }) => /COMBI_BOILER|SUBSTATION/.test(kind))
const { installation: photovoltaic } = declaration(compile(exampleFloorPv(), teachingClimate(siteOf(exampleFloorPv())))).installation.components.find(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC')
const PROFILES = { dh: 'comfortProfile', thc: 'comparisonProfile' }

const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
/** Flats on a boiler, or on what `edit` makes of it. */
function homes({ edit = () => {}, profile, connection = 'ISOLATABLE', withTank = false } = {}) {
  const study = flatsOf(declaration(compile(exampleCombi(), climate)), flats), boiler = plantIn(study), { installation } = boiler
  Object.assign(installation, { homes: flats, servesOtherUses: true })
  Object.assign(installation.generator, { location: 'HEATED_VOLUME' })
  const control = without(installation.generationControl, 'constantWaterC')
  installation.generationControl = { ...control, kind: 'NETWORK_FOLLOWING' }
  installation.hydraulic.intergroup = { kind: 'SHARED_PIPES', homes: flats, heatedLengthM: 40, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, bufferThermalCoefficient: 1, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 30 }
  if (withTank) {
    delete installation.ecsOperatingWaterC
    delete installation.ecsOperatingWaterSource
    installation.tank = tank
    for (const equipment of [study.scenario.equipment, study.actualEquipment]) equipment.domesticHotWater = 'GAS_BOILER_STORAGE'
    boiler.hotWater.declaration.primaryNetwork = { kind: 'LOOP', homes: flats, heatedLength: 30, outsideLength: 0, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
  }
  study.installation.house.thc.seasonalNetworkConnections.connection = connection
  if (profile) for (const [key, name] of Object.entries(PROFILES)) study.installation.house[key][name] = profile
  edit(study)
  return study
}

const radiators = { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 60 }, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', designDropK: 10, nominalFlowM3PerHour: 2, residualFlowM3PerHour: 0, pumpPowerW: 40 }
const heatingEmitter = { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 } }
/** A school that has its heat and its hot water from the plant of these flats. */
function school(of, { usage = 5, edit = () => {}, sharedAs = true, hotWater = true } = {}) {
  const { installation, hotWater: water } = plantIn(of), { generator, tank: behind, ecsOperatingWaterC } = installation, declared = part(usage, { id: 'group-school', factor: 1 }), { officeEquipment: own } = declared
  const { generationId, kind, nominalPower } = generator, machine = without(generator, 'service', 'generatorId', 'generationId', 'groupId', 'productId', 'source', 'basis', 'kind', 'nominalPower'), { pipes, taps } = own.hotWater, others = without(pipes, 'temperature')
  const name = sharedAs ? { sharedAs: generationId, connection: of.installation.house.thc.seasonalNetworkConnections.connection } : {}, warm = { ...others, temperatureC: water.declaration.distributionTemperature }
  own.heatingEmitter = heatingEmitter
  own.heating = kind === 'HEAT_NETWORK_SUBSTATION' ? { kind: 'HEAT_NETWORK', ...name, restart: 'OPTIMIZER', substation: { ...machine, nominalPowerW: nominalPower }, radiators } : { kind: 'BOILER', ...name, restart: 'OPTIMIZER', boiler: { kind, nominalPower, ...machine }, radiators }
  if (hotWater) own.hotWater = behind ? { kind: 'TANK_OF_THE_BOILER', count: 1, volumeL: 500, maximumTemperatureC: 90, exchangerHeight: 0, loss: { status: 'CERTIFIED', wattsPerKelvin: 2.4 }, controller: { sensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } }, pipes: warm, taps }
    : { kind: 'FROM_THE_BOILER', boilerWaterC: ecsOperatingWaterC, pipes: warm, taps }
  const profile = of.installation.house.dh.comfortProfile
  if (profile && profile !== 'published') Object.assign(own, { comfortProfile: profile, energyProfile: profile })
  delete own.start
  const [zone] = declared.building.zones
  zone.id = zone.groups[0].zoneId = 'zone-school'
  Object.assign(declared.building, { location: of.building.location })
  edit(declared)
  return declared
}
const use = (id, study) => ({ id, zones: [{ groups: [study] }] })
const pair = (options, ofSchool) => { const of = homes(options); return [use('homes', compileDeclaration(of, climate)), use('school', compileBioclimatic(school(of, ofSchool), climate))] }
const groupsOf = ({ uses }) => uses.map(({ zones: [{ groups: [group] }] }) => group)

/** One service of the plant in an hour: what the three flats and the school ask, get and burn. */
const sharesOf = ([flat, rooms], key) => {
  const [asked, given] = key === 'heating' ? [rooms.heatingAskedWh, rooms.heatingGivenWh] : [rooms.hotWaterWh, rooms.hotWaterGivenWh]
  return { asked: [flats * flat.services[key].freshWh, asked], given: [flats * (key === 'heating' ? flat.services.heating.suppliedWh : flat.storage.baseChargeWh), given],
    burnt: [flats * flat.gasWh[key], rooms.gasWh[key === 'ecs' ? 'hotWater' : key]], electricity: [flats * flat.electricityWh[key], rooms.uses[key === 'ecs' ? 'hotWater' : key]] }
}

describe('flats and a school on one boiler with one tank, always connected', () => {
  let report, rows
  beforeAll(async () => {
    // Without pipes to its taps, the school asks for the heat in the water at the taps.
    report = await simulateUses(pair({ withTank: true, connection: 'PERMANENT' }, { edit: ({ officeEquipment: own }) => { own.hotWater.pipes.lengthM = 0 } }), { hours: 'all' })
    const [flat, rooms] = groupsOf(report)
    expect([flat.dh, rooms.dh, report.cep, report.cepNr].map(({ status, reasons }) => reasons ?? status)).toEqual(Array(4).fill('computed'))
    rows = flat.hours.energy.map((hour, i) => [hour, rooms.hours.office[i]])
  }, 180000)

  it('have one tank, which follows the equations with the draws of both, also in the holidays', () => {
    const hours = rows.map(([flat, rooms]) => ({ heatingAuthorized: flat.heatingAuthorized, services: { ecs: { freshWh: flats * flat.services.ecs.freshWh + rooms.hotWaterWh } },
      hotWaterLoop: { insideLossWh: flats * flat.hotWaterLoop.insideLossWh, outsideLossWh: 0 }, storage: { baseChargeWh: flats * flat.storage.baseChargeWh + rooms.hotWaterGivenWh } }))
    let drawn = 0
    for (const { i, request, water } of tankByHand({ hours, coldC: hour => climate.hour('Th-BC', hour).coldWaterC, tank, homes: 1 })) {
      const [{ storage }, { hotWaterWh }] = rows[i]
      storage.zoneTemperaturesC.forEach((t, z) => near(t, water[z], `zone ${z + 1} in hour ${i}`, 1e-8))
      near(hours[i].storage.baseChargeWh, request, 'charge in hour ' + i, 1e-8)
      if (hotWaterWh > 0) drawn++
    }
    expect(drawn).toBeGreaterThan(500)
    expect(drawn).toBeLessThan(3000)
  })

  it('divide the gas and the electricity by what each asks in the hour (Eqs. 996 to 998)', () => {
    const shared = { heating: 0, ecs: 0 }
    for (const [i, row] of rows.entries()) for (const key of ['heating', 'ecs']) {
      const { asked, given, burnt, electricity } = sharesOf(row, key), all = asked[0] + asked[1]
      if (all === 0) continue
      for (const [name, both] of Object.entries({ given, burnt, electricity })) near(both[1], (both[0] + both[1]) * asked[1] / all, `${name}, ${key} in hour ${i}`, 1e-8)
      if (asked[0] > 0 && asked[1] > 0) shared[key]++
    }
    expect(shared.heating).toBeGreaterThan(100)
    expect(shared.ecs).toBeGreaterThan(300)
  })

  it('count what each uses in the Cep of the building', () => {
    const [homesUse, schoolUse] = report.uses
    expect(report.cep.value).toBeCloseTo((homesUse.areaM2 * homesUse.cep.value + schoolUse.areaM2 * schoolUse.cep.value) / report.areaM2, 9)
    expect(groupsOf(report)[1].office.finalEnergy.detail.fuel.hotWaterKWh).toBeCloseTo(rows.reduce((sum, [, { gasWh }]) => sum + gasWh.hotWater, 0) / 1000, 6)
  })
})

describe('a plant that no other use asks for anything', () => {
  const none = { zone: { homes: 1, homesTogether: 1, areaShare: 1, withUses: true } }
  /** Runs a year of a group alone, with an answer for what it asks of the plant. */
  const alone = year => runZonesOfGroups([{ groupId: 'group-school', homes: 1, year, endAir: ({ endAir }) => endAir, within: body => body() }], [{ places: [0] }], [[0]])[0]
  it.each(['published', 'closest'])('is that of the school by itself: %s', profile => {
    const of = homes({ withTank: true, profile }), weather = weatherFor(climate), own = school(of, { sharedAs: false }), { prepared: { building } } = planOf(compileBioclimatic(own, climate)), equipment = own.officeEquipment
    const { installation, hotWater: { declaration: { distributionTemperature: departureC } } } = plantIn(of), plant = { ...none, machines: { generator: installation.generator, bufferFactor: installation.unheatedBufferFactor, hotWater: { departureC, tank } } }
    for (const [name, year, of] of [['dh', officeDhYear, ({ count }) => [count.degreeHours]], ['thc', officeEnergyYear, ({ uses }) => Object.values(uses)]]) {
      const input = { building, weather: weather[name].data, equipment }, [one, other] = [year(input), year({ ...input, among: { zoneAreaM2: 1, onTanksM2: 1, onHeatersM2: 1, plant } })].map(begun => of(alone(begun)))
      one.forEach((value, i) => near(other[i], value, `${name} ${i}`))
      expect(one.some(value => value > 0)).toBe(true)
    }
  }, 120000)
})

describe('flats and a school on one heat network, under the same solar panels', () => {
  it('divide the heat that is bought, and the panels, in every hour', async () => {
    const edit = study => { onHeatNetwork(study); study.installation.components.push({ id: 'photovoltaic', kind: 'BUILDING_PHOTOVOLTAIC', installation: { ...photovoltaic, homes: flats } }); study.installation.services.LOCAL_PRODUCTION = 'photovoltaic' }
    // The network does not make the hot water of the school.
    const report = await simulateUses(pair({ edit, profile: 'closest' }, { hotWater: false, edit: ({ officeEquipment: own }) => { own.photovoltaic = photovoltaic } }), { indicators: ['cep'], hours: 'all' }), [flat, rooms] = groupsOf(report)
    expect([report.cep.status, rooms.dh, flat.dh]).toEqual(['computed', undefined, undefined])
    let both = 0, covered = 0
    flat.hours.energy.forEach((hour, i) => {
      const row = rooms.hours.office[i], asked = [flats * hour.services.heating.freshWh, row.heatingAskedWh], bought = [flats * hour.networkHeatWh.heating, row.networkHeatWh]
      if (asked[0] + asked[1] > 0) near(bought[1], (bought[0] + bought[1]) * asked[1] / (asked[0] + asked[1]), 'network in hour ' + i, 1e-8)
      if (asked[0] > 0 && asked[1] > 0) both++
      const { selfConsumedWh, householdWh } = hour.photovoltaic, used = householdWh + Object.values(hour.electricityWh).reduce((sum, value) => sum + value, 0)
      near(selfConsumedWh, row.coveredShare * used, 'panels in hour ' + i, 1e-8)
      if (selfConsumedWh > 0) covered++
    })
    expect(both).toBeGreaterThan(100)
    expect(covered).toBeGreaterThan(3000)
  }, 180000)
})

describe('a plant that is not described alike', () => {
  const refused = (given, options = { indicators: ['dh'] }) => expect(simulateUses(given, options)).rejects
  it('is refused, with what differs', async () => {
    // The fast calculation knows no common plant, for DH neither.
    const fast = await loadFast()
    for (const indicator of ['dhUses', 'cepUses']) expect(fast[indicator](pair())).toMatchObject({ refused: 'EQUIPMENT', reason: expect.stringContaining('boilers or a heat network') })
    const change = edit => pair({ withTank: true }, { edit: ({ officeEquipment: own }) => edit(own) })
    await refused(change(({ heating }) => { heating.boiler.nominalPower += 1 })).toThrow(/common boilers or substations.*same words/)
    await refused(change(({ heating }) => { heating.sharedAs = 'another' })).toThrow(/No other use of the building has equipment with this name/)
    await refused(change(({ heating }) => { heating.connection = 'PERMANENT' })).toThrow(/PERMANENT or ISOLATABLE, the same in all/)
    await refused(change(({ heating }) => { heating.constantWaterC = 60 })).toThrow(/one temperature of its water/)
    await refused(change(({ hotWater }) => { hotWater.volumeL = 400 })).toThrow(/describe the same tank/)
  })
  it('is refused for the flats by themselves, which keep their Bbio, and for flats that do not say it', async () => {
    const marked = homes({ withTank: true }), study = compileDeclaration(marked, climate), fast = await loadFast(), alone = 'simulateUses calculates them together'
    const { bbio, dh, cep } = await simulate(study, { indicators: ['bbio', 'dh', 'cep'] })
    expect([bbio.status, fast.bbio(study).bbio]).toEqual(['computed', expect.closeTo(bbio.value, 6)])
    for (const { status, reasons } of [dh, cep]) expect([status, reasons[0].message]).toEqual(['unsupported', expect.stringContaining(alone)])
    for (const found of [fast.dh(study), fast.cep(study)]) expect(found).toMatchObject({ refused: 'EQUIPMENT', reason: expect.stringContaining('boilers or a heat network of several uses') })
    const silent = homes({ withTank: true })
    delete plantIn(silent).installation.servesOtherUses
    await refused([use('homes', compileDeclaration(silent, climate)), use('school', compileBioclimatic(school(silent), climate))]).toThrow(/Give servesOtherUses: true/)
    await refused([use('homes', study), use('school', compileBioclimatic(school(marked, { sharedAs: false }), climate))]).toThrow(/No other use of the building has equipment with this name/)
  }, 60000)
  it('is refused for a school by itself, and without a word on its networks', async () => {
    const own = school(homes({ withTank: true })), study = compileBioclimatic(own, climate), { dh, office } = await simulate(study, { indicators: ['dh', 'cep'] })
    for (const { status, reasons } of [dh, office.cep]) expect([status, reasons[0].message]).toEqual(['unsupported', expect.stringContaining('simulateUses calculates them together')])
    expect(() => compileBioclimatic(school(homes(), { edit: ({ officeEquipment: { heating } }) => { delete heating.connection } }), climate)).toThrow(/Give this with sharedAs/)
  }, 60000)
})
