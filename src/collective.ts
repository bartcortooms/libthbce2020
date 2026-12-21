import type { BioclimaticDeclaration } from './house.js'
import { UsageType } from './method/core/building/types.js'
import { calculateSlabOnGroundUValue } from './method/core/building/slab-on-ground.js'
import { expressCalculatedOpaqueUValue } from './method/core/building/opaque-surface-resistance.js'
import { createStandardCollectiveDwellingInfo } from './method/core/internal-gains/collective-scenario.js'
import { deriveResidentialBbioHygieneFlows } from './method/core/ventilation/conventional-ventilation-flows.js'
import { meters, squareMeterKelvinPerWatt, squareMeters, wattsPerMeterKelvin } from './method/utils/units.js'

type Envelope = BioclimaticDeclaration['building']['envelope']

/** 🔧 Invented three-flat exercise. Every dwelling has one fixed east-facing bay. */
export function exampleCollective(): BioclimaticDeclaration {
  const zoneId = 'apartments'
  const flats = [
    { id: 'ground', name: 'Ground floor', humidity: 0.004 },
    { id: 'middle', name: 'Middle floor', humidity: 0.006 },
    { id: 'top', name: 'Top floor', humidity: 0.008 }
  ]
  const source = 'Synthetic three-flat classroom study'
  // ✅ Collective occupancy scenario, Eqs. 33–34. The standard dwelling-local
  // fraction affects gains. The declared 60 m² SHAB per group stays intact.
  const scenario = createStandardCollectiveDwellingInfo(squareMeters(180), 3)
  // ✅ Arrêté du 24 mars 1982, arts. 3–4 and FAQ-006. Each flat has the
  // same complete wet-room inventory and its own conventional system.
  const rooms = { numberOfMainRooms: 3, numberOfBathroomsWithWc: 0, numberOfBathroomsWithoutWc: 1,
    numberOfSeparateWcs: 1, numberOfOtherWetRooms: 0 }
  const hygieneFlow = deriveResidentialBbioHygieneFlows(rooms).weighted

  // 🔧 Synthetic classroom slab construction, continuous insulation and
  // no integrated heating. Only the bottom flat touches the ground.
  const slab = calculateSlabOnGroundUValue({
    area: squareMeters(60), perimeter: meters(31), wallThickness: meters(0.35),
    soilConductivity: wattsPerMeterKelvin(2), effectiveFloorResistance: squareMeterKelvinPerWatt(3.2),
    surfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' }, insulation: { kind: 'CONTINUOUS' }
  })
  const { uValue } = expressCalculatedOpaqueUValue(slab, 'Teaching block slab')
  const walls: Envelope['walls'] = []
  const windows: Envelope['windows'] = []
  for (const { id: groupId } of flats) {
    // The interior footprint is 7.5 × 8 m. Net walls exclude the 6 m²
    // opening exactly once. All assemblies and unshaded exposures are invented.
    for (const orientation of ['N', 'E', 'S', 'W'] as const) {
      const length = orientation === 'N' || orientation === 'S' ? 7.5 : 8
      walls.push({
        id: groupId + '-' + orientation, groupId, name: orientation + ' wall',
        orientation, inclination: 90, area: 2.5 * length - (orientation === 'E' ? 6 : 0), uValue: 0.23,
        opaqueSolar: { exposure: 'EXTERIOR', factorSource: 'COLOR_CLASS', colorClass: 'MOYEN',
          bSolar: 1, azimuthalMasks: [], nearMasks: [] }
      })
    }
    windows.push({
      id: groupId + '-bay', groupId, name: 'Fixed glazing', type: 'window',
      area: 6, orientation: 'E', inclination: 90, uValue: 1.35,
      aouvMaxFraction: 0, hasSecondPM: false,
      assembledSolarFactors: { c: { sw1: 0.45, sw2: 0.09, sw3: 0 } },
      baySolar: { exposure: 'EXTERIOR_AIR', bSolar: 1, azimuthalMasks: [], nearMasks: [] },
      bareLight: { kind: 'declared-integrated', tliSp: 0.62, tlidSp: 0.08 },
      revealNearMask: { kind: 'none' }
    })
  }
  return {
    id: 'three-flats',
    building: {
      id: 'teaching-block', name: 'Three stacked flats', noiseZone: 'BR1',
      location: { climateZone: 'H2b', department: '18', postalCode: '18000',
        latitude: 47.2, longitude: 2.6, altitude: 120, timeZone: 1 },
      regulatoryReferenceSurface: { basis: 'SHAB', value: 180, scope: { kind: 'whole-building' },
        provenance: { source, sourceField: 'building.regulatoryReferenceSurface.value' } },
      zones: [{
        id: zoneId, name: 'Three flats', usage: UsageType.COLLECTIVE_HOUSING, isHeated: true, isCooled: false,
        dwellingInfo: { ...scenario, numberOfMainRooms: rooms.numberOfMainRooms },
        infiltrationGeometry: { hZone: 7.5, winterTraversant: false },
        groups: flats.map(({ id, name }, index) => ({
          id, name, zoneId, area: 60, volume: 150, height: 2.5, inertiaClass: 3,
          surventilationTraversant: false, openingStackHeight: { kind: 'GENERAL' },
          regulatoryReferenceSurface: { value: 60, basis: 'SHAB', provenance: { source,
            sourceField: 'building.zones[0].groups[' + index + '].regulatoryReferenceSurface.value' } },
          residentialBbioVentilationSystems: [{ groupId: id, systemId: id + '-ventilation', hygieneFlow }]
        }))
      }],
      envelope: {
        walls, windows, q4PaSurf: 0.5, windExposure: 'average',
        floors: [{ id: 'slab', name: 'Ground slab', groupId: 'ground', area: 60, perimeter: 31,
          type: 'GROUND_CONTACT', bFactor: 1, uValue }],
        roofs: [{ id: 'roof', name: 'Flat roof', groupId: 'top', area: 60, inclination: 0,
          orientation: 'H', uValue: 0.16, opaqueSolar: { exposure: 'EXTERIOR',
            factorSource: 'COLOR_CLASS', colorClass: 'CLAIR', bSolar: 1, azimuthalMasks: [], nearMasks: [] } }],
        linearThermalBridges: [], pointThermalBridges: []
      }
    },
    bbio: {
      initialization: { mode: 'fixed', fixed: { air: 19, mass: 18 } },
      sharedZoneBbio: {
        zoneId, hall: 'FICTITIOUS', airInlets: 'NONE', floorAboveGround: 0,
        initialHumidity: flats.map(({ id, humidity }) => ({ groupId: id, endHour: 0, humidity }))
      }
    },
    assumptions: [
      { inputPath: 'building', basis: 'CALLER_ASSUMPTION', source,
        description: 'Three identical single-aspect flats, 60 m² SHAB each, fixed glass, ideal junctions and no separate circulation group.' },
      { inputPath: 'building.envelope.floors[0].uValue', basis: 'CALLER_ASSUMPTION', source,
        description: 'Continuous slab with downward heat flow, 0.35 m walls, soil conductivity 2 W/(m·K) and effective resistance 3.2 m²·K/W.' },
      { inputPath: 'building.zones[0].groups', basis: 'CALLER_ASSUMPTION', source,
        description: 'Each flat has three main rooms, a kitchen, one bathroom without WC, a separate WC and no other wet room.' },
      { inputPath: 'bbio.initialization', basis: 'CALLER_ASSUMPTION', source,
        description: 'Air starts at 19 °C and mass at 18 °C in all three flats.' },
      { inputPath: 'bbio.sharedZoneBbio', basis: 'CALLER_ASSUMPTION', source,
        description: 'One shared pressure zone with a fictitious Hall. The three initial water contents are independent teaching inputs.' }
    ]
  }
}
