/**
 * Residential Bbio authoring and component-flow resolution.
 *
 * FAQ-006 supplies one conventional residential fresh-air hygiene flow that
 * already includes Dugd=14 h/week. CYPE directly documents mapping the group
 * scalar to all four corrected Annexe III §6.2 component inputs; Pleiades
 * corroborates the construction and per-period supply/extract equality only.
 * The lower-level component contract remains explicit and continues to
 * accept unequal flows.
 */

import {
  type ResidentialBbioVentilationFlows,
  type ResidentialBbioVentilationSystemAuthoringInput,
  type ResidentialBbioVentilationSystemInput,
} from './types.js';
import {
  type CubicMetersPerHour,
  cubicMetersPerHour,
  getRawValue,
} from '../../utils/units.js';

/** @source ✅ Corrected Annexe III §6.2, Eq. 403 note: Bbio Dugd = 14 h/week. */
export const BBIO_RESIDENTIAL_PEAK_HOURS_PER_WEEK = 14;
/** @source ✅ Corrected Annexe III §6.2, Eq. 403: the conventional week is 168 h. */
const HOURS_PER_WEEK = 7 * 24;

function formatValue(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function requireNonNegativeFlow(
  system: Record<string, unknown>,
  side: 'extract' | 'supply',
  period: 'base' | 'peak',
  inputPath: string
): CubicMetersPerHour {
  const sideValue = system[side];
  if (typeof sideValue !== 'object' || sideValue === null || Array.isArray(sideValue)) {
    throw new Error(
      `Invalid residential Bbio ventilation topology at ${inputPath}.${side}: ` +
        `expected explicit ${side} base/peak fields; received ${formatValue(sideValue)}.`
    );
  }
  const value = (sideValue as Record<string, unknown>)[period];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(
      `Invalid residential Bbio ventilation input ${inputPath}.${side}.${period}: ` +
        `expected a finite non-negative m³/h quantity; received ${formatValue(value)}. ` +
        'No residential supply/extract value may be inferred or defaulted.'
    );
  }
  return cubicMetersPerHour(value);
}

/**
 * Apply corrected Eq. 403 to one side only.
 *
 * Keeping this function side-agnostic is deliberate: callers invoke it once
 * for supply and once for extract, so neither can become a proxy for the
 * other.
 */
export function weightResidentialBbioBasePeakFlow(
  base: CubicMetersPerHour,
  peak: CubicMetersPerHour
): CubicMetersPerHour {
  const weighted =
    ((HOURS_PER_WEEK - BBIO_RESIDENTIAL_PEAK_HOURS_PER_WEEK) * getRawValue(base) +
      BBIO_RESIDENTIAL_PEAK_HOURS_PER_WEEK * getRawValue(peak)) /
    HOURS_PER_WEEK;
  if (Number.isFinite(weighted)) return cubicMetersPerHour(weighted);

  const baseFlow = getRawValue(base);
  const peakFlow = getRawValue(peak);
  if (
    !Number.isFinite(baseFlow) || baseFlow < 0 ||
    !Number.isFinite(peakFlow) || peakFlow < 0
  ) {
    throw new Error(
      `Residential Bbio Eq. 403 requires finite non-negative base/peak flows; ` +
        `received ${formatValue(baseFlow)} / ${formatValue(peakFlow)} m³/h.`
    );
  }

  // Keep the original arithmetic above whenever it is finite. Only recover
  // intermediate overflow using Eq. 403's base + (peak - base) / (168 / 14).
  // Nonnegative finite operands have a finite signed difference; dividing it
  // by the exact ratio 12 keeps the result between them, including equal MAX.
  const finiteWeighted = baseFlow + (peakFlow - baseFlow) /
    (HOURS_PER_WEEK / BBIO_RESIDENTIAL_PEAK_HOURS_PER_WEEK);
  if (!Number.isFinite(finiteWeighted)) {
    throw new Error('Residential Bbio Eq. 403 could not produce a finite weighted flow.');
  }
  return cubicMetersPerHour(finiteWeighted);
}

/**
 * Expand one application-authored conventional hygiene scalar to the four
 * corrected §6.2 component inputs.
 *
 * CYPE directly documents copying the group hygiene flow to all four fields.
 * Pleiades separately corroborates the scalar construction and equal
 * supply/extract values within each period, not equality between periods.
 * Supplying the already-weighted scalar as both base and peak makes Eq. 403
 * an identity at the internal component boundary; it does not impose a
 * general equality rule on lower-level callers.
 */
export function expandResidentialBbioVentilationAuthoringInput(
  groupId: string,
  system: ResidentialBbioVentilationSystemAuthoringInput
): ResidentialBbioVentilationSystemInput {
  const inputPath =
    `thermal group '${groupId}'.residentialBbioVentilationSystems[0]`;
  const candidate = system as unknown;
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
    throw new Error(
      `Invalid residential Bbio ventilation authoring input at ${inputPath}: expected a ` +
        `group/system record; received ${formatValue(candidate)}.`
    );
  }
  const record = candidate as Record<string, unknown>;
  const systemId = record.systemId;
  if (typeof systemId !== 'string' || systemId.trim().length === 0) {
    throw new Error(
      `Invalid residential Bbio ventilation system identity at ${inputPath}.systemId: ` +
        `expected a non-empty string; received ${formatValue(systemId)}.`
    );
  }
  if (record.groupId !== groupId) {
    throw new Error(
      `Residential Bbio ventilation ownership mismatch at ${inputPath}.groupId: system ` +
        `'${systemId}' is attached to group '${groupId}' but declares groupId ` +
        `${formatValue(record.groupId)}.`
    );
  }
  const hygieneFlow = record.hygieneFlow;
  if (
    typeof hygieneFlow !== 'number' ||
    !Number.isFinite(hygieneFlow) ||
    hygieneFlow <= 0
  ) {
    throw new Error(
      `Invalid residential Bbio ventilation input ${inputPath}.hygieneFlow: expected an ` +
        `already-Dugd-weighted finite positive m³/h quantity; received ` +
        `${formatValue(hygieneFlow)}. No actual-system or room-count default is permitted. ` +
        'Use deriveResidentialBbioHygieneFlows with every actual wet-room count, or supply an independently sourced weighted scalar.'
    );
  }
  const flow = cubicMetersPerHour(hygieneFlow);

  return {
    systemId,
    groupId,
    extract: { base: flow, peak: flow },
    supply: { base: flow, peak: flow },
  };
}

/**
 * Resolve the application-facing one-scalar residential Bbio contract.
 *
 * Exactly one g,s record is currently supported. The scalar-to-four-fields
 * bridge happens here; the lower-level resolver still owns corrected §6.2
 * topology validation and Eq. 403.
 */
export function resolveAuthoredResidentialBbioVentilationFlows(
  groupId: string,
  systems:
    | readonly ResidentialBbioVentilationSystemAuthoringInput[]
    | undefined
): ResidentialBbioVentilationFlows {
  const inputPath = `thermal group '${groupId}'.residentialBbioVentilationSystems`;
  if (!Array.isArray(systems) || systems.length === 0) {
    throw new Error(
      `Missing residential Bbio ventilation systems at ${inputPath}. The application ` +
        'boundary requires one explicit group/system record with an already-Dugd-weighted ' +
        'hygieneFlow; no actual-system flow, room-count-only proxy, or default is used. ' +
        'Use deriveResidentialBbioHygieneFlows with every actual wet-room count, or supply an independently sourced weighted scalar.'
    );
  }
  if (systems.length > 1) {
    const ids = systems.map((system) =>
      typeof system?.systemId === 'string'
        ? system.systemId
        : formatValue(system?.systemId)
    );
    const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (duplicateIds.length > 0) {
      throw new Error(
        `Duplicate residential Bbio ventilation system identity for group '${groupId}': ` +
          `${[...new Set(duplicateIds)].join(', ')}. Each g,s record must be unique.`
      );
    }
    throw new Error(
      `Residential Bbio thermal group '${groupId}' declares ${systems.length} ventilation ` +
        `systems (${ids.join(', ')}). This implementation supports exactly one system per ` +
        'group and will not collapse additional systems into a scalar.'
    );
  }

  return resolveResidentialBbioVentilationFlows(groupId, [
    expandResidentialBbioVentilationAuthoringInput(groupId, systems[0]),
  ]);
}

/**
 * Resolve the currently supported one-system-per-group residential topology.
 *
 * Multiple systems are not collapsed: that would require an unimplemented
 * system-aggregation contract. Duplicate identities, additional systems, and
 * group mismatches therefore fail at the structural boundary.
 */
export function resolveResidentialBbioVentilationFlows(
  groupId: string,
  systems: readonly ResidentialBbioVentilationSystemInput[] | undefined
): ResidentialBbioVentilationFlows {
  const inputPath = `thermal group '${groupId}'.residentialBbioVentilationSystems`;
  if (!Array.isArray(systems) || systems.length === 0) {
    throw new Error(
      `Missing residential Bbio ventilation systems at ${inputPath}. Corrected Annexe III ` +
        '§6.2 requires one explicit group/system record with extract.base, extract.peak, ' +
        'supply.base, and supply.peak; no supply value or balanced scalar may be inferred.'
    );
  }

  if (systems.length > 1) {
    const ids = systems.map((system) =>
      typeof system?.systemId === 'string' ? system.systemId : formatValue(system?.systemId)
    );
    const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (duplicateIds.length > 0) {
      throw new Error(
        `Duplicate residential Bbio ventilation system identity for group '${groupId}': ` +
          `${[...new Set(duplicateIds)].join(', ')}. Each g,s record must be unique.`
      );
    }
    throw new Error(
      `Residential Bbio thermal group '${groupId}' declares ${systems.length} ventilation ` +
        `systems (${ids.join(', ')}). This implementation supports exactly one system per ` +
        'group and will not collapse additional systems into a scalar.'
    );
  }

  const system = systems[0] as unknown;
  if (typeof system !== 'object' || system === null || Array.isArray(system)) {
    throw new Error(
      `Invalid residential Bbio ventilation topology at ${inputPath}[0]: expected a ` +
        `group/system record; received ${formatValue(system)}.`
    );
  }
  const record = system as Record<string, unknown>;
  const systemPath = `${inputPath}[0]`;
  const systemId = record.systemId;
  if (typeof systemId !== 'string' || systemId.trim().length === 0) {
    throw new Error(
      `Invalid residential Bbio ventilation system identity at ${systemPath}.systemId: ` +
        `expected a non-empty string; received ${formatValue(systemId)}.`
    );
  }
  const ownerGroupId = record.groupId;
  if (ownerGroupId !== groupId) {
    throw new Error(
      `Residential Bbio ventilation ownership mismatch at ${systemPath}.groupId: system ` +
        `'${systemId}' is attached to group '${groupId}' but declares groupId ` +
        `${formatValue(ownerGroupId)}.`
    );
  }

  const extractBase = requireNonNegativeFlow(record, 'extract', 'base', systemPath);
  const extractPeak = requireNonNegativeFlow(record, 'extract', 'peak', systemPath);
  const supplyBase = requireNonNegativeFlow(record, 'supply', 'base', systemPath);
  const supplyPeak = requireNonNegativeFlow(record, 'supply', 'peak', systemPath);

  return {
    systemId,
    groupId,
    extract: weightResidentialBbioBasePeakFlow(extractBase, extractPeak),
    supply: weightResidentialBbioBasePeakFlow(supplyBase, supplyPeak),
  };
}
