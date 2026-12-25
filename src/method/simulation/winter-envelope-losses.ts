import type { AttributedEnvelopeTransmissionComponent } from '../core/thermal-model/envelope-transmission-adapter.js';
import { Orientation, VRBoxConfiguration, type Envelope, type EnvelopeOrientation } from '../core/building/types.js';
import type { SquareMeters } from '../utils/units.js';
import { VENTILATION_CONSTANTS } from '../core/ventilation/types.js';
import { SIMULATION_CONSTANTS } from './types.js';
import {
  calculateLinearBridgeTransmission,
  calculateOpaqueTransmission,
} from '../core/thermal-model/envelope-transmission.js';

/** ✅ Annexe III §13.1.3.5 Eqs. 2404/2407/2408, IMOIS ≤ 2; nonleap climate calendar (§3.1). */
const WINTER_HOURS = (31 + 28) * 24;

/** W/K, including the producer's b_therm exactly once. No area normalization. */
export interface StaticEnvelopeLosses {
  upperOpaqueWPerK: number;
  verticalOpaqueWPerK: number;
  lowerOpaqueWPerK: number;
  linearBridgesWPerK: number;
}

const STATIC_KEYS: ReadonlyArray<keyof StaticEnvelopeLosses> = [
  'upperOpaqueWPerK', 'verticalOpaqueWPerK', 'lowerOpaqueWPerK', 'linearBridgesWPerK',
];

function finiteSum(left: number, right: number, label: string): number {
  const sum = left + right;
  if (!Number.isFinite(sum)) {
    throw new Error(`Envelope recap ${label} sum is not representable as a finite number.`);
  }
  return sum;
}

type PermeabilityValue = {
  status: 'available';
  permeabilityAreaM2: number;
  effectiveQ4PaSurf: number;
} | {
  status: 'unavailable';
  reason: 'invalid-permeability-input' | 'zero-permeability-area' |
    'unrepresentable-permeability-aggregation' | 'unavailable-zone-permeability';
};

export interface EnvelopePermeabilityReport {
  zones: Array<{ zoneId: string; permeability: PermeabilityValue }>;
  building: PermeabilityValue;
  /** Static Th-B Eq.2393 outputs, independent of Q4 and winter coverage. */
  zoneAreas?: Array<{ zoneId: string; area: ZonePermeabilityAreaRecap }>;
}

export type ZonePermeabilityAreaRecap = {
  status: 'available';
  permeabilityAreaM2: number;
  referenceSurfaceM2: SquareMeters;
  areaPerReferenceSurface: number;
} | {
  status: 'unavailable';
  reason: 'invalid-permeability-area' | 'missing-zone-reference-surface' |
    'invalid-zone-reference-surface' | 'unrepresentable-area-recap';
};

/** Actual prepared operands; the admitted source contract has one effective Q4 per zone. */
export interface ZonePermeabilityObservation {
  zoneId: string;
  effectiveQ4PaSurf: number | undefined;
  groups: readonly { groupId: string; permeabilityAreaM2: number | undefined }[];
}

export interface ZoneLinearBridgeLengthObservation {
  zoneId: string;
  groups: readonly { groupId: string; lengthsM: readonly number[] | undefined }[];
}

export interface ZoneLinearBridgeLengthRecap {
  zoneId: string;
  total: { status: 'available'; lengthM: number } | {
    status: 'unavailable';
    reason: 'missing-group-lengths' | 'invalid-linear-bridge-length' | 'unrepresentable-length-sum';
  };
  perReferenceSurface: {
    status: 'available'; referenceSurfaceM2: number; lengthPerReferenceSurface: number;
  } | {
    status: 'unavailable';
    reason: 'unavailable-length-total' | 'unresolved-zone-reference-surface' |
      'invalid-zone-reference-surface' | 'unrepresentable-length-ratio';
  };
}

/** Actual declared envelope geometry, in m² and degrees; no U, b or RC equivalent areas. */
export interface GroupEnvelopeSurfaceObservation {
  groupId: string;
  opaque: readonly { areaM2: number; inclinationDegrees: number }[] | undefined;
  bays: readonly { areaM2: number; inclinationDegrees: number; orientation?: EnvelopeOrientation }[] | undefined;
}

export interface ZoneEnvelopeSurfaceObservation {
  zoneId: string;
  groups: readonly GroupEnvelopeSurfaceObservation[];
}

type EnvelopeSurfaceTotal = { status: 'available'; areaM2: number } | {
  status: 'unavailable';
  reason: 'missing-group-surfaces' | 'invalid-surface-area' | 'invalid-opaque-inclination' |
    'unsupported-bay-inclination' | 'unrepresentable-area-sum' | 'unavailable-envelope-areas';
};

interface NormalizedEnvelopeSurface {
  total: EnvelopeSurfaceTotal;
  perReferenceSurface: {
    status: 'available'; referenceSurfaceM2: number; areaPerReferenceSurface: number;
  } | {
    status: 'unavailable';
    reason: 'unavailable-area-total' | 'unresolved-zone-reference-surface' |
      'invalid-zone-reference-surface' | 'unrepresentable-area-ratio';
  };
}

type BayCardinal = 'south' | 'north' | 'west' | 'east';
type BayOrientationUnavailable = {
  status: 'unavailable';
  reason: 'unavailable-bay-areas' | 'zero-vertical-bay-area' | 'zero-total-bay-area' |
    'missing-or-invalid-vertical-bearing' | 'unrepresentable-orientation-value' | 'unavailable-group-orientation';
};
export type BayOrientationFraction = { status: 'available'; fraction: number } | BayOrientationUnavailable;
export type GroupBayCardinal = {
  status: 'available'; verticalSectorAreaM2: number; verticalFraction: number; areaM2: number;
} | BayOrientationUnavailable;

export interface GroupBayOrientationRecap {
  groupId: string;
  /** Eq279: 60 <= beta <= 90; Eq281: beta < 60; Eq282: their sum, in m². */
  vertical: EnvelopeSurfaceTotal;
  horizontal: EnvelopeSurfaceTotal;
  total: EnvelopeSurfaceTotal;
  /** Eq280 dimensionless group share: beta=0 area / total; distinct from Eq281. */
  horizontalAtZero: BayOrientationFraction;
  /** Eqs271–278: vertical-sector/Vg, then that fraction times the whole Tg. */
  cardinals: Record<BayCardinal, GroupBayCardinal>;
}

export interface ZoneBayOrientationRecap {
  sourceReading: 'AMB-080';
  authority: 'ENGINEERING_ASSUMPTION';
  contraryPrintedNumerators: 'all-south';
  horizontalScope: 'group-Eq280-share-and-Eq281-area';
  groups: GroupBayOrientationRecap[];
  /** Four named fractions only: sum of owned normalized group areas / sum Tg. */
  fractions: Record<BayCardinal, BayOrientationFraction>;
}

/** ✅ Annexe III §13.1.3.3: m² totals and only the expressly defined m²/m² ratios. */
export interface ZoneEnvelopeSurfaceRecap {
  zoneId: string;
  /** Eq.2388 repeats Aopv/SREF; an Aop/SREF ratio is not defined by this patch. */
  opaque: EnvelopeSurfaceTotal;
  verticalOpaque: NormalizedEnvelopeSurface;
  upperOpaque: NormalizedEnvelopeSurface;
  lowerOpaque: NormalizedEnvelopeSurface;
  envelope: NormalizedEnvelopeSurface;
  bays: NormalizedEnvelopeSurface;
  bayOrientation: ZoneBayOrientationRecap;
}

/**
 * ✅ Annexe III Eqs.286/287: observe the admitted envelope's actual opaque A/β once.
 * Annexe IV Formula15's compound bay is the disjoint Aw+Ac, with the associated
 * window's inclination. Its extra Uc*Ac transmission term is not a second window.
 * Formula16's behind-lintel Ac is already on the prepared opaque path (β=90°).
 */
export function captureGroupEnvelopeSurfaces(
  envelope: Envelope,
  groupId: string,
  components: readonly AttributedEnvelopeTransmissionComponent[]
): GroupEnvelopeSurfaceObservation {
  const opaque = Object.freeze(components.flatMap(component => component.kind === 'opaque'
    ? [Object.freeze({ areaM2: component.area, inclinationDegrees: component.inclinationDegrees })] : []));
  const bays = envelope.windows.filter(window => window.groupId === groupId)
    .map(window => Object.freeze({ areaM2: window.area, inclinationDegrees: window.inclination,
      orientation: window.orientation }));
  if (envelope.vrBoxes !== undefined) for (const box of envelope.vrBoxes) {
    if (box.groupId !== groupId || box.configuration !== VRBoxConfiguration.IN_WINDOW) continue;
    const owners = envelope.windows.filter(window => window.id === box.windowId && window.groupId === groupId);
    // The box inherits geometry from its unique parent bay. Without that
    // owner the orientation report is unavailable.
    if (owners.length !== 1) return { groupId, opaque, bays: undefined };
    bays.push(Object.freeze({ areaM2: box.area, inclinationDegrees: owners[0].inclination,
      orientation: owners[0].orientation }));
  }
  return { groupId, opaque, bays: Object.freeze(bays) };
}

function sumEnvelopeAreas(areas: readonly { areaM2: number }[] | undefined): EnvelopeSurfaceTotal {
  if (areas === undefined) return { status: 'unavailable', reason: 'missing-group-surfaces' };
  let areaM2 = 0;
  for (const area of areas) {
    if (!Number.isFinite(area.areaM2) || area.areaM2 < 0) {
      return { status: 'unavailable', reason: 'invalid-surface-area' };
    }
    areaM2 += area.areaM2;
    if (!Number.isFinite(areaM2)) return { status: 'unavailable', reason: 'unrepresentable-area-sum' };
  }
  return { status: 'available', areaM2 };
}

function sumKnownEnvelopeAreas(totals: readonly EnvelopeSurfaceTotal[]): EnvelopeSurfaceTotal {
  const areas: { areaM2: number }[] = [];
  for (const total of totals) {
    if (total.status === 'unavailable') return total;
    areas.push({ areaM2: total.areaM2 });
  }
  return sumEnvelopeAreas(areas);
}

function normalizeEnvelopeArea(total: EnvelopeSurfaceTotal, surface: number | undefined): NormalizedEnvelopeSurface {
  if (total.status === 'unavailable') {
    return { total, perReferenceSurface: { status: 'unavailable', reason: 'unavailable-area-total' } };
  }
  if (surface === undefined) {
    return { total, perReferenceSurface: { status: 'unavailable', reason: 'unresolved-zone-reference-surface' } };
  }
  if (!Number.isFinite(surface) || surface <= 0) {
    return { total, perReferenceSurface: { status: 'unavailable', reason: 'invalid-zone-reference-surface' } };
  }
  const ratio = total.areaM2 / surface;
  return { total, perReferenceSurface: !Number.isFinite(ratio) || (total.areaM2 > 0 && ratio === 0)
    ? { status: 'unavailable', reason: 'unrepresentable-area-ratio' }
    : { status: 'available', referenceSurfaceM2: surface, areaPerReferenceSurface: ratio } };
}

/** Annexe III §3.2.2 and §5.14.3.4: actual south-origin bearing, never the solar H placeholder. */
function bayCardinal(orientation: EnvelopeOrientation | undefined): BayCardinal | undefined {
  if (typeof orientation === 'number') {
    if (!Number.isFinite(orientation) || orientation < 0 || orientation > 360) return undefined;
    if (orientation <= 45 || orientation >= 315) return 'south';
    if (orientation < 135) return 'west';
    if (orientation <= 225) return 'north';
    return 'east';
  }
  switch (orientation) {
    case Orientation.SOUTH: case Orientation.SOUTHWEST: case Orientation.SOUTHEAST: return 'south';
    case Orientation.NORTH: case Orientation.NORTHWEST: case Orientation.NORTHEAST: return 'north';
    case Orientation.WEST: return 'west';
    case Orientation.EAST: return 'east';
    default: return undefined;
  }
}

function bayFraction(areaM2: number, totalM2: number): BayOrientationFraction {
  if (totalM2 === 0) return { status: 'unavailable', reason: 'zero-total-bay-area' };
  const fraction = areaM2 / totalM2;
  return !Number.isFinite(fraction) || (areaM2 > 0 && fraction === 0)
    ? { status: 'unavailable', reason: 'unrepresentable-orientation-value' }
    : { status: 'available', fraction };
}

function groupBayOrientation(
  group: GroupEnvelopeSurfaceObservation,
  vertical: EnvelopeSurfaceTotal,
  horizontal: EnvelopeSurfaceTotal,
  total: EnvelopeSurfaceTotal,
  atZero: EnvelopeSurfaceTotal
): GroupBayOrientationRecap {
  const horizontalAtZero: BayOrientationFraction = total.status === 'available' && atZero.status === 'available'
    ? bayFraction(atZero.areaM2, total.areaM2) : { status: 'unavailable', reason: 'unavailable-bay-areas' };
  const cardinal = (direction: BayCardinal): GroupBayCardinal => {
    if (group.bays === undefined || vertical.status !== 'available' || total.status !== 'available') {
      return { status: 'unavailable', reason: 'unavailable-bay-areas' };
    }
    if (vertical.areaM2 === 0) return { status: 'unavailable', reason: 'zero-vertical-bay-area' };
    const verticalBays = group.bays.filter(bay => bay.inclinationDegrees >= 60);
    if (verticalBays.some(bay => bayCardinal(bay.orientation) === undefined)) {
      return { status: 'unavailable', reason: 'missing-or-invalid-vertical-bearing' };
    }
    const sector = sumEnvelopeAreas(verticalBays.filter(bay => bayCardinal(bay.orientation) === direction));
    if (sector.status !== 'available') return { status: 'unavailable', reason: 'unavailable-bay-areas' };
    const fraction = bayFraction(sector.areaM2, vertical.areaM2);
    if (fraction.status !== 'available') return fraction;
    const areaM2 = fraction.fraction * total.areaM2;
    if (!Number.isFinite(areaM2) || (fraction.fraction > 0 && areaM2 === 0)) {
      return { status: 'unavailable', reason: 'unrepresentable-orientation-value' };
    }
    return { status: 'available', verticalSectorAreaM2: sector.areaM2,
      verticalFraction: fraction.fraction, areaM2 };
  };
  return { groupId: group.groupId, vertical, horizontal, total, horizontalAtZero,
    cardinals: { south: cardinal('south'), north: cardinal('north'), west: cardinal('west'), east: cardinal('east') } };
}

/** 🔧 AMB-080: own normalized group operands over zone Tg; printed North/West/East repeat South. */
function zoneBayOrientation(groups: GroupBayOrientationRecap[], total: EnvelopeSurfaceTotal): ZoneBayOrientationRecap {
  const fraction = (direction: BayCardinal): BayOrientationFraction => {
    if (total.status !== 'available') return { status: 'unavailable', reason: 'unavailable-bay-areas' };
    if (total.areaM2 === 0) return { status: 'unavailable', reason: 'zero-total-bay-area' };
    let areaM2 = 0;
    for (const group of groups) {
      const cardinal = group.cardinals[direction];
      if (cardinal.status !== 'available') return { status: 'unavailable', reason: 'unavailable-group-orientation' };
      areaM2 += cardinal.areaM2;
      if (!Number.isFinite(areaM2)) return { status: 'unavailable', reason: 'unrepresentable-orientation-value' };
    }
    return bayFraction(areaM2, total.areaM2);
  };
  return { sourceReading: 'AMB-080', authority: 'ENGINEERING_ASSUMPTION', contraryPrintedNumerators: 'all-south',
    horizontalScope: 'group-Eq280-share-and-Eq281-area', groups,
    fractions: { south: fraction('south'), north: fraction('north'), west: fraction('west'), east: fraction('east') } };
}

/** ✅ Eqs.2388–2392, Eq.287 and Eqs.279/281/282; each actual group belongs to one zone. */
export function calculateZoneEnvelopeSurfaceRecaps(
  zones: readonly ZoneEnvelopeSurfaceObservation[],
  referenceSurfaces: ReadonlyMap<string, number> | undefined
): ZoneEnvelopeSurfaceRecap[] {
  const zoneIds = new Set<string>(), groupIds = new Set<string>();
  if (!Array.isArray(zones) || zones.length === 0) {
    throw new Error('Envelope surface recap requires a nonempty complete zone inventory.');
  }
  for (const zone of zones) {
    if (zone === undefined || zone === null || typeof zone.zoneId !== 'string' || zone.zoneId.trim() === '' ||
        zoneIds.has(zone.zoneId) || !Array.isArray(zone.groups) || zone.groups.length === 0) {
      throw new Error('Envelope surface recap requires unique zones with complete group ownership.');
    }
    zoneIds.add(zone.zoneId);
    for (const group of zone.groups) {
      if (group === undefined || group === null || typeof group.groupId !== 'string' || group.groupId.trim() === '' ||
          groupIds.has(group.groupId)) {
        throw new Error('Envelope surface recap requires each actual group exactly once.');
      }
      groupIds.add(group.groupId);
    }
  }
  return zones.map((zone: ZoneEnvelopeSurfaceObservation) => {
    const groups = zone.groups.map((group: GroupEnvelopeSurfaceObservation) => {
      const opaque = sumEnvelopeAreas(group.opaque);
      const classifiedOpaque = (select: (beta: number) => boolean): EnvelopeSurfaceTotal => {
        if (group.opaque === undefined) return { status: 'unavailable', reason: 'missing-group-surfaces' };
        if (group.opaque.some(area => !Number.isFinite(area.inclinationDegrees) || area.inclinationDegrees < 0 || area.inclinationDegrees > 180)) {
          return { status: 'unavailable', reason: 'invalid-opaque-inclination' };
        }
        return sumEnvelopeAreas(group.opaque.filter(area => select(area.inclinationDegrees)));
      };
      const classifiedBays = (select: (beta: number) => boolean): EnvelopeSurfaceTotal => {
        if (group.bays === undefined) return { status: 'unavailable', reason: 'missing-group-surfaces' };
        // Eq.279/281 cover the admitted upward/vertical bay domain only.
        if (group.bays.some(area => !Number.isFinite(area.inclinationDegrees) || area.inclinationDegrees < 0 || area.inclinationDegrees > 90)) {
          return { status: 'unavailable', reason: 'unsupported-bay-inclination' };
        }
        return sumEnvelopeAreas(group.bays.filter(area => select(area.inclinationDegrees)));
      };
      const verticalBays = classifiedBays(beta => beta >= 60), horizontalBays = classifiedBays(beta => beta < 60);
      // Keep the printed group-first aggregation: Eqs.282 and 2392, then zone sums.
      const bays = sumKnownEnvelopeAreas([verticalBays, horizontalBays]);
      const envelope: EnvelopeSurfaceTotal = opaque.status === 'available' && bays.status === 'available'
        ? sumKnownEnvelopeAreas([opaque, verticalBays, horizontalBays])
        : { status: 'unavailable', reason: 'unavailable-envelope-areas' };
      return { opaque, verticalOpaque: classifiedOpaque(beta => beta >= 60 && beta <= 120),
        upperOpaque: classifiedOpaque(beta => beta < 60), lowerOpaque: classifiedOpaque(beta => beta > 120), envelope, bays,
        bayOrientation: groupBayOrientation(group, verticalBays, horizontalBays, bays, classifiedBays(beta => beta === 0)) };
    });
    const surface = referenceSurfaces === undefined ? undefined : referenceSurfaces.get(zone.zoneId);
    return { zoneId: zone.zoneId, opaque: sumKnownEnvelopeAreas(groups.map(group => group.opaque)),
      verticalOpaque: normalizeEnvelopeArea(sumKnownEnvelopeAreas(groups.map(group => group.verticalOpaque)), surface),
      upperOpaque: normalizeEnvelopeArea(sumKnownEnvelopeAreas(groups.map(group => group.upperOpaque)), surface),
      lowerOpaque: normalizeEnvelopeArea(sumKnownEnvelopeAreas(groups.map(group => group.lowerOpaque)), surface),
      envelope: normalizeEnvelopeArea(sumKnownEnvelopeAreas(groups.map(group => group.envelope)), surface),
      bays: normalizeEnvelopeArea(sumKnownEnvelopeAreas(groups.map(group => group.bays)), surface),
      bayOrientation: zoneBayOrientation(groups.map(group => group.bayOrientation), sumKnownEnvelopeAreas(groups.map(group => group.bays))) };
  });
}

/** ✅ Annexe III §13.1.3.3 Eq.2399: all owned linear lengths, without psi or b weighting. */
export function calculateZoneLinearBridgeLengthRecaps(
  zones: readonly ZoneLinearBridgeLengthObservation[],
  referenceSurfaces: ReadonlyMap<string, number> | undefined
): ZoneLinearBridgeLengthRecap[] {
  const zoneIds = new Set<string>(), groupIds = new Set<string>();
  if (!Array.isArray(zones) || zones.length === 0) {
    throw new Error('Linear-bridge length recap requires a nonempty complete zone inventory.');
  }
  for (const zone of zones) {
    if (zone === undefined || zone === null || typeof zone.zoneId !== 'string' || zone.zoneId.trim() === '' ||
        zoneIds.has(zone.zoneId) || !Array.isArray(zone.groups) || zone.groups.length === 0) {
      throw new Error('Linear-bridge length recap requires unique zones with complete group ownership.');
    }
    zoneIds.add(zone.zoneId);
    for (const group of zone.groups) {
      if (group === undefined || group === null || typeof group.groupId !== 'string' || group.groupId.trim() === '' ||
          groupIds.has(group.groupId)) {
        throw new Error('Linear-bridge length recap requires each actual group exactly once.');
      }
      groupIds.add(group.groupId);
    }
  }
  return zones.map(zone => {
    // Eq.2399's empty/zero-length sum is the additive identity, not a missing-input default.
    let lengthM = 0;
    let failure: 'missing-group-lengths' | 'invalid-linear-bridge-length' | 'unrepresentable-length-sum' | undefined;
    for (const group of zone.groups) {
      if (group.lengthsM === undefined) {
        failure = 'missing-group-lengths';
        break;
      }
      if (!Array.isArray(group.lengthsM)) {
        failure = 'invalid-linear-bridge-length';
        break;
      }
      for (const length of group.lengthsM) {
        if (!Number.isFinite(length) || length < 0) {
          failure = 'invalid-linear-bridge-length';
          break;
        }
        const sum = lengthM + length;
        if (!Number.isFinite(sum)) {
          failure = 'unrepresentable-length-sum';
          break;
        }
        lengthM = sum;
      }
      if (failure !== undefined) break;
    }
    const total: ZoneLinearBridgeLengthRecap['total'] = failure === undefined
      ? { status: 'available', lengthM } : { status: 'unavailable', reason: failure };
    let perReferenceSurface: ZoneLinearBridgeLengthRecap['perReferenceSurface'];
    const surface = referenceSurfaces === undefined ? undefined : referenceSurfaces.get(zone.zoneId);
    if (total.status === 'unavailable') {
      perReferenceSurface = { status: 'unavailable', reason: 'unavailable-length-total' };
    } else if (surface === undefined) {
      perReferenceSurface = { status: 'unavailable', reason: 'unresolved-zone-reference-surface' };
    } else if (!Number.isFinite(surface) || surface <= 0) {
      perReferenceSurface = { status: 'unavailable', reason: 'invalid-zone-reference-surface' };
    } else {
      const ratio = total.lengthM / surface;
      perReferenceSurface = !Number.isFinite(ratio) || (total.lengthM > 0 && ratio === 0)
        ? { status: 'unavailable', reason: 'unrepresentable-length-ratio' }
        : { status: 'available', referenceSurfaceM2: surface, lengthPerReferenceSurface: ratio };
    }
    return { zoneId: zone.zoneId, total, perReferenceSurface };
  });
}

/** ✅ Annexe III §13.1.3.4 Eqs.2400–2401: Q4 weighting has no winter, SREF or thermal-b weight. */
export function calculateEnvelopePermeabilityReport(
  zones: readonly ZonePermeabilityObservation[]
): EnvelopePermeabilityReport {
  const zoneIds = new Set<string>();
  const groupIds = new Set<string>();
  if (!Array.isArray(zones) || zones.length === 0) {
    throw new Error('Permeability recap requires a nonempty complete zone inventory.');
  }
  for (const zone of zones) {
    if (zone === undefined || zone === null || typeof zone.zoneId !== 'string' || zone.zoneId.trim() === '' ||
        zoneIds.has(zone.zoneId) || !Array.isArray(zone.groups) || zone.groups.length === 0) {
      throw new Error('Permeability recap requires unique zones with complete group ownership.');
    }
    zoneIds.add(zone.zoneId);
    for (const group of zone.groups) {
      if (group === undefined || group === null || typeof group.groupId !== 'string' || group.groupId.trim() === '' ||
          groupIds.has(group.groupId)) {
        throw new Error('Permeability recap requires each actual group exactly once.');
      }
      groupIds.add(group.groupId);
    }
  }
  const report: EnvelopePermeabilityReport = {
    zones: [], building: { status: 'unavailable', reason: 'unavailable-zone-permeability' },
  };
  for (const zone of zones) {
    const q4 = zone.effectiveQ4PaSurf;
    let permeability: PermeabilityValue;
    let area = 0;
    if (q4 === undefined || !Number.isFinite(q4) || q4 < 0 ||
        zone.groups.some((group: ZonePermeabilityObservation['groups'][number]) =>
          group.permeabilityAreaM2 === undefined || !Number.isFinite(group.permeabilityAreaM2) || group.permeabilityAreaM2 < 0)) {
      permeability = { status: 'unavailable', reason: 'invalid-permeability-input' };
    } else {
      for (const group of zone.groups) area += group.permeabilityAreaM2!;
      permeability = !Number.isFinite(area)
        ? { status: 'unavailable', reason: 'unrepresentable-permeability-aggregation' }
        : area === 0 ? { status: 'unavailable', reason: 'zero-permeability-area' }
          // Eq. 2400's exact sum identity for a common-Q4 zone.
          : { status: 'available', permeabilityAreaM2: area, effectiveQ4PaSurf: q4 };
    }
    report.zones.push({ zoneId: zone.zoneId, permeability });
  }
  let totalArea = 0, numerator = 0;
  for (const zone of report.zones) {
    if (zone.permeability.status !== 'available') return report;
    const { permeabilityAreaM2: area, effectiveQ4PaSurf: q4 } = zone.permeability;
    const weighted = q4 * area;
    totalArea += area;
    numerator += weighted;
    if (!Number.isFinite(totalArea) || !Number.isFinite(numerator) || (q4 > 0 && weighted === 0)) {
      report.building = { status: 'unavailable', reason: 'unrepresentable-permeability-aggregation' };
      return report;
    }
  }
  const effectiveQ4PaSurf = numerator / totalArea;
  report.building = !Number.isFinite(effectiveQ4PaSurf) || (numerator > 0 && effectiveQ4PaSurf === 0)
    ? { status: 'unavailable', reason: 'unrepresentable-permeability-aggregation' }
    : { status: 'available', permeabilityAreaM2: totalArea, effectiveQ4PaSurf };
  return report;
}

/** ✅ Annexe III §13.1.3.3 Eq.2393: actual zone area / owned zone SREF, without a Q4 gate. */
export function calculateZonePermeabilityAreaRecaps(
  zones: readonly ZonePermeabilityObservation[],
  referenceSurfaces: ReadonlyMap<string, SquareMeters> | undefined
): NonNullable<EnvelopePermeabilityReport['zoneAreas']> {
  const zoneIds = new Set<string>(), groupIds = new Set<string>();
  if (!Array.isArray(zones) || zones.length === 0) {
    throw new Error('Permeability area recap requires a nonempty complete zone inventory.');
  }
  return Array.from(zones, zone => {
    if (zone === undefined || zone === null || typeof zone.zoneId !== 'string' || zone.zoneId.trim() === '' ||
        zoneIds.has(zone.zoneId) || !Array.isArray(zone.groups) || zone.groups.length === 0) {
      throw new Error('Permeability area recap requires unique zones with complete group ownership.');
    }
    zoneIds.add(zone.zoneId);
    for (const group of zone.groups) {
      if (group === undefined || group === null || typeof group.groupId !== 'string' || group.groupId.trim() === '' ||
          groupIds.has(group.groupId)) {
        throw new Error('Permeability area recap requires each actual group exactly once.');
      }
      groupIds.add(group.groupId);
    }
    let area: ZonePermeabilityAreaRecap;
    if (zone.groups.some((group: ZonePermeabilityObservation['groups'][number]) => group.permeabilityAreaM2 === undefined ||
        !Number.isFinite(group.permeabilityAreaM2) || group.permeabilityAreaM2 < 0)) {
      area = { status: 'unavailable', reason: 'invalid-permeability-area' };
    } else {
      const total = zone.groups.reduce((sum: number, group: ZonePermeabilityObservation['groups'][number]) =>
        sum + group.permeabilityAreaM2!, 0);
      const surface = referenceSurfaces === undefined ? undefined : referenceSurfaces.get(zone.zoneId);
      if (!Number.isFinite(total)) {
        area = { status: 'unavailable', reason: 'unrepresentable-area-recap' };
      } else if (surface === undefined) {
        area = { status: 'unavailable', reason: 'missing-zone-reference-surface' };
      } else if (!Number.isFinite(surface) || surface <= 0) {
        area = { status: 'unavailable', reason: 'invalid-zone-reference-surface' };
      } else {
        const ratio = total / surface;
        area = !Number.isFinite(ratio) || (total > 0 && ratio === 0)
          ? { status: 'unavailable', reason: 'unrepresentable-area-recap' }
          : { status: 'available', permeabilityAreaM2: total, referenceSurfaceM2: surface,
            areaPerReferenceSurface: ratio };
      }
    }
    return { zoneId: zone.zoneId, area };
  });
}

type Unavailable = {
  status: 'unavailable';
  reason: 'no-completed-hours' | 'varying-static-coefficients' |
    'incomplete-winter' | 'repeated-winter-hour' | 'unretained-checkpoint-history';
};

type WinterVentilationUnavailable = Unavailable | {
  status: 'unavailable';
  reason: 'missing-winter-step-duration' | 'non-hourly-winter-step' |
    'missing-ventilation-coefficient' | 'unrepresentable-ventilation-aggregation';
};

type DefectMassMoment = {
  scale: number;
  sum: number;
  compensation: number;
  reason?: 'missing-defect-mass-flow' | 'invalid-defect-mass-flow' | 'unrepresentable-defect-aggregation';
};

type WinterDefectUnavailable = Unavailable | {
  status: 'unavailable';
  reason: 'missing-winter-step-duration' | 'non-hourly-winter-step' | NonNullable<DefectMassMoment['reason']>;
};

/** Signed sum over the actual defects and hours; scaling changes only the arithmetic representation. */
function observeWinterDefectMass(moment: DefectMassMoment, masses: readonly number[] | undefined): void {
  if (moment.reason !== undefined) return;
  if (masses === undefined) { moment.reason = 'missing-defect-mass-flow'; return; }
  for (const mass of masses) {
    if (!Number.isFinite(mass)) { moment.reason = 'invalid-defect-mass-flow'; return; }
    const magnitude = mass < 0 ? -mass : mass;
    if (magnitude > moment.scale) {
      const ratio = moment.scale / magnitude;
      const sum = moment.sum * ratio, compensation = moment.compensation * ratio;
      if ((moment.sum !== 0 && sum === 0) || (moment.compensation !== 0 && compensation === 0)) {
        moment.reason = 'unrepresentable-defect-aggregation'; return;
      }
      moment.sum = sum; moment.compensation = compensation; moment.scale = magnitude;
    }
    if (moment.scale === 0) continue;
    const term = mass / moment.scale;
    if (mass !== 0 && term === 0) { moment.reason = 'unrepresentable-defect-aggregation'; return; }
    const sum = moment.sum + term;
    const sumMagnitude = moment.sum < 0 ? -moment.sum : moment.sum;
    const termMagnitude = term < 0 ? -term : term;
    const correction = sumMagnitude >= termMagnitude ? (moment.sum - sum) + term : (term - sum) + moment.sum;
    const compensation = moment.compensation + correction;
    if (!Number.isFinite(sum) || !Number.isFinite(compensation)) {
      moment.reason = 'unrepresentable-defect-aggregation'; return;
    }
    moment.sum = sum; moment.compensation = compensation;
  }
}

export interface WinterEnvelopeLossReport {
  /** Distinct completed climate hours in January and February, not heating hours. */
  winterCoverage: { observedHours: number; requiredHours: number };
  zones: Array<{
    zoneId: string;
    /** Annexe III §13.1.3.5 Eqs. 2402/2403/2405/2406. */
    static: { status: 'available'; coefficients: StaticEnvelopeLosses } | Unavailable;
    /** Eq. 2404: mean of the actual final group Hges after movable protection. */
    winterBays: { status: 'available'; meanWPerK: number } | Unavailable;
    /** Eq. 2408: actual owned conventional Eq. 382 Hvent over every hourly winter step. */
    winterSpecificVentilation: { status: 'available'; meanWPerK: number } | WinterVentilationUnavailable;
    /** Eq2407: signed owned defect masses, same-fiche Cpa1006, all actual hourly winter steps. */
    winterDefects: { status: 'available'; meanWPerK: number } | WinterDefectUnavailable;
  }>;
}

/** Eq2407 zone defect losses and winter coverage. */
export type WinterDefectLossReport = Pick<WinterEnvelopeLossReport, 'winterCoverage'> & {
  zones: Array<Pick<WinterEnvelopeLossReport['zones'][number], 'zoneId' | 'winterDefects'>>;
};

export interface GroupEnvelopeLossObservation {
  groupId: string;
  static: StaticEnvelopeLosses;
  hgesWPerK: number;
  /** Absent reporting evidence is unavailable, never a manufactured physical zero. */
  hventWPerK?: number;
  /** Actual final Eq161 defect masses, kg/s dry air, signed per §5.6.1; absent is unknown. */
  defectMassFlowsKgPerS?: readonly number[];
}

/** Static losses per frozen component list; see staticEnvelopeLosses. */
const staticLossesByComponents = new WeakMap<
  readonly AttributedEnvelopeTransmissionComponent[],
  StaticEnvelopeLosses
>();

export function staticEnvelopeLosses(
  components: readonly AttributedEnvelopeTransmissionComponent[]
): StaticEnvelopeLosses {
  // Reuse static sums only when both the group list and its elements
  // are frozen. Mutable components can change between hours.
  if (!Object.isFrozen(components)) return sumStaticEnvelopeLosses(components);
  let losses = staticLossesByComponents.get(components);
  if (losses === undefined) {
    losses = Object.freeze(sumStaticEnvelopeLosses(components));
    staticLossesByComponents.set(components, losses);
  }
  return losses;
}

/** Source Eq. 287 uses actual β, independently of the authored Wall/Roof/Floor family. */
function sumStaticEnvelopeLosses(
  components: readonly AttributedEnvelopeTransmissionComponent[]
): StaticEnvelopeLosses {
  const result: StaticEnvelopeLosses = {
    upperOpaqueWPerK: 0, verticalOpaqueWPerK: 0, lowerOpaqueWPerK: 0, linearBridgesWPerK: 0,
  };
  for (const component of components) {
    if (component.kind === 'linear-bridge') {
      result.linearBridgesWPerK = finiteSum(
        result.linearBridgesWPerK, calculateLinearBridgeTransmission(component), 'linear bridges'
      );
    } else if (component.kind === 'opaque') {
      const beta = component.inclinationDegrees;
      if (!Number.isFinite(beta) || beta < 0 || beta > 180) {
        throw new Error(`Opaque ${component.id} recap requires actual inclination in [0, 180].`);
      }
      const h = calculateOpaqueTransmission(component);
      const key = beta < 60 ? 'upperOpaqueWPerK'
        : beta <= 120 ? 'verticalOpaqueWPerK' : 'lowerOpaqueWPerK';
      result[key] = finiteSum(result[key], h, key);
    }
  }
  return result;
}

/**
 * Record completed hours only, excluding initialization. The four static
 * outputs require constant group coefficients, so a varying buffer factor b
 * is unsupported. Bay reporting requires every winter climate hour.
 * Eq. 2408 additionally needs actual hourly duration and conventional Hvent evidence.
 * Eq2407 uses all actual owned signed defect masses, separately from gross Hgei and Eq382/2408.
 */
export class WinterEnvelopeLossAccumulator {
  private readonly owners: Map<string, string>;
  private readonly observations = new Map<string, {
    static: StaticEnvelopeLosses;
    varying: boolean;
    winterBayScale: number;
    winterBaySum: number;
    compensation: number;
    winterHventScale: number;
    winterHventSum: number;
    hventCompensation: number;
    missingHvent: boolean;
  }>();
  private readonly winterHours = new Set<number>();
  private readonly winterDefectMass = new Map<string, DefectMassMoment>();
  private repeatedWinterHour = false;
  private checkpointHistoryMissing = false;
  private missingWinterStepDuration = false;
  private nonHourlyWinterStep = false;

  constructor(groups: readonly { groupId: string; zoneId: string }[]) {
    this.owners = new Map(groups.map(({ groupId, zoneId }) => [groupId, zoneId]));
    if (groups.length === 0 || this.owners.size !== groups.length) {
      throw new Error('Envelope recap requires a nonempty, uniquely owned group inventory.');
    }
    for (const zoneId of new Set(this.owners.values())) {
      this.winterDefectMass.set(zoneId, { scale: 0, sum: 0, compensation: 0 });
    }
  }

  /** Checkpoints omit these observations. Power diagnostics cannot reconstruct them. */
  markUnretainedCheckpointHistory(): void {
    this.checkpointHistoryMissing = true;
  }

  recordCompletedHour(hour: number, groups: readonly GroupEnvelopeLossObservation[], timeStepSeconds?: number): void {
    if (!Number.isInteger(hour) || hour < 0 || hour >= 8760) {
      throw new Error(`Envelope recap hour must be a climate index in [0, 8759]; received ${hour}.`);
    }
    if (!Array.isArray(groups) || groups.length !== this.owners.size) {
      throw new Error('Envelope recap requires exactly one observation for every owning group.');
    }
    const ids = new Set<string>();
    for (const group of groups) {
      if (group === undefined || group === null || ids.has(group.groupId) || !this.owners.has(group.groupId)) {
        throw new Error('Envelope recap requires exactly one observation for every owning group.');
      }
      ids.add(group.groupId);
      if (![...STATIC_KEYS.map((key) => group.static[key]), group.hgesWPerK].every(Number.isFinite)) {
        throw new Error(`Envelope recap received non-finite coefficients for ${group.groupId}.`);
      }
      if (group.hventWPerK !== undefined && (!Number.isFinite(group.hventWPerK) || group.hventWPerK < 0)) {
        throw new Error(`Envelope recap requires finite non-negative conventional Hvent for ${group.groupId}.`);
      }
    }
    // A replay cannot masquerade as another missing hour or overwrite valid evidence.
    const repeated = this.winterHours.has(hour);
    const inWinter = hour < WINTER_HOURS && !repeated;
    const nextObservations = groups.map((group) => {
      const previous = this.observations.get(group.groupId);
      const next = previous === undefined
        ? {
          static: { ...group.static }, varying: false,
          winterBayScale: 0, winterBaySum: 0, compensation: 0,
          winterHventScale: 0, winterHventSum: 0, hventCompensation: 0, missingHvent: false,
        }
        : { ...previous, varying: previous.varying || STATIC_KEYS
          .some((key) => previous.static[key] !== group.static[key]) };
      if (inWinter) {
        // Normalize only the arithmetic representation; signed coefficients
        // are unchanged. This avoids overflowing a finite mean's numerator
        // or underflowing small values by dividing each sample by 1416.
        const magnitude = Math.abs(group.hgesWPerK);
        if (magnitude > next.winterBayScale) {
          const ratio = next.winterBayScale / magnitude;
          next.winterBaySum *= ratio;
          next.compensation *= ratio;
          next.winterBayScale = magnitude;
        }
        if (next.winterBayScale !== 0) {
          const term = group.hgesWPerK / next.winterBayScale - next.compensation;
          const sum = finiteSum(next.winterBaySum, term, `winter bays (${group.groupId})`);
          next.compensation = (sum - next.winterBaySum) - term;
          next.winterBaySum = sum;
        }
        const hvent = group.hventWPerK;
        if (hvent === undefined) {
          next.missingHvent = true;
        } else {
          if (hvent > next.winterHventScale) {
            const ratio = next.winterHventScale / hvent;
            next.winterHventSum *= ratio;
            next.hventCompensation *= ratio;
            next.winterHventScale = hvent;
          }
          if (next.winterHventScale !== 0) {
            const term = hvent / next.winterHventScale - next.hventCompensation;
            const sum = finiteSum(next.winterHventSum, term, `winter ventilation (${group.groupId})`);
            next.hventCompensation = (sum - next.winterHventSum) - term;
            next.winterHventSum = sum;
          }
        }
      }
      return next;
    });
    // Commit only after every group has passed validation and arithmetic.
    groups.forEach((group, index) => this.observations.set(group.groupId, nextObservations[index]));
    if (inWinter) {
      for (const group of groups) {
        const zoneId = this.owners.get(group.groupId)!;
        observeWinterDefectMass(this.winterDefectMass.get(zoneId)!, group.defectMassFlowsKgPerS);
      }
    }
    if (repeated) this.repeatedWinterHour = true;
    if (inWinter) this.winterHours.add(hour);
    if (inWinter && timeStepSeconds === undefined) this.missingWinterStepDuration = true;
    // ✅ Annexe II, cadre général: the regulatory calculation has an hourly step.
    if (inWinter && timeStepSeconds !== undefined && timeStepSeconds !== SIMULATION_CONSTANTS.SECONDS_PER_HOUR) {
      this.nonHourlyWinterStep = true;
    }
  }

  report(): WinterEnvelopeLossReport {
    const zoneIds = [...new Set(this.owners.values())];
    return {
      winterCoverage: { observedHours: this.winterHours.size, requiredHours: WINTER_HOURS },
      zones: zoneIds.map((zoneId) => {
        const groups = [...this.owners].filter(([, owner]) => owner === zoneId)
          .map(([id]) => this.observations.get(id));
        const coefficients: StaticEnvelopeLosses = {
          upperOpaqueWPerK: 0, verticalOpaqueWPerK: 0, lowerOpaqueWPerK: 0, linearBridgesWPerK: 0,
        };
        let winterBayMean = 0;
        let winterHventMean = 0;
        const staticReason = this.checkpointHistoryMissing ? 'unretained-checkpoint-history'
          : groups.some((group) => group === undefined) ? 'no-completed-hours'
            : groups.some((group) => group?.varying) ? 'varying-static-coefficients' : undefined;
        const winterReason = this.checkpointHistoryMissing ? 'unretained-checkpoint-history'
          : this.repeatedWinterHour ? 'repeated-winter-hour'
            : this.winterHours.size !== WINTER_HOURS ? 'incomplete-winter' : undefined;
        let hventReason: WinterVentilationUnavailable['reason'] | undefined = winterReason !== undefined ? winterReason
          : this.missingWinterStepDuration ? 'missing-winter-step-duration'
            : this.nonHourlyWinterStep ? 'non-hourly-winter-step'
              : groups.some(group => group === undefined || group.missingHvent) ? 'missing-ventilation-coefficient' : undefined;
        const defectMoment = this.winterDefectMass.get(zoneId)!;
        let defectReason: WinterDefectUnavailable['reason'] | undefined = winterReason !== undefined ? winterReason
          : this.missingWinterStepDuration ? 'missing-winter-step-duration'
            : this.nonHourlyWinterStep ? 'non-hourly-winter-step' : defectMoment.reason;
        // ✅ Original JORF §5.6.3.4.4 tag34 prints Cp; same-fiche Table21 gives Cpa1006 J/(kg.K).
        // Explicit contextual binding to that caloric symbol, not wind Cp or Eq333's moist Ca+Cv*w.
        // §13.1.3.5.5, Eq2407 (original JORF2462): « Pour IMOIS ≤ 2 », without occupation/SREF masks.
        const signedMassSum = defectMoment.sum + defectMoment.compensation;
        const winterDefectMean = defectMoment.scale *
          ((signedMassSum / WINTER_HOURS) * VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT);
        if (defectReason === undefined && (!Number.isFinite(winterDefectMean) ||
            (signedMassSum !== 0 && winterDefectMean === 0))) {
          defectReason = 'unrepresentable-defect-aggregation';
        }
        for (const group of groups) {
          if (group === undefined) continue;
          if (staticReason === undefined) {
            for (const key of STATIC_KEYS) {
              coefficients[key] = finiteSum(coefficients[key], group.static[key], `${zoneId} ${key}`);
            }
          }
          if (winterReason === undefined) {
            const groupMean = group.winterBayScale * (group.winterBaySum / WINTER_HOURS);
            winterBayMean = finiteSum(winterBayMean, groupMean, `${zoneId} winter bays`);
          }
          if (hventReason === undefined) {
            const groupMean = group.winterHventScale * (group.winterHventSum / WINTER_HOURS);
            const sum = winterHventMean + groupMean;
            if (!Number.isFinite(groupMean) || !Number.isFinite(sum)) hventReason = 'unrepresentable-ventilation-aggregation';
            else winterHventMean = sum;
          }
        }
        return {
          zoneId,
          static: staticReason === undefined
            ? { status: 'available' as const, coefficients }
            : { status: 'unavailable' as const, reason: staticReason },
          winterBays: winterReason === undefined
            ? { status: 'available' as const, meanWPerK: winterBayMean }
            : { status: 'unavailable' as const, reason: winterReason },
          winterSpecificVentilation: hventReason === undefined
            ? { status: 'available' as const, meanWPerK: winterHventMean }
            : { status: 'unavailable' as const, reason: hventReason },
          winterDefects: defectReason === undefined
            ? { status: 'available' as const, meanWPerK: winterDefectMean === 0 ? 0 : winterDefectMean }
            : { status: 'unavailable' as const, reason: defectReason },
        };
      }),
    };
  }
}
