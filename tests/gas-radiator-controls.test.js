// A gas boiler on radiators whose water follows the weather and whose flow follows the need (Annexe III §§8.7, 8.17 and 8.19).
import { describe, expect, it } from 'vitest'
import { compile, exampleCombi, exampleHouse, simulate, siteOf, teachingClimate, tryCompile } from 'libthbce2020'
import {
  calculateNaturalGasCondensingBoilerHour, prepareNaturalGasCondensingBoiler
} from '../dist/method/core/generation/natural-gas-condensing-boiler.js'

const climate = teachingClimate(siteOf(exampleHouse('gas')))
const outdoorLaw = { kind: 'OUTDOOR_MODULATED', designDepartureC: 70, minimumDepartureC: 20, baseOutdoorC: -6.5, limitOutdoorC: 15 }
/** Radiators for 70 °C with a drop of 20 K: the water is at most 60 °C on average, and the boiler follows it. */
function control(installation, circuit) {
  Object.assign(installation.hydraulic, { nominalEmitterDropK: 20, nominalFlowM3PerHour: 0.4 }, circuit)
  installation.generationControl = { kind: 'NETWORK_FOLLOWING', distributionMaximumC: 60, generatorMaximumC: 100 }
}
function separate(circuit = {}) {
  const house = exampleHouse('gas')
  control(house.installation.gasHeatingInstallation, {
    flowControl: 'VARIABLE', residualFlowM3PerHour: 0, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', temperatureControl: outdoorLaw, ...circuit
  })
  return house
}

/** Tables 116, 118 and 120, Eqs. 1072–1080 and 1086–1098, for a boiler in the heated rooms without product data. */
function gasFor(heat, waterC, { nominal, intermediate, standbyAt30K }) {
  // Eqs. 1072 and 1073 take the full power, also for the efficiency at part load.
  const full = (94 + Math.log10(nominal / 1000)) / 1.11, part = (103 + Math.log10(nominal / 1000)) / 1.11
  const fullNow = Math.min(100, full + 0.2 * (70 - waterC)), partNow = Math.min(100, part + 0.2 * (33 - waterC))
  const most = nominal * fullNow / full, middle = intermediate * partNow / part
  const lossMost = most * (100 / fullNow - 1), lossMiddle = middle * (100 / partNow - 1)
  const standby = standbyAt30K * ((waterC - 20) / 30) ** 1.25
  const x = heat <= middle ? heat / middle : (heat - middle) / (most - middle)
  return (heat + (heat <= middle ? x * lossMiddle + (1 - x) * standby : x * lossMost + (1 - x) * lossMiddle)) / 1.11
}
const waterHeat = 998 * 1.163 // Wh for 1 m³ and 1 K, Table 95

describe('a gas boiler with an outdoor law and a variable flow', () => {
  it('follows the water of the radiators in the gas, and the flow in the pump', async () => {
    const report = await simulate(compile(separate(), climate), { hours: [0, 1, 2] })
    for (const key of ['bbio', 'dh', 'cep']) expect(report[key].status).toBe('computed')
    const [hour] = report.hours.energy
    // Eq. 861, then half of the drop of 20 K. The flow gives that drop at every need (Eq. 855).
    const departure = 70 + (20 - 70) * (hour.outdoorC + 6.5) / (15 + 6.5)
    expect(departure).toBeCloseTo(56.95, 2)
    const { suppliedWh, remainingWh } = hour.services.heating
    expect(remainingWh).toBe(0)
    // 10 kW with a fan loses 10 × (1.75 − 0.55) % = 120 W at 30 K.
    const boiler = { nominal: 10000, intermediate: 3000, standbyAt30K: 120 }
    expect(hour.gasWh.heating).toBeCloseTo(gasFor(suppliedWh, departure - 10, boiler), 6)
    const flow = hour.heatingNeed.emitterRequestWh / (waterHeat * 20)
    expect(hour.electricityWh.distributionAuxiliary).toBeCloseTo(24 * (flow / 0.4) ** (2 / 3), 8) // Eq. 862
  }, 60000)

  it('serves a boiler that also makes hot water, with a constant departure and a pump that never varies', async () => {
    const house = exampleCombi()
    control(house.installation.sharedGasHeatingInstallation, {
      flowControl: 'CONSTANT_CONTINUOUS', pumpControl: 'CONSTANT_SPEED', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 70 }
    })
    const report = await simulate(compile(house, climate), { hours: [0] })
    for (const key of ['bbio', 'dh', 'cep']) expect(report[key].status).toBe('computed')
    const [hour] = report.hours.energy
    expect(hour.services.ecs.suppliedWh).toBe(0)
    const drop = hour.heatingNeed.emitterRequestWh / (waterHeat * 0.4) // Eq. 857
    const boiler = { nominal: 21000, intermediate: 6300, standbyAt30K: 210 * (1.75 - 0.55 * Math.log10(21)) }
    expect(hour.gasWh.heating).toBeCloseTo(gasFor(hour.services.heating.suppliedWh, 70 - drop / 2, boiler), 6)
    expect(hour.electricityWh.distributionAuxiliary).toBeCloseTo(24, 10)
  }, 60000)

  it.each([
    ['a variable flow without its minimum', { residualFlowM3PerHour: undefined }],
    ['a pump of variable speed at constant flow', { flowControl: 'CONSTANT_INTERMITTENT', residualFlowM3PerHour: undefined }],
    ['a law without its numbers', { temperatureControl: { ...outdoorLaw, baseOutdoorC: undefined } }],
    ['a law that turns around', { temperatureControl: { ...outdoorLaw, limitOutdoorC: -7 } }],
    ['a highest temperature of other radiators', { nominalEmitterDropK: 10 }]
  ])('refuses %s before it calculates', (_, circuit) => {
    const house = JSON.parse(JSON.stringify(separate(circuit)))
    const result = tryCompile(house, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(issue => issue.path).some(path => path.startsWith('installation.gasHeatingInstallation'))).toBe(true)
  })
})

describe('a condensing boiler with cooler water than 30 °C (AMB-190)', () => {
  const owner = { generatorId: 'boiler', generationId: 'gas', groupId: 'home' }
  const certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' })
  const measured = value => ({ status: 'MEASURED', value, source: 'test' })
  const boiler = prepareNaturalGasCondensingBoiler({
    ...owner, kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', service: 'HEATING_ONLY', count: 1,
    productId: 'test', source: 'test', basis: 'ACTUAL_DECLARATION', location: 'HEATED_VOLUME', wallLossCategory: 2,
    nominalPower: 10000, intermediatePower: 3000, nominalEfficiency: certified(90), intermediateEfficiency: certified(98),
    standbyLoss: measured(100), standbyAuxiliary: measured(10), intermediateAuxiliary: measured(30), nominalAuxiliary: measured(50)
  })
  const hour = (endHour, heat, waterTemperatureC, previous) => calculateNaturalGasCondensingBoilerHour(boiler, {
    ...owner, endHour, enabled: true, requestedEnergyIncludingCarry: heat, waterTemperatureC, ambientTemperatureC: 20, previous
  })
  const start = { ...owner, endHour: 0, suppliedEnergy: 0, waterTemperatureC: 20 }

  it('works as with water of 30 °C, also in the losses of the next hour at rest', () => {
    const first = hour(1, 1500, 22, start)
    // 98 + 0.2 × (33 − 30) = 98.6 %. The part load is 3000 × 98.6 / 98 = 3018.37 W and loses 42.857 W.
    expect(first.correctedEfficiencies.intermediatePercentPCS).toBeCloseTo(98.6, 12)
    // At rest: 100 × (10 / 30)^1.25 = 25.33 W. The boiler runs 1500 / 3018.37 = 49.7 % of the hour.
    expect(first.thermalLossEnergy).toBeCloseTo(0.496957 * 42.857143 + 0.503043 * 25.327856, 3)
    expect(first.gasEnergy).toBeCloseTo((1500 + 34.0391) / 1.11, 2)
    expect(first).toEqual(hour(1, 1500, 30, start))
    const second = hour(2, 0, 20, first.nextState)
    expect(second.thermalLossEnergy).toBeCloseTo(25.327856, 3) // Eq. 1105
    expect(hour(3, 0, 20, second.nextState).thermalLossEnergy).toBe(0) // Eq. 1107
  })

  it('leaves warmer water as it is', () => {
    expect(hour(1, 1500, 31, start).correctedEfficiencies.intermediatePercentPCS).toBeCloseTo(98.4, 12)
  })
})
