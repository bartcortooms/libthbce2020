// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateAirToAirHeatPumpHour, prepareAirToAirHeatPump } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { calculateThermodynamicWaterHeaterHour, prepareThermodynamicWaterHeaterGenerator } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-air-source.json', import.meta.url), 'utf8'))
const accepted = cases.filter(item => !item.readings && item.expect !== 'refused')
const from = air => accepted.filter(item => item.given.air === air)
const NAMES = { generatorId: 'pump', generationId: 'generation', groupId: 'group' }

// Any admitted machine will do: only the temperature that it reports as its source matters here.
const machine = prepareAirToAirHeatPump({
  ...NAMES,
  kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING',
  service: 'HEATING',
  category: 'NON_REVERSIBLE_HEATING',
  technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR',
  indoorUnits: 'NON_DUCTED',
  outdoorUnit: 'NON_DUCTED',
  identicalMachines: 1,
  idleRatio: { status: 'SOURCE_DEFAULT' },
  compressor: { kind: 'ON_OFF', emitterTypology: 4 },
  limits: { selector: 'NONE' },
  performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1000, nominalHeatingPowerAt7W: 2800 }
})
const waterHeater = upstreamSource => prepareThermodynamicWaterHeaterGenerator({
  ...NAMES, kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', service: 'ECS', upstreamSource
})

describe('the temperature of the air that a heat pump draws on', () => {
  it.each(from('outdoor'))('agrees on $id', ({ given, expect: wanted }) => {
    const hour = calculateAirToAirHeatPumpHour(machine, {
      ...NAMES, endHour: 1, requestedEnergyIncludingCarry: 500, outdoorAirC: given.theta_ext, meanIndoorAirC: 20, heatingAuthorized: true
    })
    expect(hour.upstreamAirC).toBe(wanted.theta_amont)
  })

  it.each(from('extract'))('agrees on $id', ({ given, expect: wanted }) => {
    const pump = prepareThermodynamicWaterHeaterGenerator({
      ...NAMES, kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', service: 'ECS', upstreamSource: 'EXTRACT_AIR', ducting: 'NON_DUCTED', identicalMachines: 1,
      idleRatio: { status: 'SOURCE_DEFAULT' }, compressorControl: 'ON_OFF', seasonalOperation: 'ALL_YEAR',
      extractedAir: { outsideDuctResistanceM2KPerW: 1, ductAmbientReductionFactor: 1, lowestOutletC: 'NONE' },
      ecs: { kind: 'AIR_EXTRACT_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' }, performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 300 } }
    })
    const hour = calculateThermodynamicWaterHeaterHour(pump, {
      ...NAMES, service: 'ECS', storageAssemblyId: 'tank', endHour: 1, outdoorAirC: given.theta_ext, exchangerViewC: 45, requestedEnergy: 100, called: true,
      condenserTransferCoefficient: 1000, extractedAir: { temperatureC: given.T_air_extrait, massFlowKgPerS: 0.03 }
    })
    expect(hour.extractedAir.temperatureC).toBe(wanted.theta_amont)
  })

  // The library has no other source. It must refuse one.
  it.each([['unheated-space', 'AMBIENT_AIR']])('is not calculated for %s', (air, source) => {
    expect(from(air).length).toBeGreaterThan(0)
    expect(() => waterHeater(source)).toThrow(/upstreamSource/)
  })
})
