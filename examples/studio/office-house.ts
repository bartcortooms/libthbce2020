// Offices that the visitor describes with nine settings: what each choice means, and the declaration that the library takes.
// The values behind the words are in office-values.ts.
import {
  airing,
  peoplePerM2,
  pumps,
  automaticBlind,
  blindsDown,
  bridges,
  building,
  fabrics,
  glasses,
  lights,
  machines,
  permit,
  rooms,
  tank
} from './office-values.ts'
import { siteOfZone } from './weather.ts'
import { describedOffices } from './house-kind.ts'
import { L, fixed, n } from './i18n.ts'
import type { BioclimaticDeclaration } from '../../dist/index.js'
import type { Offices as OfficeSettings, Zone } from './types.ts'

type Offices = OfficeSettings & { zone: Zone }
export type OfficeKey = keyof OfficeSettings
export const usualOffices: Readonly<OfficeSettings> = Object.freeze({
  officeSize: 300,
  storeys: 2,
  bays: 25,
  officeGlass: 'double',
  blinds: 'hand',
  fabric: 'usual',
  air: 'recovery',
  plant: 'reversible',
  lamps: 'switch'
})
export const officeKeys = Object.keys(usualOffices) as OfficeKey[]
export const isOfficeKey = (key: string): key is OfficeKey => officeKeys.includes(key as OfficeKey)

/** What each setting can be. */
export const officeValues: { readonly [Key in OfficeKey]: readonly OfficeSettings[Key][] } = {
  officeSize: [150, 300, 1000],
  storeys: [1, 2, 3],
  bays: [15, 25, 45],
  officeGlass: ['clear', 'double', 'solar', 'triple'],
  blinds: ['none', 'hand', 'auto'],
  fabric: ['low', 'usual', 'high'],
  air: ['extract', 'recovery', 'always'],
  plant: ['radiators', 'pump', 'modest', 'reversible', 'efficient'],
  lamps: ['strong', 'switch', 'auto']
}
export const officeTitles = (): Record<OfficeKey, string> => ({
  officeSize: L('Surface', 'Floor area'),
  storeys: L('Étages', 'Storeys'),
  bays: L('Part de fenêtres', 'Share of windows'),
  officeGlass: L('Vitrage', 'Glazing'),
  blinds: L('Stores', 'Blinds'),
  fabric: L('Isolation', 'Insulation'),
  air: L('Ventilation', 'Ventilation'),
  plant: L('Chauffage et froid', 'Heating and cooling'),
  lamps: L('Éclairage', 'Lighting')
})
/** One setting in words, with the value that the calculation uses, and the same in a few characters where a list has no more room. */
type Said = [words: string, value: string, brief?: string]
const ofFabric = ({ fabric }: OfficeSettings): Said => {
  const { wall, roof } = fabrics[fabric]
  return [
    { low: L('Faible', 'Low'), usual: L('Courante', 'Usual'), high: L('Renforcée', 'High') }[fabric],
    L(`U murs ${fixed(wall, 2)}, toit ${fixed(roof, 2)}`, `U walls ${fixed(wall, 2)}, roof ${fixed(roof, 2)}`) +
      ' W/(m²·K)',
    L('U murs ', 'U walls ') + fixed(wall, 2)
  ]
}
const ofGlass = ({ officeGlass }: OfficeSettings): Said => {
  const { u, solar } = glasses[officeGlass]
  return [
    {
      clear: L('Double clair', 'Clear double'),
      double: L('Double courant', 'Usual double'),
      solar: L('Double, contrôle solaire', 'Double, solar control'),
      triple: L('Triple', 'Triple')
    }[officeGlass],
    `Uw ${fixed(u, 1)} W/(m²·K), Sw ${fixed(solar, 2)}`,
    'Uw ' + fixed(u, 1)
  ]
}
const ofAir = ({ air }: OfficeSettings): Said => {
  const recovered = L(
      `, ${n(100 * airing.recovered, 0)}\u00a0% de chaleur récupérée`,
      `, ${n(100 * airing.recovered, 0)}% of the heat recovered`
    ),
    flow = n(airing.inUse, 1) + ' m³/(h·m²)',
    less = flow + L(`, ${n(airing.whenEmpty, 1)} sans personne`, `, ${n(airing.whenEmpty, 1)} with nobody there`)
  return {
    extract: [L('Simple flux, réduite la nuit', 'Extract only, low at night'), less],
    recovery: [L('Double flux, réduite la nuit', 'Heat recovery, low at night'), less + recovered],
    always: [L('Double flux, jour et nuit', 'Heat recovery, day and night'), flow + recovered]
  }[air] as Said
}
const ofPlant = ({ plant }: OfficeSettings): Said => {
  if (plant === 'radiators')
    return [L('Radiateurs électriques', 'Electric heaters'), L('sans climatisation', 'no cooling')]
  const { cop, eer } = pumps[plant],
    brief = 'COP ' + fixed(cop, 1)
  return eer
    ? [
        {
          modest: L('Réversible, peu performante', 'Reversible, less efficient'),
          reversible: L('Pompe à chaleur réversible', 'Reversible heat pump'),
          efficient: L('Réversible, très performante', 'Reversible, very efficient')
        }[plant as 'modest'],
        brief + L(', froid EER ', ', cooling EER ') + fixed(eer, 1),
        brief
      ]
    : [L('Pompe à chaleur', 'Heat pump'), brief + L(', sans climatisation', ', no cooling'), brief]
}
const ofLamps = ({ lamps }: OfficeSettings): Said => {
  const { desks, corridors } = lights[lamps],
    watts = n(desks.w, 0) + ' W/m²'
  return [
    {
      strong: L('Puissant, interrupteurs', 'High power, switches'),
      switch: L('LED, interrupteurs', 'LED, switches'),
      auto: L('LED, selon présence et jour', 'LED, by presence and daylight')
    }[lamps],
    watts +
      L(`, circulations ${n(corridors.w, 1)}`, `, corridors ${n(corridors.w, 1)}`) +
      (corridors.presence > desks.presence ? L(' automatique', ' automatic') : ''),
    watts
  ]
}
const said: Record<OfficeKey, (offices: OfficeSettings) => Said> = {
  officeSize: ({ officeSize }) => [
    n(officeSize, 0) + ' m²',
    L(`environ ${n(officeSize * peoplePerM2, 0)} personnes`, `about ${n(officeSize * peoplePerM2, 0)} people`)
  ],
  storeys: ({ storeys }) => [
    [L('De plain-pied', 'One storey'), L('Un étage', 'Two storeys'), L('Deux étages', 'Three storeys')][storeys - 1],
    L(`${storeys} niveau${storeys > 1 ? 'x' : ''}`, `${storeys} level${storeys > 1 ? 's' : ''}`)
  ],
  bays: ({ bays }) => [
    bays < 20 ? L('Petite', 'Small') : bays < 40 ? L('Moyenne', 'Medium') : L('Grande', 'Large'),
    L(
      `${bays}\u00a0% des grandes façades, ${n(bays / 2, 1)}\u00a0% des petites`,
      `${bays}% of the long sides, ${n(bays / 2, 1)}% of the short ones`
    ),
    bays + L('\u00a0%', '%')
  ],
  officeGlass: ofGlass,
  blinds: ({ blinds }) => [
    {
      none: L('Aucun', 'None'),
      hand: L('Extérieurs, à la main', 'Outside, by hand'),
      auto: L('Extérieurs, automatiques', 'Outside, automatic')
    }[blinds],
    blinds === 'none'
      ? L('fenêtres sans protection', 'windows without protection')
      : L('baissés, ils laissent entrer ', 'when down they let in ') +
        n(100 * blindsDown[blinds].solar, 0) +
        L('\u00a0% du soleil', '% of the sun')
  ],
  fabric: ofFabric,
  air: ofAir,
  plant: ofPlant,
  lamps: ofLamps
}
export const officeWords = (key: OfficeKey, offices: OfficeSettings): Said => said[key](offices)

/** The building as a box: its length along the street, its depth, and its storeys of 3 m. */
function boxOf({ officeSize, storeys }: Offices) {
  const foot = officeSize / storeys / building.usedShare,
    depth = Math.min(building.deepestM, Math.max(8, Math.sqrt(foot * 0.7)))
  return { foot, depth, width: foot / depth, height: building.storeyM * storeys }
}
const factors = (solar: number) => {
  const part = { sw1: solar * 0.9, sw2: solar * 0.1, sw3: 0 }
  return { c: part, e: part }
}
const compressor = { kind: 'VARIABLE', emitterTypology: 3, continuous: { status: 'SOURCE_DEFAULT' } },
  emitted = { status: 'CERTIFIED', variationK: machines.variationK }
/** `isCooled`, `heating` and `heatingEmitter` of each plant. */
function plantOf({ plant, air, officeSize }: Offices) {
  const watts = (air === 'extract' ? machines.wattsPerM2Extract : machines.wattsPerM2) * officeSize
  if (plant === 'radiators')
    return {
      heating: { kind: 'ELECTRIC', nominalPowerW: watts, restart: 'OPTIMIZER' },
      heatingEmitter: {
        convectionCategory: 'WALL_RADIANT',
        spatialClass: 'B3',
        ceilingBand: 'BELOW_4',
        temporalControl: 'TOTAL_SHUTOFF'
      }
    }
  const { cop, eer } = pumps[plant]
  const warm = {
      compressor,
      limits: { selector: 'NONE' },
      performance: {
        ...{ kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [7], indoorAirTemperaturesC: [20], cop: [[cop]] },
        ...{ absorbedPowerW: [[watts / cop]], performanceStatus: [['CERTIFIED']], nominalHeatingPowerAt7W: watts }
      }
    },
    idleRatio = { status: 'CERTIFIED', ratio: machines.idleRatio }
  if (!eer)
    return {
      heating: { kind: 'AIR_TO_AIR', restart: 'OPTIMIZER', machine: { identicalMachines: 1, idleRatio, ...warm } },
      heatingEmitter: {
        convectionCategory: 'AIR_HEATING',
        spatialClass: 'C',
        ceilingBand: 'BELOW_4',
        temporalControl: emitted
      }
    }
  return {
    heating: {
      kind: 'REVERSIBLE_AIR_TO_AIR',
      restart: 'OPTIMIZER',
      machine: {
        identicalMachines: 1,
        idleRatio,
        heating: warm,
        cooling: {
          compressor,
          limits: { selector: 'NONE' },
          nominalCoolingPowerW: watts,
          performance: {
            ...{ kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [35], indoorAirTemperaturesC: [27], eer: [[eer]] },
            ...{ absorbedPowerW: [[watts / eer]], performanceStatus: [['CERTIFIED']] }
          }
        }
      },
      cooling: { restart: 'CLOCK_WITH_ROOM_CONTROL' },
      units: [
        {
          ceilingBand: 'BELOW_4',
          heating: { servedAreaRatio: 1, spatialClass: 'C', temporalControl: emitted },
          cooling: { servedAreaRatio: 1, temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'NO_TOTAL_SHUTOFF' } }
        }
      ]
    }
  }
}
const ducts = { leakageClass: 'DEFAULT', areaM2: 'DEFAULT', shareInHeatedVolume: 'DEFAULT', resistanceM2KPerW: 0.6 }
/** Fresh air while people are there. Without them little is left of it, unless it runs all the time. */
function airOf({ air, officeSize }: Offices) {
  const flow = airing.inUse * officeSize,
    empty = (air === 'always' ? airing.inUse : airing.whenEmpty) * officeSize,
    side = (id: string) => ({
      terminals: [{ id, flowInUse: flow, flowWhenEmpty: empty, control: 'NONE', excess: 'SELF_REGULATING' as const }],
      ducts
    }),
    fanOf = (wattsPerM3h: number) => ({ inUseW: wattsPerM3h * flow, whenEmptyW: wattsPerM3h * empty }),
    fan = fanOf(airing.balancedFanWPerM3h)
  if (air === 'extract')
    return {
      unit: 'NONE',
      extractOnly: [{ id: 'extract', ...side('stale'), fan: fanOf(airing.extractFanWPerM3h) }],
      airingByHand: 'NONE'
    }
  const open = { outdoorAboveC: 12, indoorAboveC: 22 }
  return {
    unit: {
      supply: side('fresh'),
      extract: side('stale'),
      ductAmbientReductionFactor: 1,
      fans: { supply: fan, extract: fan },
      exchanger: {
        efficiency: airing.recovered,
        efficiencyStatus: 'CERTIFIED',
        electricalPowerW: 0,
        bypass: { heatingSeason: { outdoorAboveC: 12, indoorAboveC: 24 }, restOfYear: open }
      },
      evaporativeCooling: 'NONE',
      extraVentilation: 'NONE'
    },
    extractOnly: [],
    airingByHand: 'NONE'
  }
}
const around = { exposure: 'EXTERIOR', azimuthalMasks: [], nearMasks: [], factorSource: 'DECLARED', bSolar: 1 }
const sides = [
  ['S', 0],
  ['W', 1],
  ['N', 0],
  ['E', 1]
] as const
const azimuths = { S: 0, W: 90, N: 180, E: 270 }
function envelopeOf(office: Offices) {
  const { foot, depth, width, height } = boxOf(office),
    { wall, roof, floor } = fabrics[office.fabric],
    glass = glasses[office.officeGlass],
    groupId = 'offices',
    down = office.blinds === 'none' ? undefined : blindsDown[office.blinds],
    area = (short: 0 | 1) => (short ? depth : width) * height,
    glazed = (short: 0 | 1) => (area(short) * office.bays) / (short ? 200 : 100),
    // Th-Bat 2020, §3.2.7: Sd = α × U / 25.
    solar = (value: number) => ({
      ...around,
      sfC: (building.absorptance * value) / 25,
      sfE: (building.absorptance * value) / 25
    }),
    bridge = (id: string, psiValue: number, side: 'S' | 'W' | 'N' | 'E', length: number) => ({
      ...{ id: id + side, name: id, type: 'declared', groupIds: [groupId], bFactor: 1, psiValue, length },
      ratioPsiBoundary: { kind: 'EXTERIOR' },
      radiation: {
        ...{ mode: 'DETAILED', annexAzimuth: azimuths[side], inclination: 90, masks: 'NONE', sfC: 0.005, sfE: 0.005 },
        exposure: { kind: 'EXTERIOR' }
      }
    })
  return {
    walls: sides.map(([side, short]) => ({
      ...{ id: 'wall' + side, name: 'wall', groupId, area: area(short) - glazed(short), uValue: wall },
      ...{ orientation: side, inclination: 90, opaqueSolar: solar(wall) }
    })),
    roofs: [
      {
        ...{ id: 'roof', name: 'roof', groupId, area: foot, uValue: roof, orientation: 'H', inclination: 0 },
        opaqueSolar: solar(roof)
      }
    ],
    floors: [
      {
        ...{ id: 'floor', name: 'floor', groupId, area: foot, uValue: floor },
        ...{ perimeter: 2 * (width + depth), type: 'GROUND_CONTACT', bFactor: 1 }
      }
    ],
    windows: sides.map(([side, short]) => ({
      ...{ id: 'windows' + side, name: 'windows', type: 'window', groupId, area: glazed(short) },
      ...{ orientation: side, inclination: 90, uValue: glass.u, uValueWithPM: down ? glass.u - down.lessU : glass.u },
      assembledSolarFactors: factors(glass.solar),
      ...(down
        ? {
            protectedAssembledSolarFactors: factors(down.solar),
            protectedLightTransmission: { global: down.light, diffuse: down.diffuseLight },
            pmType: 'store_enroulable',
            pmStoreIsExterior: true,
            pmAirPassageClass: 1,
            ...(office.blinds === 'auto'
              ? {
                  ...{ gpmControl: 'auto', gpmClockType: 1, pmDetecPres: false },
                  gpmAutoController: automaticBlind
                }
              : { gpmControl: 'manual', pmMotorized: false })
          }
        : {}),
      bareLight: { kind: 'declared-integrated', tliSp: glass.light, tlidSp: 0 },
      revealNearMask: { kind: 'none' },
      baySolar: { exposure: 'EXTERIOR_AIR', azimuthalMasks: [], bSolar: 1, nearMasks: [] },
      ...{ aouvMaxFraction: building.opening, openingType: 'coulissant', hasSecondPM: false }
    })),
    linearThermalBridges: sides.flatMap(([side, short]) => {
      const length = short ? depth : width
      return [
        bridge('edges', bridges.edges, side, 2 * length),
        ...(office.storeys > 1 ? [bridge('floors', bridges.floors, side, (office.storeys - 1) * length)] : [])
      ]
    }),
    pointThermalBridges: [],
    q4PaSurf: building.q4PaSurf,
    windExposure: 'average'
  }
}
/** The declaration of the library (`BioclimaticDeclaration` with `officeEquipment`). */
export function declareOffices(office: Offices): BioclimaticDeclaration {
  const { officeSize: size, storeys, zone } = office,
    { desks, corridors } = lights[office.lamps],
    lamps = ({ w, presence, day }: { w: number; presence: number; day: number }) => ({
      ...{ powerWPerM2: w, controlPowerWPerM2: 0.1, presenceControl: presence, daylightControl: day },
      separateDaylightControl: false
    })
  return {
    id: describedOffices,
    assumptions: [],
    dhFiling: { permitDepositDate: permit.date, category: permit.category },
    bbio: {
      initialization: { mode: 'fixed', fixed: { air: 19, mass: 18 } },
      initialHumidity: [{ groupId: 'offices', endHour: 0, humidity: 0.0035 }]
    },
    building: {
      id: 'office',
      name: 'Offices',
      location: siteOfZone(zone),
      noiseZone: permit.noise,
      envelope: envelopeOf(office),
      regulatoryReferenceSurface: {
        basis: 'SU',
        value: size,
        scope: { kind: 'whole-building' },
        provenance: { source: 'atelier', sourceField: 'officeSize' }
      },
      zones: [
        {
          ...{
            id: 'zone',
            name: 'Offices',
            usage: 3,
            isHeated: true,
            isCooled: office.plant !== 'radiators' && office.plant !== 'pump'
          },
          infiltrationGeometry: {
            hZone: building.storeyM * storeys,
            pressureHeightBand: 'BELOW_15_M',
            winterTraversant: true
          },
          groups: [
            {
              ...{
                id: 'offices',
                name: 'Offices',
                zoneId: 'zone',
                area: size,
                volume: building.ceilingM * size,
                height: building.ceilingM
              },
              inertiaClass: building.inertia,
              openingStackHeight: { kind: 'GENERAL' },
              roomLighting: {
                kind: 'COMPLETE_GROUP_AREA',
                locals: rooms.map(room => ({
                  ...{ id: room.type, ...room },
                  lamps:
                    room.type === 'OFFICE'
                      ? { ...lamps(desks), desk: { illuminanceLux: 500, wattsPerM2PerLux: desks.w / 500 } }
                      : lamps(room.type === 'MEETING_ROOM' ? desks : corridors)
                }))
              }
            }
          ]
        }
      ]
    },
    officeEquipment: {
      ventilation: airOf(office),
      ...plantOf(office),
      hotWater: {
        ...{
          kind: 'ELECTRIC_TANKS',
          count: Math.ceil(size / tank.forM2),
          volumeL: tank.volumeL,
          nominalPowerW: tank.powerW
        },
        ...{ loss: { status: 'DEFAULT', orientation: 'VERTICAL' }, maximumTemperatureC: 100 },
        controller: { sensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'DECLARED', kelvin: 5 } },
        pipes: { lengthM: 'DEFAULT', internalDiameterM: 0.014, temperatureC: 53 },
        taps: { mixingShares: { ordinary: 0, economic: 1, timed: 0 }, applianceClass: 'SHOWERS_ONLY' }
      },
      slowInertia: {
        sequential: { type: 3 },
        annual: { type: 1 },
        ...{ sequentialExchangeAreaRatio: 2, annualExchangeAreaRatio: 2 }
      },
      floorAboveGround: 0,
      windExposure: 'average'
    }
  } as unknown as BioclimaticDeclaration
}
