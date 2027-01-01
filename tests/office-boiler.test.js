// AMB-650: gas and wood boilers of offices: an hour worked out by hand, and the year of the invented office of the specification.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { prepareOfficeHeating } from '../dist/method/simulation/office-heating.js'
import { office, equipment, weather } from './office-of-the-specification.js'

const heatingEmitter = { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 } }
const measured = value => ({ status: 'MEASURED', value, source: 'invented' }), certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'invented' })
// Water that leaves at 60 °C and comes back at 50 °C.
const radiators = { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 60 }, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', designDropK: 10, nominalFlowM3PerHour: 2, residualFlowM3PerHour: 0, pumpPowerW: 40 }
const powers = { count: 1, location: 'HEATED_VOLUME', nominalPower: 20000, intermediatePower: 6000, standbyLoss: measured(40), standbyAuxiliary: measured(4), intermediateAuxiliary: measured(30), nominalAuxiliary: measured(50), wallLossCategory: 2 }
const gas = { kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', ...powers, nominalEfficiency: certified(88), intermediateEfficiency: certified(97) }
const wood = { kind: 'WOOD_BOILER', fuel: 'PELLETS', loading: 'AUTOMATIC_FAN', ...powers, nominalEfficiency: certified(82), intermediateEfficiency: certified(84) }
const heating = boiler => ({ kind: 'BOILER', restart: 'OPTIMIZER', radiators, boiler })

describe('one hour of a gas boiler', () => {
  const hour = (endHour, askedWh, plant = prepareOfficeHeating(heating(gas), heatingEmitter, { id: 'group-1', area: 250 }, { department: '45', altitude: 100 })) =>
    plant.advance({ endHour, askedWh, airUnitWh: 0, authorized: true, restarting: false, outdoorC: 0, indoorC: 20 })
  it('burns gas for the rooms, and warms them with its losses', () => {
    // At 55 °C: 97 + 0.2 × (33 − 55) = 92.6 % and a part load of 6000 × 92.6 / 97 = 5727.84 W, which loses 457.73 W. At rest it loses 40 × (35 / 30)^1.25 = 48.50 W.
    // 5000 Wh are 0.872930 of an hour at part load: 399.57 + 6.16 = 405.73 Wh. And (5000 + 405.73) / 1.11.
    const { suppliedWh, fuelWh, networkWh, consumedWh, recovered, pumpsWh } = hour(1, 5000)
    expect(suppliedWh).toBe(5000)
    expect(fuelWh).toBeCloseTo(4870.03, 1)
    expect(networkWh).toBe(0)
    // 30 % of the losses (Table 122) and the electricity, 0.872930 × 30 + 0.127070 × 4 = 26.70 Wh. Of both 60 % (Eq. 2362), and 30 % of the pump.
    expect(consumedWh).toBeCloseTo(26.70, 2)
    expect(recovered.convective + recovered.radiative).toBeCloseTo(0.6 * (0.3 * 405.73 + 26.70) + 0.3 * pumpsWh, 1)
  })
})

describe('the year of an office', () => {
  let climate, dry, warm, pellets
  const study = own => compileBioclimatic({ ...office, officeEquipment: { ...equipment, heatingEmitter, ...own } }, climate)
  const run = async (made, options) => (await simulate(made, { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'], ...options }))
  const taps = () => { const { pipes, taps: outlets } = equipment.hotWater; return { pipes, taps: outlets } }
  const ofTank = (boiler, profiles) => study({ ...profiles, heating: heating(boiler), hotWater: { kind: 'TANK_OF_THE_BOILER', count: 1, volumeL: 200, maximumTemperatureC: 85, exchangerHeight: 0.2, loss: { status: 'CERTIFIED', wattsPerKelvin: 1.5 },
    controller: { sensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 5 } }, ...taps() } })
  beforeAll(async () => {
    climate = await loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year/weather.json', id: 'invented' }, thD: { csv: weather({ hotSpell: true }), source: 'spec/year/house-dh.json', id: 'hot' } })
    dry = await run(study({ heating: heating(gas) }))
    warm = await run(ofTank(gas), { hours: 'all' })
    pellets = await run(study({ heating: heating(wood), hotWater: { kind: 'FROM_THE_BOILER', boilerWaterC: 70, ...taps() } }))
  }, 120000)
  it('counts the gas once in both indicators, and wood in Cep alone', () => {
    for (const [{ office: { finalEnergy: { detail: { fuel, uses } }, cep, cepNr } }, carrier] of [[warm, 'NATURAL_GAS'], [pellets, 'WOOD']]) {
      const burnt = (fuel.heatingKWh + fuel.hotWaterKWh) / cep.detail.usefulAreaM2
      expect([fuel.carrier, uses.heating > 0]).toEqual([carrier, true])
      expect(fuel.hotWaterKWh).toBeGreaterThan(0)
      expect(cep.detail.fuelKWhPerM2).toBeCloseTo(burnt, 9)
      expect(cep.value - 2.3 * Object.values(cep.detail.finalKWhPerM2).reduce((sum, kWh) => sum + kWh, 0)).toBeCloseTo(burnt, 6)
      expect(cep.value - cepNr.value).toBeCloseTo(carrier === 'WOOD' ? burnt : 0, 9)
    }
    expect(dry.office.finalEnergy.detail.fuel.hotWaterKWh).toBe(0)
  })
  it('has the gas of each hour, which adds up to that of the year', () => {
    const { fuel } = warm.office.finalEnergy.detail, sum = use => warm.hours.office.reduce((all, { gasWh }) => all + gasWh[use], 0) / 1000
    expect(sum('heating')).toBeCloseTo(fuel.heatingKWh, 6)
    expect(sum('hotWater')).toBeCloseTo(fuel.hotWaterKWh, 6)
    expect(warm.hours.office[0]).not.toHaveProperty('woodWh')
  })
  it('takes the rules for boilers of homes closest to official results', async () => {
    const rules = 'hypotheses:boiler-heat+hot-water-at-full-load', closer = await run(ofTank(gas, { comfortProfile: rules, energyProfile: rules }))
    expect(closer.office.cep.value).not.toBe(warm.office.cep.value)
    // More of the heat for hot water stays in the rooms in summer.
    expect(closer.dh.value).toBeGreaterThan(warm.dh.value)
  }, 60000)
})
