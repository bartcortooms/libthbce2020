import type { House } from './house.js'
import { exampleHouse } from './houses.js'

type FloorHouse = Extract<House, { installation: { kind: 'SHARED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK' } }>

/** Synthetic teaching case. The slab heats, a separate air/air split cools, and both serve the full group. */
export function exampleFloorCooling(): FloorHouse {
  const base = exampleHouse('air-water')
  const { hp, tank, secondary, ecsEmitter, heatingProgramming, unheatedBufferFactor } = base.installation
  const slab = { ...base.envelope.slab, source: 'Synthetic classroom house with heating pipes in the ground slab' }
  delete slab.physicalElection
  const designDepartureC = 35
  const nominalEmitterDropK = 5
  return {
    ...base,
    id: 'lesson-heated-floor-separate-split',
    envelope: { ...base.envelope, slab },
    scenario: {
      kind: 'REFERENCE_EQUIPMENT', id: 'lesson-two-machines', deviations: [],
      actualEquipment: {
        heating: 'HEAT_PUMP_DOUBLE_SERVICE', domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE',
        cooling: 'INDEPENDENT_COOLING_ONLY', ventilation: 'FIXED_SINGLE_FLOW', ceilingFans: 'NONE'
      }
    },
    installation: {
      kind: 'SHARED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK',
      source: 'Synthetic classroom house with a 35/30 °C heating floor and a shared indirect cylinder',
      hp: { ...hp, heating: { ...hp.heating, compressor: { kind: 'ON_OFF', emitterTypology: 1 } } },
      tank, secondary, ecsEmitter, heatingProgramming, unheatedBufferFactor,
      floorEmitter: {
        floorInertia: 'BUILDING_INTEGRATED_STRONG', ceilingBand: 'BELOW_4',
        temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' },
        internalResistanceM2KPerW: 0.25
      },
      hydraulic: {
        groupType: 1, intergroupType: 1, function: 'HEATING', flowControl: 'CONSTANT_INTERMITTENT',
        temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC },
        nominalEmitterDropK, nominalFlowM3PerHour: 0.9, pumpControl: 'CONSTANT_SPEED', groupPumpPowerW: 26,
        feeder: { heatedLengthM: 8, heatedLinearUWattsPerMK: 0.21, unheatedLengthM: 2, unheatedLinearUWattsPerMK: 0.25 },
        intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 }
      },
      generationControl: {
        kind: 'NETWORK_FOLLOWING', distributionMaximumC: designDepartureC - nominalEmitterDropK / 2, generatorMaximumC: 60
      },
      cooling: {
        basis: 'REFERENCE_EQUIPMENT',
        source: 'Synthetic cooling-only split with one indoor unit for 76 m², 3 kW nominal and 1.2 kW absorbed at the pivot',
        generator: {
          kind: 'AIR_OUTDOOR_RECYCLED_AIR_COOLING', service: 'COOLING', category: 'NON_REVERSIBLE_COOLING',
          technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED',
          identicalMachines: 1, idleRatio: { status: 'SOURCE_DEFAULT' }, compressor: { kind: 'ON_OFF', emitterTypology: 4 },
          performance: { kind: 'SOURCE_DEFAULT_EER', absorbedPowerPivotW: 1200 },
          nominalCoolingPowerW: 3000, limits: { selector: 'NONE' }
        },
        emitter: {
          kind: 'SINGLE_NON_DUCTED_AIR_COOLING', spatialClass: 'B', ceilingBand: 'BELOW_4',
          temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, servedAreaRatio: 1, servedEnergyRatio: 1,
          complementaryEmitters: 'NONE', localFans: 'NONE', backLoss: 'NONE', servedAreasM2: [76]
        },
        programming: { kind: 'CLOCK_WITH_ROOM_CONTROL' }
      }
    }
  }
}
