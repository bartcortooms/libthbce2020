// Offices on a heat network and under solar panels: hours worked out by hand, and the year of the invented office of the specification.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { createWeatherExternalAirState, createBbioInternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { moistened } from '../dist/method/core/ventilation/winter-humidifier.js'
import { behindWarmCoil, prepareOfficeVentilation } from '../dist/method/core/ventilation/office-ventilation.js'
import { prepareOfficeHeating } from '../dist/method/simulation/office-heating.js'
import { office, equipment, weather } from './office-of-the-specification.js'

const radiators = { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 } }
// Water that leaves at 60 °C and comes back at 50 °C, through pumps of variable speed.
const circuit = (nominalFlowM3PerHour, pumpPowerW) => ({ flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 60 }, pumpControl: 'VARIABLE_CONSTANT_PRESSURE',
  designDropK: 10, nominalFlowM3PerHour, residualFlowM3PerHour: 0, pumpPowerW })
const forRooms = { kind: 'HEAT_NETWORK', restart: 'OPTIMIZER', radiators: circuit(2, 40),
  substation: { network: 'LOW_TEMPERATURE_WATER', insulationClass: 1, count: 1, nominalPowerW: 90000, renewableShare: 0.8, location: 'HEATED_VOLUME' },
  sharedPipes: { heatedLengthM: 100, heatedLinearUWattsPerMK: 0.3, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, bufferThermalCoefficient: 1, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', pumpPowerW: 300 } }
const heating = { ...forRooms, airUnit: circuit(1, 70) }
const prepare = own => prepareOfficeHeating({ ...heating, ...own }, radiators, { id: 'group-1', area: 250 }, { department: '45', altitude: 100 })
const need = (endHour, askedWh, airUnitWh, own) => ({ endHour, askedWh, airUnitWh, authorized: true, restarting: false, outdoorC: 0, indoorC: 20, ...own })

describe('one hour of the network', () => {
  it('adds the pipes, the coil and the losses of the substation', () => {
    const hour = prepare().advance(need(1, 5000, 3000))
    // 100 m × 0.3 W/(m·K) × (55 − 20) K = 1050 Wh of the shared pipes.
    expect(hour.suppliedWh).toBeCloseTo(9050, 6)
    // B = 4.9 × 0.09^(1/3) = 2.195888 W/K, between 0.6 × 105 + 0.4 × 55 = 85 °C and 20 °C: 142.7327 Wh.
    expect(hour.networkWh).toBeCloseTo(9192.7327, 3)
    // 5000 and 3000 Wh over 11606.74 Wh/m³ are flows of 0.430784 and 0.258471 m³/h, to the power 2/3: 14.37297, 107.79727 and 28.40351 Wh.
    expect(hour.pumpsWh).toBeCloseTo(150.57375, 4)
    // The rooms get back 60 % of the shared pipes, and 30 % of the pumps of both circuits: 630 + 0.3 × 42.77648.
    expect(hour.recovered.convective).toBeCloseTo((630 + 12.832944) / 2, 4)
    expect(hour.recovered.radiative).toBeCloseTo(hour.recovered.convective, 9)
  })
  it('has pipes and a pump for each ventilation unit whose air it warms (pp. 568 and 615, AMB-573)', () => {
    const units = [3000, 0, 3000].map((warmWh, i) => ({ isWarmed: i !== 1, warmWh, coldWh: 0 })), plant = prepare({ otherAirUnits: [circuit(1, 70)] }), hour = plant.advance(need(1, 5000, 6000, { airUnits: units }))
    expect(hour.freshHeatWh).toBeCloseTo(12050, 6)
    // 28.40351 Wh once more, as above. One pump for both would use 28.40351 × 2^(2/3) = 45.08777 in their place.
    expect(hour.pumpsWh).toBeCloseTo(150.57375 + 28.40351, 4)
    expect(plant.pipes(need(1, 5000, 6000, { airUnits: units })).freshHeatWh).toBeCloseTo(12050, 6)
  })
  it('asks for the pipes and the coil too, which keeps the season of the heating open (Eq. 2499)', () => {
    // 5000 + 3000 + 1050 Wh. In an hour in which only the coil asks, nothing flows in the shared pipes.
    expect(prepare().advance(need(1, 5000, 3000)).freshHeatWh).toBeCloseTo(9050, 6)
    expect(prepare().advance(need(1, 0, 3000)).freshHeatWh).toBeCloseTo(3000, 6)
    // DH asks the same of the pipes alone (p. 87), and the rooms get the same 630 Wh and 12.83 Wh of the pumps.
    const { freshHeatWh, recovered } = prepare().pipes(need(1, 5000, 3000))
    expect(freshHeatWh).toBeCloseTo(9050, 6)
    expect(recovered.convective + recovered.radiative).toBeCloseTo(630 + 12.832944, 4)
  })
  it('has water of 20 °C while nothing flows, whatever the rooms are at (Table 99)', () => {
    // 0.6 × 105 + 0.4 × 20 = 71 °C, with 20 °C around it.
    for (const indoorC of [15, 20, 24]) expect(prepare().advance(need(1, 0, 0, { indoorC })).networkWh, indoorC).toBeCloseTo(2.195888 * 51, 3)
  })
  it('has the highest temperature of its water in a restart: 60 °C, that of the coil', () => {
    const hour = prepare().advance(need(1, 5000, 3000, { restarting: true }))
    // 0.6 × 105 + 0.4 × 60 = 87 °C.
    expect(hour.networkWh - hour.suppliedWh).toBeCloseTo(2.195888 * 67, 3)
  })
  it('gives in the next hour what it could not give', () => {
    const plant = prepare({ sharedPipes: undefined }), full = plant.advance(need(1, 90000, 10000)), next = plant.advance(need(2, 0, 0))
    expect([full.suppliedWh, next.suppliedWh]).toEqual([90000, 10000])
    expect(next.pumpsWh).toBe(0)
  })
  it('uses nothing outside the season', () => expect(prepare().advance(need(1, 0, 0, { authorized: false }))).toMatchObject({ suppliedWh: 0, networkWh: 0, pumpsWh: 0 }))
  it('refuses a circuit that cannot be calculated', () => {
    expect(() => prepare({ radiators: { ...circuit(0, 40) } })).toThrow()
    expect(() => prepare({ bufferFactor: 2 })).toThrow(/bufferFactor/)
  })
})

describe('the coil that warms the supplied air', () => {
  const side = { terminals: [{ id: 'one', flowInUse: 1000, flowWhenEmpty: 1000, control: 'NONE', excess: 1 }], ducts: { leakageClass: 'C', areaM2: 0, shareInHeatedVolume: 1, resistanceM2KPerW: 1 } }, fan = { inUseW: 0, whenEmptyW: 0 }
  const unit = { supply: side, extract: side, ductAmbientReductionFactor: 1, fans: { supply: fan, extract: fan }, exchanger: 'NONE', evaporativeCooling: 'NONE', extraVentilation: 'NONE', preheating: { outdoorBelowC: 15, supplyC: 18 } }
  const run = (temperature, own, more) => prepareOfficeVentilation({ unit: { ...unit, ...more }, extractOnly: [], airingByHand: 'NONE' }).advance({ hour: 1, externalAir: createWeatherExternalAirState({ temperature, humidityRatio: 0.004 }),
    previousAir: createBbioInternalAirState(20, 0.006), previousOperativeC: 20, inUse: true, legalHour: 10, heatingSeason: true, coolingSeason: false, ...own }).unit
  const all = JSON.parse(readFileSync('spec/vectors/winter-treatment-of-an-air-unit.json', 'utf8')).cases.filter(({ readings }) => !readings)
  const cases = all.filter(({ given, expect: wanted }) => given.Is_prechaud === '1' && Number.isFinite(wanted?.Q_prechaud)), wet = all.filter(({ given, expect: wanted }) => given.type_hiver !== 'none' && Number.isFinite(wanted?.omega_souf3))
  it('has the cases of the specification', () => expect(cases.length).toBeGreaterThan(20))
  it.each(cases.map(one => [one.id, one]))('%s', (_, { given, expect: wanted }) => {
    const behind = behindWarmCoil({ outdoorBelowC: given.T_ex_prechaud, supplyC: given.T_cons_prechaud }, given.theta_ext, given.Aut_ch === 1, given.i_rafnoc_active === 1, given.theta_souf2)
    expect(1006 * given.q_m_sou_cond * (behind - given.theta_souf2)).toBeCloseTo(wanted.Q_prechaud, 6)
  })
  it('has the humidifiers of the specification too', () => expect(['steam', 'evaporation'].map(type => wet.filter(({ given }) => given.type_hiver === type).length)).toEqual([expect.toSatisfy(n => n > 10), expect.toSatisfy(n => n > 10)]))
  it.each(wet.map(one => [one.id, one]))('moistens: %s', (_, { given, expect: wanted }) => {
    const on = given.Aut_ch === 1 && given.i_rafnoc_active === 0, coil = { outdoorBelowC: given.Is_prechaud === '1' ? given.T_ex_prechaud : -Infinity, supplyC: given.T_cons_prechaud }
    const air = moistened({ by: given.type_hiver.toUpperCase(), humidity: given.omega_cons }, { temperatureC: behindWarmCoil(coil, given.theta_ext, on, false, given.theta_souf2), humidity: given.omega_souf2, kgPerS: given.q_m_sou_cond, on })
    for (const [found, name] of [[air.humidity * 1000, 'omega_souf3'], [air.temperatureC, 'theta_souf3'], [air.steamW, 'Q_HR'], [air.pumpW, 'W_aux_chaudHR']]) {
      if (wanted[name] !== undefined) expect(found, name).toBeCloseTo(name === 'omega_souf3' ? wanted[name] * 1000 : wanted[name], 6)
    }
  })
  it('makes steam with the heat of the plant or with electricity, and a pump counts with the fans (AMB-661)', () => {
    // From 4 to 7 g/kg behind the coil of 18 °C, for 1.2 kg/m³ × 1000 m³/h: 0.001 kg/s of water × 2501000 J/kg.
    const wetAir = (humidifier, now) => run(5, now, { humidifier }), humidity = 0.007, coil = 1.2 * 1000 / 3600 * 1006 * 13, steamW = expect.closeTo(2501, 6)
    expect(wetAir({ by: 'STEAM', humidity })).toMatchObject({ supplied: expect.closeTo(18, 9), humidity, steamW, onWaterW: expect.closeTo(coil + 2501, 3), electricCoilsW: 0, electricityW: 0 })
    expect(wetAir({ by: 'STEAM', humidity, heatedBy: 'ELECTRICITY' })).toMatchObject({ steamW, onWaterW: expect.closeTo(coil, 3), electricCoilsW: expect.closeTo(2501, 6) })
    // To 6 g/kg the air cools by 2501000 / 1006 × 0.002 = 4.9722 K. The pump moves 0.000666667 kg/s: 18777.99948 × 0.000666667 / 3600 / 0.00310026667 = 1.121648 W.
    expect(wetAir({ by: 'EVAPORATION', humidity: 0.006 })).toMatchObject({ supplied: expect.closeTo(18 - 4.972167, 5), humidity: 0.006, steamW: 0, electricityW: expect.closeTo(1.121648, 5) })
    expect(wetAir({ by: 'STEAM', humidity }, { heatingSeason: false })).toMatchObject({ humidity: 0.004, steamW: 0 })
    for (const wrong of [{ by: 'STEAM', humidity: 7 }, { by: 'EVAPORATION', humidity, heatedBy: 'ELECTRICITY' }, { by: 'WATER', humidity }]) expect(() => wetAir(wrong)).toThrow(/humidifier/)
  })
  it('brings the air to its temperature', () => {
    // 1.2 kg/m³ × 1000 m³/h × 1006 J/(kg·K) × 13 K.
    expect(run(5)).toMatchObject({ supplied: expect.closeTo(18, 9), preheatingW: expect.closeTo(1.2 * 1000 / 3600 * 1006 * 13, 3) })
  })
  it('takes its heat from electricity where the coil has a heating element, for that coil alone (AMB-660)', () => {
    // At 0 °C the stale air of 20 °C may not leave below 5: with 80 % the fresh air enters at 20 − 15 / 0.8 = 1.25 °C (Eq. 506), and leaves at 1.25 + 0.8 × 18.75 = 16.25. The flow weighs 1.2 kg/m³.
    const kgPerS = 1.2 * 1000 / 3600, frostW = kgPerS * 1006 * 1.25, preheatingW = kgPerS * 1006 * (18 - 16.25), heatedBy = 'ELECTRICITY', frostProtection = { staleAirAboveC: 5 }
    const exchanger = { efficiency: 0.8, efficiencyStatus: 'CERTIFIED', electricalPowerW: 0, bypass: 'NONE' }, through = own => prepareOfficeVentilation({ unit: { ...unit, exchanger, frostProtection, ...own }, extractOnly: [], airingByHand: 'NONE' })
      .advance({ hour: 1, externalAir: createWeatherExternalAirState({ temperature: 0, humidityRatio: 0.004 }), previousAir: createBbioInternalAirState(20, 0.006), previousOperativeC: 20, inUse: true, legalHour: 10, heatingSeason: true, coolingSeason: false }).unit
    const near = (onWaterW, electricCoilsW) => ({ onWaterW: expect.closeTo(onWaterW, 3), electricCoilsW: expect.closeTo(electricCoilsW, 3) })
    expect(through({})).toMatchObject(near(frostW + preheatingW, 0))
    expect(through({ frostProtection: { ...frostProtection, heatedBy } })).toMatchObject(near(preheatingW, frostW))
    expect(through({ frostProtection: { ...frostProtection, heatedBy }, preheating: { ...unit.preheating, heatedBy } })).toMatchObject(near(0, frostW + preheatingW))
    expect(() => through({ preheating: { ...unit.preheating, heatedBy: 'GAS' } })).toThrow(/heatedBy/)
  })
  it('gives the air its temperature while the unit stands still, which counts in the next hour (AMB-386)', () => {
    const clock = { ...unit, supply: { ...side, terminals: [{ ...side.terminals[0], flowWhenEmpty: 0 }] }, extract: { ...side, terminals: [{ ...side.terminals[0], flowWhenEmpty: 0 }] } }
    const hourAfterRest = preheating => {
      const air = prepareOfficeVentilation({ unit: { ...clock, preheating }, extractOnly: [], airingByHand: 'NONE' })
      const at = (hour, inUse) => air.advance({ hour, inUse, externalAir: createWeatherExternalAirState({ temperature: 5, humidityRatio: 0.004 }), previousAir: createBbioInternalAirState(20, 0.006), previousOperativeC: 20, legalHour: 10, heatingSeason: true, coolingSeason: false }).unit
      expect(at(1, false).preheatingW).toBe(0)
      return at(2, true).preheatingW
    }
    // Dry air of 18 °C has 1.2 × 293 / 291 kg/m³, and at 5 °C it would have 1.2 × 293 / 278: × 1000 m³/h / 3600 × 1006 × 13 K.
    expect(hourAfterRest(unit.preheating)).toBeCloseTo(1.2 * 293 / 291 * 1000 / 3600 * 1006 * 13, 3)
  })
  it('is off in mild weather and outside the heating season', () => {
    expect(run(15)).toMatchObject({ supplied: 15, preheatingW: 0 })
    expect(run(5, { heatingSeason: false })).toMatchObject({ supplied: 5, preheatingW: 0 })
  })
})

describe('the year of an office', () => {
  const panels = { kind: 'BUILDING_PHOTOVOLTAIC', attribution: 'BUILDING_SUPPORTED', gridConnection: 'GRID_CONNECTED', buildingPermit: 'IN_BUILDING_PERMIT',
    fields: [{ fieldId: 'roof', moduleKind: 'PHOTOVOLTAIC_MODULES', technology: 'MONOCRYSTALLINE_SILICON', moduleCount: 40, peakPower: { status: 'CERTIFIED', valueW: 400 }, temperatureCoefficient: { status: 'CERTIFIED', perKelvin: 0.004 },
      noct: { status: 'CERTIFIED', valueC: 45 }, moduleSunlitAreaM2: 1.9, rearConfinement: 'FREE_BACK', tiltDeg: 10, azimuthDeg: 0, farMasks: { kind: 'NO_FAR_MASK', source: 'invented' },
      inverter: { inverterId: 'one', acNominalPower: { kind: 'SOURCE_DEFAULT' }, efficiency: { kind: 'NO_INFORMATION' } } }] }
  let climate, plain, covered
  const run = async own => (await simulate(compileBioclimatic({ ...office, officeEquipment: { ...equipment, heatingEmitter: radiators, heating: forRooms, ...own } }, climate), { indicators: ['finalEnergy', 'cep', 'cepNr'] })).office
  beforeAll(async () => {
    climate = await loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year/weather.json', id: 'invented' }, thD: { csv: weather({ hotSpell: true }), source: 'spec/year/house-dh.json', id: 'hot' } })
    plain = await run()
    covered = await run({ photovoltaic: panels })
  }, 90000)
  it('buys heat, and electricity for the pumps', () => {
    const { uses, networkHeatKWh, heatingKWh } = plain.finalEnergy.detail, { networkHeatKWhPerM2, usefulAreaM2 } = plain.cep.detail
    expect(uses.heating).toBe(0)
    expect(uses.pumps).toBeGreaterThan(0)
    expect(networkHeatKWh).toBeGreaterThan(heatingKWh)
    expect(networkHeatKWhPerM2).toBeCloseTo(networkHeatKWh / usefulAreaM2, 9)
    expect(plain.cep.value - plain.cepNr.value).toBeCloseTo(0.8 * networkHeatKWhPerM2, 9)
  })
  it('gets the same part of every use from its panels, and never more than they make', () => {
    const { uses, appliancesKWh, photovoltaic: { producedKWh, exportedKWh, covered: own, coveredAppliancesKWh }, networkHeatKWh } = covered.finalEnergy.detail, before = plain.finalEnergy.detail
    for (const use of Object.keys(uses)) expect(uses[use] + own[use], use).toBeCloseTo(before.uses[use], 6)
    expect(appliancesKWh + coveredAppliancesKWh).toBeCloseTo(before.appliancesKWh, 6)
    expect(Object.values(own).reduce((a, b) => a + b, coveredAppliancesKWh + exportedKWh)).toBeCloseTo(producedKWh, 6)
    expect(networkHeatKWh).toBe(before.networkHeatKWh)
    expect(exportedKWh).toBeGreaterThan(0)
    expect(covered.cep.value).toBeLessThan(plain.cep.value)
  })
})
