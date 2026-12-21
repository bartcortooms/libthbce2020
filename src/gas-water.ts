import type { House } from './house.js'
import { exampleHouse } from './houses.js'

type Combi = Extract<House, { installation: { kind: 'SHARED_NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ECS' } }>
type GasWater = Extract<House, { installation: { kind: 'DIRECT_JOULE_WITH_STANDALONE_INSTANTANEOUS_GAS_ECS' } }>

const basis = 'REFERENCE_EQUIPMENT'
const lesson = (choice: string) => 'Synthetic classroom house — ' + choice
const operatingWaterC = 55
const operatingWaterSource = lesson('55 °C at the generator, 53 °C in the hot-water distribution')

// Keep the same taps and pipework when removing the electric cylinder.
function classroom() {
  const { installation, initial, ...house } = exampleHouse('gas')
  const { gasHeating, ...roomStart } = initial
  const { gasHeatingInstallation, heatingProgramming, ecsEmitter } = installation
  const { heatedPipeLength, pipeInternalDiameter, identicalNetworks, distributionTemperature,
    outsidePipe, primaryNetwork, greywaterRecovery, drawSchedule } = installation.domesticHotWater.secondary
  const domesticHotWater: Combi['installation']['domesticHotWater'] = {
    kind: 'INSTANTANEOUS',
    distribution: { heatedPipeLength, pipeInternalDiameter, identicalNetworks, distributionTemperature,
      outsidePipe, primaryNetwork, greywaterRecovery, drawSchedule, storage: 'NONE' }
  }
  return { house, roomStart, gasHeating, radiator: gasHeatingInstallation,
    controls: { heatingProgramming, ecsEmitter, domesticHotWater } }
}

/** One condensing boiler. Hot water takes priority over the radiators each hour. */
export function exampleCombi(): Combi {
  const { house, roomStart, gasHeating, radiator, controls } = classroom()
  const id = 'lesson-combi'
  const source = lesson('one indoor fan-assisted condensing boiler serving radiators and instantaneous hot water')
  const circuit = { groupId: id + '-part-group', generationId: id + '-generation' }
  const owner = { ...circuit, generatorId: id + '-boiler' }
  const idleService = () => ({ suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 })
  const checkpoint = () => ({
    boiler: { ...owner, endHour: 0, heating: idleService(), ecs: idleService() },
    recoveredGenerationHeat: { convective: 0, radiative: 0 }
  })
  return {
    ...house, id,
    scenario: {
      kind: basis, id: id + '-system', deviations: [],
      actualEquipment: { heating: 'GAS_CONDENSING', domesticHotWater: 'INSTANTANEOUS_GAS_BOILER',
        cooling: 'NONE', ventilation: 'FIXED_SINGLE_FLOW', ceilingFans: 'NONE' }
    },
    installation: {
      kind: 'SHARED_NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ECS', basis, source, ...controls,
      sharedGasHeatingInstallation: {
        ...radiator, source, ecsOperatingWaterC: operatingWaterC, ecsOperatingWaterSource: operatingWaterSource,
        generator: {
          ...radiator.generator, ...owner, service: 'HEATING_AND_ECS', productId: 'classroom-combi-21',
          nominalPower: 21000, intermediatePower: 6300,
          source: lesson('21 kW combi boiler, 6.3 kW intermediate point and conventional performance')
        },
        hydraulic: { ...radiator.hydraulic, ...circuit, groupCircuitId: id + '-radiators', intergroupId: id + '-intergroup' }
      }
    },
    initial: {
      ...roomStart,
      sharedGasHeating: {
        thC: { checkpoint: checkpoint(), hydraulic: { ...gasHeating.thC.hydraulic, ...circuit },
          remainingEnergyWh: 0, undersizedHours: 0, ecsRemainingEnergyWh: 0, ecsUndersizedHours: 0,
          source: lesson('Th-C starts with both services off, 20 °C water and no unmet demand') },
        thD: { checkpoint: { ...checkpoint(), hydraulic: { ...gasHeating.thD.checkpoint.hydraulic, ...circuit },
          undersizedHours: 0, ecsRemainingEnergy: 0, ecsUndersizedHours: 0, startupConvention: 'CALLER_AUTHORED_MODE_OWNED' },
          source: lesson('independent Th-D start with both services off, 20 °C water and no unmet demand') }
      }
    }
  }
}

/** A dedicated pilot-free type 104 gas water heater beside independent electric panels. */
export function exampleGasWater(): GasWater {
  const { house, roomStart, controls } = classroom()
  const { emitter, heatingGenerator } = exampleHouse('electric').installation
  const id = 'lesson-gas-water'
  const source = lesson('electric room panels and a separate indoor 21 kW gas water heater without a pilot')
  const owner = { groupId: id + '-part-group', generationId: id + '-water-supply', generatorId: id + '-heater' }
  const conventional = () => ({ status: 'SOURCE_DEFAULT', source: lesson('use the type 104 convention') } as const)
  const checkpoint = () => ({
    waterHeater: { ...owner, endHour: 0, suppliedEnergy: 0, runtimeRatio: 0,
      waterTemperatureC: 20, lastActiveStandbyLossEnergy: 0 },
    recoveredGenerationHeat: { convective: 0, radiative: 0 }
  })
  return {
    ...house, id,
    scenario: {
      kind: basis, id: id + '-system', deviations: [],
      actualEquipment: { heating: 'DIRECT_JOULE', domesticHotWater: 'INSTANTANEOUS_GAS_WATER_HEATER',
        cooling: 'NONE', ventilation: 'FIXED_SINGLE_FLOW', ceilingFans: 'NONE' }
    },
    installation: {
      kind: 'DIRECT_JOULE_WITH_STANDALONE_INSTANTANEOUS_GAS_ECS', basis, source, ...controls, emitter, heatingGenerator,
      standaloneGasHotWaterInstallation: {
        basis, source, operatingWaterC, operatingWaterSource,
        generationAmbient: {
          heatingServiceIndicator: 0, coolingServiceIndicator: 0, unheatedBufferFactor: 'NOT_APPLICABLE_HEATED_VOLUME',
          thDModeExtension: 'DEDICATED_ECS_GENERATION_AMBIENT',
          source: lesson('use the heated-volume hot-water ambient in both modes, independent of the panels')
        },
        generator: {
          ...owner, kind: 'INSTANTANEOUS_NATURAL_GAS_WATER_HEATER', type: 104, fuel: 'NATURAL_GAS',
          service: 'ECS_ONLY', pilot: 'NONE', count: 1, productId: 'classroom-water-heater-21', basis,
          source: lesson('21 kW fan-assisted water heater, isolated connection'),
          connection: 'ISOLATED', location: 'HEATED_VOLUME', wallLossCategory: 2, nominalPowerKW: 21,
          nominalEfficiency: conventional(), standbyLossAt30: conventional(), minimumWaterTemperature: conventional(),
          nominalAuxiliary: { status: 'ACTUAL', powerW: 28, source: lesson('assume 28 W with the fan operating') },
          standbyAuxiliaryPowerW: 1.5, standbyAuxiliarySource: lesson('assume 1.5 W for the idle electronics')
        }
      }
    },
    initial: {
      ...roomStart,
      standaloneGasHotWater: {
        thC: { checkpoint: checkpoint(), remainingEnergyWh: 0, undersizedHours: 0,
          source: lesson('Th-C starts at 20 °C before the first draw with no standby history or unmet demand') },
        thD: { checkpoint: { ...checkpoint(), remainingEnergy: 0, undersizedHours: 0,
          startupConvention: 'CALLER_AUTHORED_MODE_OWNED' },
          source: lesson('independent Th-D start at 20 °C before the first draw with no standby history or unmet demand') }
      }
    }
  }
}
