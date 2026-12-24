// What a new French house usually has, as changes to the library's example declarations.
// Shares come from the state observatory of RE2020 buildings (OPEE, export of 6 August 2026,
// 107,526 single-family houses): 94 % heat with a heat pump, the air-to-water double-service
// kind being the most common (43 %), and 98.5 % ventilate by single-flow extraction.
// The product figures below are illustrative. They describe no particular product.
import type { exampleHouse, House } from '../../dist/index.js'
import { controlRange } from './own.ts'
import type { Shutters } from './types.ts'
type AirWaterHouse = ReturnType<typeof exampleHouse<'air-water'>>

const note = (text: string) => 'Atelier typical house — illustrative value, not a real product — ' + text

/** An inverter air-to-water heat pump with a certified rating in place of the method's default tables. */
export function rated(house: AirWaterHouse): AirWaterHouse {
  const pump = house.installation.hp
  return {
    ...house,
    installation: {
      ...house.installation,
      hp: {
        ...pump,
        source: note('inverter air-to-water double-service unit, 5.5 kW at 7 °C air / 35 °C water'),
        heating: {
          ...pump.heating,
          compressor: {
            kind: 'VARIABLE',
            emitterTypology: pump.heating.compressor.emitterTypology,
            continuous: { status: 'SOURCE_DEFAULT' }
          },
          // One certified point: the method derives the other operating points from its own ratios.
          performance: {
            kind: 'SOURCE_COMPLETE_MEASURED_HEATING',
            downstreamSelectionCount: 1,
            upstreamSelectionCount: 1,
            meanWaterTemperaturesC: [32.5],
            airTemperaturesC: [7],
            cop: [[4.5]],
            absorbedPowerW: [[1222]],
            performanceStatus: [['CERTIFIED']],
            nominalHeatingPowerAt7W: 5500,
            measurementProvenance: {
              source: note('full-load point at 7 °C air / 35 °C water, COP 4.5'),
              basis: 'REFERENCE_EQUIPMENT'
            }
          }
        },
        // Hot water at the method's pivot, 7 °C air / 45 °C water.
        ecs: {
          ...pump.ecs,
          performance: { kind: 'MEASURED_PIVOT', status: 'CERTIFIED', copPivot: 3.3, absorbedPowerPivotW: 1600 }
        }
      }
    }
  }
}

/** Humidity-controlled single-flow extraction (hygro B) in place of the fixed-rate one. */
export function hygro<Kind extends House>(house: Kind): Kind {
  const fixed = house.ventilation as Extract<House['ventilation'], { extract: unknown }>
  return {
    ...house,
    scenario: {
      ...house.scenario,
      actualEquipment: {
        ...(house.scenario as { actualEquipment: object }).actualEquipment,
        ventilation: 'HYGRO_SINGLE_FLOW'
      }
    },
    ventilation: {
      // The only assessed hygro B profile the library carries: four main rooms, one bathroom, one separate WC.
      kind: 'ASSESSED_HYGRO_B_F4',
      profile: 'BAHIA_V12_HYGRO_B_F4_1BATH_1WC_PREMIUM_MW',
      optionalElectrofilter: 'ABSENT',
      wetRoomInventory: fixed.wetRoomInventory,
      basis: 'REFERENCE_EQUIPMENT',
      certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT',
      certificationReference: note('components covered by the assessment of the profile'),
      installedCompositionReference: note('kitchen, bathroom and WC extract units, one inlet per main room'),
      applicabilityReference: note('four main rooms, one bathroom, one separate WC'),
      controlReference: note('timed peak in kitchen and WC'),
      fanBaseW: 7,
      fanPeakW: 25,
      fanPowerReference: note('assumed low-consumption fan: 7 W at base flow, 25 W at peak'),
      leakageClass: fixed.extract.leakageClass,
      ducts: fixed.extract.ducts
    }
  }
}

/** What works the shutters, as the library takes it. An automatic control has a clock and no presence detector. */
function worked(shutters: Shutters) {
  if (shutters !== 'auto' && shutters !== 'auto-seldom')
    return {
      words: shutters === 'motor' ? 'motorised' : 'manual',
      control: { gpmControl: 'manual', pmMotorized: shutters === 'motor' }
    } as const
  const { eclimAutoLux, tophLimHighC, tophLimLowC } = controlRange[shutters === 'auto' ? 'closesOften' : 'closesSeldom']
  return {
    words: `automatic (${eclimAutoLux} lux, ${tophLimHighC} and ${tophLimLowC} °C, one end of what products offer)`,
    control: {
      gpmControl: 'auto',
      gpmClockType: 1,
      pmDetecPres: false,
      gpmAutoController: { eclimAutoLux, tophLimHighC, tophLimLowC }
    }
  } as const
}
/** An exterior roller shutter on every window. `closedU` is the window's U with the shutter down. */
export function shuttered<Kind extends House>(house: Kind, closedU: number, shutters: Shutters = true): Kind {
  const types = house.envelope.windowTypes,
    { words, control } = worked(shutters)
  return {
    ...house,
    envelope: {
      ...house.envelope,
      windowTypes: {
        ...types,
        clear: {
          ...types.clear,
          source:
            types.clear.source +
            ' · ' +
            note(words + ' exterior roller shutter, solar and light factors of the library shading example'),
          pmType: 'volet',
          ...control,
          pmAirPassageClass: 1,
          uValueWithPM: closedU,
          protectedAssembledSolarFactors: {
            c: { sw1: 0.02, sw2: 0.045, sw3: 0 },
            e: { sw1: 0.018, sw2: 0.04, sw3: 0 }
          },
          protectedLightTransmission: { global: 0.028, diffuse: 0.016 }
        }
      }
    }
  }
}
