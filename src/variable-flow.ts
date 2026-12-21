import { exampleHouse } from './houses.js'

type Radiators = ReturnType<typeof exampleHouse<'air-water'>>

/**
 * Synthetic outdoor reset with the same design temperatures as the original radiators.
 * ✅ Eq901 uses the mean design temperature. Table 96 sets the two elected conventions.
 */
export function exampleVariableFlow(): Radiators {
  const house = exampleHouse('air-water')
  const id = 'lesson-variable-radiators'
  const { installation } = house
  const { hydraulic } = installation
  if (hydraulic.temperatureControl.kind !== 'CONSTANT_RETURN') {
    throw new Error('The radiator comparison needs a reference design return temperature.')
  }
  const designDepartureC = hydraulic.temperatureControl.designReturnC + hydraulic.nominalEmitterDropK
  return {
    ...house, id, scenario: { ...house.scenario, id: id + '-system' },
    installation: {
      ...installation,
      source: 'Teaching example with variable flow, zero minimum bypass, outdoor reset and a variable speed circulator',
      hydraulic: {
        ...hydraulic,
        flowControl: 'VARIABLE', residualFlowM3PerHour: 0, pumpControl: 'VARIABLE_CONSTANT_PRESSURE',
        temperatureControl: {
          kind: 'OUTDOOR_MODULATED', designDepartureC,
          minimumDepartureC: { kind: 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE' },
          limitOutdoorC: { kind: 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT' },
          baseOutdoorC: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' }
        }
      }
    }
  }
}
