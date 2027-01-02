// The energy use of the invented office of the specification, in a whole year of Th-C with its own timetables, equipment and weather.
// spec/tools/join.py calculates that year from the text alone.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { compare, compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { calculateOfficeEnergyYear } from '../dist/method/simulation/office-thc.js'
import { office, equipment, read, weather } from './office-of-the-specification.js'

vi.mock('../dist/method/core/internal-gains/bureaux-scenario.js', async original =>
  (await import('./office-of-the-specification.js')).inventedTimetables(await original()))
const readings = vi.hoisted(() => ({ ofTheSpecification: true }))
vi.mock('../dist/method/core/seasonal/season-authorization-thb.js', async original => (await import('./readings-of-the-specification.js')).seasons(await original(), readings))
vi.mock('../dist/method/core/ventilation/dh-bay-opening-control.js', async original => (await import('./readings-of-the-specification.js')).windowsByHand(await original(), readings))
vi.mock('../dist/method/core/ventilation/office-ventilation.js', async original => (await import('./readings-of-the-specification.js')).frost(await original(), readings))
vi.mock('../dist/method/simulation/office-hot-water.js', async original => (await import('./readings-of-the-specification.js')).coldStart(await original(), readings))

const wanted = read('buildings/office-with-electric-radiators.json').calculations['Th-C']
const without = (from, key) => Object.fromEntries(Object.entries(from).filter(([name]) => name !== key))
const hours = []
let year, input, study
beforeAll(async () => {
  office.building.zones[0].groups[0].roomLighting.edition = 'FROM_MAY_2026'
  const climate = await loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year/weather.json', id: 'invented' }, thD: { csv: weather({ hotSpell: true }), source: 'spec/year/house-dh.json', id: 'invented' } })
  study = compileBioclimatic({ ...office, officeEquipment: equipment }, climate)
  const { building } = planOf(study).prepared
  input = { building, weather: weatherFor(climate).thc.data, equipment }
  year = calculateOfficeEnergyYear(input, hour => hours.push(hour))
}, 60000)

const count = test => hours.filter(test).length, kWh = value => hours.reduce((sum, hour) => sum + value(hour), 0) / 1000

it('has the hours and the sums of the specification', () => {
  const found = {
    'heating season': count(hour => hour.heatingSeason),
    'hours of a restart': count(hour => hour.restarting),
    'heating asked of the radiators, kWh': kWh(hour => hour.heatingAskedWh),
    'heating given by the radiators, kWh': year.heating / 1000,
    'hot water at the taps, kWh': kWh(hour => hour.hotWater.atTapsWh),
    'hot water asked of the tank, kWh': kWh(hour => hour.hotWater.atTapsWh + hour.hotWater.pipeLossWh),
    'hot water given by the tank, kWh': kWh(hour => hour.hotWater.drawnFromTanksWh),
    'hours with hot water missing': count(hour => hour.hotWater.notServedWh > 0),
    'losses of the tank, kWh': kWh(hour => hour.hotWater.tankLossWh),
    'heat of the element, kWh': year.hotWater / 1000,
    'electricity of the light, kWh': year.lighting / 1000,
    'electricity of the appliances, kWh': year.appliances / 1000,
    'heat of the appliances, kWh': year.appliances / 1000,
    'hours of the unit': count(hour => hour.unitRuns),
    'electricity of the fans, kWh': year.ventilation / 1000
  }
  expect(Object.keys(found)).toEqual(Object.keys(wanted.checks))
  // 5 Wh of heating remain: frost() has two units, and each goes on with the density of its own air.
  for (const [name, value] of Object.entries(wanted.checks)) expect(Math.abs(found[name] / value - 1), name).toBeLessThan(1e-6)
})

describe.each(Object.entries(wanted.hours))('the hour %s', (_, { h, expected }) => {
  it('has the temperatures and the energy of the specification', () => {
    const of = step => expected.find(one => one.step === step).results
    const rooms = of('group-heat-balance@group/real-power'), { end, uses, hotWater } = hours[h - 1]
    const pairs = { air: [end.airC, rooms.theta_i_end], mass: [end.massC, rooms.theta_mq_end],
      heating: [uses.heating, of('joule-generator@radiators/heating').Q_fou], element: [uses.hotWater, of('joule-generator@element/hot-water').Q_cons],
      taps: [hotWater.atTapsWh, of('hot-water-needs-of-other-uses@group').Q_w_gr], pipes: [hotWater.pipeLossWh, of('hot-water-pipes-of-a-group@group').phi_pertes_vc_2nd_e[0]] }
    for (const [name, [found, value]] of Object.entries(pairs)) expect(found, name).toBeCloseTo(value, 6)
  })
})

it('changes little with the readings of the library', () => {
  readings.ofTheSpecification = false
  const own = calculateOfficeEnergyYear(input)
  const { unit } = equipment.ventilation, side = ({ terminals, ducts }) => ({ ducts, terminals: terminals.map(one => ({ ...one, flowInUse: one.flowInUse / 2, flowWhenEmpty: one.flowWhenEmpty / 2 })) }), fan = power => ({ ...power, inUseW: power.inUseW / 2, whenEmptyW: power.whenEmptyW / 2 })
  expect([unit.supply.ducts.areaM2, unit.extract.ducts.areaM2]).toEqual(['DEFAULT', 'DEFAULT'])
  const half = { ...unit, supply: side(unit.supply), extract: side(unit.extract), fans: { supply: fan(unit.fans.supply), extract: fan(unit.fans.extract) }, exchanger: { ...unit.exchanger, electricalPowerW: unit.exchanger.electricalPowerW / 2 } }
  const halves = calculateOfficeEnergyYear({ ...input, equipment: { ...equipment, ventilation: { ...equipment.ventilation, unit: half, otherUnits: [half] } } })
  readings.ofTheSpecification = true
  // Two units with half of the air each are one unit (AMB-573).
  for (const [use, value] of Object.entries(own)) expect(halves[use], use).toBeCloseTo(value, 3)
  const sum = uses => uses.heating + uses.hotWater + uses.lighting + uses.ventilation
  expect(Math.abs(sum(own) / sum(year) - 1)).toBeLessThan(0.001)
})

it('runs the extra ventilation and the evaporative cooling of offices without cooling in the warm season (Eq. 411)', () => {
  const { unit } = equipment.ventilation, settings = { startHour: 21, endHour: 7, startsAboveC: 23, stopsBelowC: 20, smallestDifferenceK: 2, outdoorAboveC: 8 }
  const more = side => ({ ...side, terminals: side.terminals.map(terminal => ({ ...terminal, extraFlow: 2 * terminal.flowInUse })) })
  const run = changes => { const found = []; return { uses: calculateOfficeEnergyYear({ ...input, equipment: { ...equipment, ventilation: { ...equipment.ventilation, unit: { ...unit, ...changes } } } }, hour => found.push(hour)), found } }
  const [supply, extract] = [unit.fans.supply, unit.fans.extract].map(fan => ({ ...fan, extraW: 400 }))
  const airy = run({ supply: more(unit.supply), extract: more(unit.extract), fans: { supply, extract }, extraVentilation: { when: 'SUMMER_NIGHTS', summer: settings, restOfYear: settings } })
  const damp = run({ evaporativeCooling: { roomsAboveC: 24 } })
  // The printed unit of the humidity cools more (AMB-653).
  const printed = calculateOfficeEnergyYear({ ...input, equipment: { ...equipment, energyProfile: 'hypotheses:evaporation', ventilation: { ...equipment.ventilation, unit: { ...unit, evaporativeCooling: { roomsAboveC: 24 } } } } })
  expect(printed.ventilation).toBeGreaterThan(damp.uses.ventilation)
  const july = found => found.slice(4344, 5088).reduce((sum, { end }) => sum + end.operativeC, 0) / 744
  expect(airy.uses.ventilation).toBeGreaterThan(year.ventilation)
  for (const { found } of [airy, damp]) expect(july(found)).toBeLessThan(july(hours) - 0.1)
  // In January neither works. (The larger flow gives larger ducts by default, so only the fans can be compared.)
  const january = found => found.slice(0, 744).reduce((sum, { uses }) => sum + uses.ventilation, 0)
  expect(january(airy.found)).toBeCloseTo(january(hours), 6)
  expect(damp.found[743].end).toEqual(hours[743].end)
}, 60000)

describe('the report', () => {
  let report
  beforeAll(async () => { report = await simulate(study, { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'] }) }, 60000)

  it('sends who asks for the figures of a home to those of the offices', () => {
    for (const key of ['finalEnergy', 'cep', 'cepNr']) expect(report[key]).toMatchObject({ status: 'unsupported', reasons: [{ message: `This is not a home. Its result is \`office.${key}\` of the report.` }] })
    expect(study.preflight.thc.status).toBe('ready')
  })

  it('has twelve months that add up to the year', () => {
    const { monthly, uses, totalKWh, appliancesKWh } = report.office.finalEnergy.detail
    expect(monthly).toHaveLength(12)
    for (const [use, value] of Object.entries(uses)) expect(monthly.reduce((sum, month) => sum + month.uses[use], 0), use).toBeCloseTo(value, 6)
    expect(monthly.reduce((sum, month) => sum + month.appliancesKWh, 0)).toBeCloseTo(appliancesKWh, 6)
    expect(Object.values(uses).reduce((a, b) => a + b)).toBeCloseTo(totalKWh, 9)
    expect(monthly[6].uses.heating).toBe(0)
  })

  it('adds the light of a bicycle park by the share of the floor area', async () => {
    // 100 W for every hour of the year, of which half belongs to these 480 m² of 960: 438 kWh.
    const carParks = { projectReferenceAreaM2: 960, parks: [{ id: 'bicycles', position: 'INTERIOR', use: 'DWELLINGS', places: 9, levels: 1, lighting: { installedPowerW: 100, presenceDetection: 'NONE', whenClosed: 'ON' }, ventilation: 'NONE' }] }
    const { office: { finalEnergy } } = await simulate(compileBioclimatic({ ...office, officeEquipment: { ...equipment, carParks } }, study.climate), { indicators: ['finalEnergy'] })
    expect(finalEnergy.detail.carParks).toEqual({ lightingKWh: expect.closeTo(438, 6), ventilationKWh: 0 })
    expect(finalEnergy.detail.uses.lighting - report.office.finalEnergy.detail.uses.lighting).toBeCloseTo(438, 6)
    expect(finalEnergy.detail.uses.heating).toBe(report.office.finalEnergy.detail.uses.heating)
  }, 60000)

  it.each([
    ['without heating', own => without(own, 'heating'), 'The Cep of offices needs their heating and their hot water.'],
    ['without hot water', own => without(own, 'hotWater'), 'The Cep of offices needs their heating and their hot water.'],
    ['with a coil that nothing heats', own => ({ ...own, ventilation: { ...own.ventilation, unit: { ...own.ventilation.unit, preheating: { outdoorBelowC: 15, supplyC: 18 } } } }), 'A coil that warms the air of the ventilation unit needs a circuit of warm water: give preheating, frostProtection, a humidifier with steam or recirculation.coils.heating in officeEquipment.ventilation.unit together with officeEquipment.heating.airUnit. For a coil with a heating element give heatedBy.'],
    ['with coils in two units', own => { const unit = { ...own.ventilation.unit, preheating: { outdoorBelowC: 15, supplyC: 18 } }; return { ...own, ventilation: { ...own.ventilation, unit, otherUnits: [unit] } } }, 'officeEquipment.ventilation has 2 units with a coil for the water of its heating. Each has pipes of its own: give the circuits of the first in officeEquipment.heating.airUnit, and one item in otherAirUnits for each other, in the order of the units (AMB-573).']
  ])('is refused %s', async (_, change, message) => {
    const refused = compileBioclimatic({ ...office, officeEquipment: change(equipment) }, study.climate)
    expect(refused.preflight).toMatchObject({ dh: { status: 'ready' }, thc: { status: 'unsupported', issues: [{ message }] } })
    const found = await simulate(refused, { indicators: ['cep', 'finalEnergy'] })
    expect(found.office).toBeUndefined()
    for (const key of ['cep', 'finalEnergy']) expect(found[key]).toMatchObject({ status: 'unsupported', reasons: [{ message }] })
  })

  it('follows the rules closest to official results, with the DH of the same rules in its lump sum', async () => {
    const run = async own => (await simulate(compileBioclimatic({ ...office, officeEquipment: { ...equipment, ...own } }, study.climate), { indicators: ['dh', 'cep', 'finalEnergy'] }))
    const [closest, cepAlone] = [await run({ comfortProfile: 'closest', energyProfile: 'closest', hotWater: { kind: 'NONE_IN_THE_PROJECT' } }), await run({ energyProfile: 'closest' })]
    const rules = ({ office: { cep } }) => cep.detail.comparison?.rules.map(({ id }) => id)
    const ofMachines = ['HOT_WATER_TIME_PER_MACHINE', 'HOT_WATER_AT_FULL_LOAD', 'BOILER_ELECTRICITY_ON_ONE_LINE', 'BOILER_HEAT_BY_SERVICE', 'BOILER_EFFICIENCY_IN_USE', 'WOOD_BOILER_LOSS_OF_2012', 'WOOD_BOILER_IN_USE_OF_2012']
    expect(rules(closest).sort()).toEqual(['WINDOWS_ON_RETURN', 'DOUBLE_FLOW_AIR_MASS', 'AIR_DENSITY_WITHOUT_HUMIDITY', 'ROOF_LEAK_AT_ZONE_HEIGHT', 'TANK_ROOM_20C', 'ROOM_DAYLIGHT_DIVIDED_TWICE', 'MEETING_ROOM_AT_500_LUX', 'ASSUMED_SHUTTER_LIMITS', 'COOLING_START_THRESHOLD', 'HEATING_START_SUM', 'EVAPORATION_AS_PRINTED', 'EXCHANGER_WITHOUT_BYPASS_STAYS_ON', 'DUCTS_LEAK_IN_EXTRA_VENTILATION', 'EXCHANGER_RUNS_IN_FROST', 'LIFT_TRIPS', 'CAR_PARK_DETECTED_ALL_DAY',
      'WINDOWS_FOLLOW_NIGHT', 'WINDOWS_IN_HEATING_SEASON', 'WINDOWS_TO_UNHEATED_SPACES', 'LAMPS_WARM_NEXT_HOUR', 'SEASON_AT_8_UTC', 'NO_ASSUMED_HOT_WATER', 'EQUIPMENT_FOLLOWS_AT_ONCE', 'STANDBY_OF_COOLING_MODE', 'SMALL_HEAT_PUMP_IN_FROST', 'INVERTER_CURVE_POINTS', 'PANEL_TILT_AS_RADIANS',
      ...ofMachines].sort())
    expect(rules(report)).toBeUndefined()
    // AMB-397: a project without hot water has none.
    expect(closest.office.finalEnergy.detail.uses.hotWater).toBe(0)
    for (const { dh, office: { cep } } of [closest, cepAlone, report]) expect(cep.detail.coolingLumpSum.degreeHours).toBe(dh.value)
    // The choice for one figure leaves the other alone.
    expect(cepAlone.dh.value).toBe(report.dh.value)
    expect(closest.dh.value).not.toBe(report.dh.value)
    expect(cepAlone.office.cep.value).not.toBe(report.office.cep.value)
    // A comparison takes the energy and the Cep of the offices, and not those of a home, which they do not have.
    const { changes, months, notes } = compare(report, cepAlone)
    for (const key of ['finalEnergy', 'cep']) expect(changes[key].delta, key).toBe(cepAlone.office[key].value - report.office[key].value)
    expect(changes.dh.delta).toBe(0)
    expect(months).toHaveLength(12)
    expect(notes.filter(note => note.includes('not computed'))).toEqual(['cepNr was not computed in both runs.'])
    expect(notes).toContain('Energy profiles differ (published and closest).')
  }, 90000)

  it('refuses heaters that it does not know', () => {
    for (const heating of [{ kind: 'GAS' }, { kind: 'ELECTRIC', nominalPowerW: 0, restart: 'OPTIMIZER' }, { kind: 'ELECTRIC', nominalPowerW: 100, restart: 'NEVER' }]) {
      expect(() => compileBioclimatic({ ...office, officeEquipment: { ...equipment, heating } }, study.climate)).toThrow()
    }
  })

  it('has the energy per m² and the Cep of the specification', () => {
    const { finalEnergy, cep, cepNr } = report.office, sums = wanted.year['cep-of-a-building@building'], lump = wanted.year['cooling-lump-sum@building'].Cef_fr_elec_refroidissement_bat
    const { usefulAreaM2, finalKWhPerM2: found } = cep.detail
    expect(usefulAreaM2).toBe(sums.SREF)
    for (const [use, name] of Object.entries({ heating: 'ch', hotWater: 'ecs', lighting: 'ecl', ventilation: 'auxvent', cooling: 'fr' })) expect(found[use], use).toBeCloseTo(sums[`O_Cef_imp_${name}_annuel`], 4)
    expect(cep.detail.coolingLumpSum.finalKWhPerM2).toBeCloseTo(lump, 6)
    expect(finalEnergy.detail.appliancesKWh / usefulAreaM2).toBeCloseTo(sums.O_Cef_imp_mobilier_annuel, 7)
    expect(cep.value).toBeCloseTo(sums.O_Cep_annuel, 3)
    expect(cepNr.value).toBeCloseTo(sums.O_Cepnr_annuel, 3)
  })
})
