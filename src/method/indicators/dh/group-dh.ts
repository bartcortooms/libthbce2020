import { SimulationMode } from '../../core/modes/types.js';
import {
  degreeHours,
  hours,
  kelvinToCelsius,
  type DegreeHours,
  type Hours,
  type Kelvin,
} from '../../utils/units.js';

/** @source ✅ Annexe III §3.1.2, Htsmf: hourly endpoints 1 through 8760. */
const ANNUAL_HOURS = 8760;

/** One completed Th-D timestep, with upstream §13.5 operands supplied explicitly. */
export interface GroupDhHour {
  /** UTC end-hour Htsmf, 1..8760; initialization and warmup are excluded. */
  readonly endHour: number;
  /** θop(h), at the END of this timestep, from the Th-D thermal calculation. */
  readonly operativeTemperature: Kelvin;
  /** θop_conf_ch_corr(h), including the §13.5.3.5 comfort-system correction. */
  readonly correctedComfortTemperature: Kelvin;
  /** Iocc_zone(h), not an occupant count or a fractional presence weighting. */
  readonly zoneOccupied: boolean;
  /** Is_conf_adapt(h), produced by the Th-D climate calculation. */
  readonly adaptiveComfortPeriod: boolean;
}

export interface GroupDhAnnualInput {
  /** Internal mode identity, not the regulatory XML Mode integer. */
  readonly mode: SimulationMode.TH_D;
  readonly groupId: string;
  /** Exactly one complete, ordered year for this group. */
  readonly hourlyInputs: readonly GroupDhHour[];
}

export interface GroupDhAnnualResult {
  readonly mode: SimulationMode.TH_D;
  readonly groupId: string;
  /** Group DH, °C·h (equivalently K·h); no area normalization or group averaging. */
  readonly degreeHours: DegreeHours;
  /** §13.5.3.7 uses inclusive >=, including equality with each threshold. */
  readonly hoursAtOrAboveComfort: Hours;
  readonly hoursAtOrAboveComfortPlusOneDegree: Hours;
  readonly hoursAtOrAboveComfortPlusTwoDegrees: Hours;
}

function validateHour(hour: GroupDhHour, expectedEndHour: number): void {
  if (typeof hour !== 'object' || hour === null) {
    throw new Error(`DH requires an explicit record for end-hour ${expectedEndHour}.`);
  }
  if (hour.endHour !== expectedEndHour) {
    throw new Error(
      `DH requires ordered end-hours 1..${ANNUAL_HOURS}; ` +
        `expected ${expectedEndHour}, received ${hour.endHour}.`
    );
  }
  if (typeof hour.zoneOccupied !== 'boolean' || typeof hour.adaptiveComfortPeriod !== 'boolean') {
    throw new Error(
      `DH end-hour ${expectedEndHour} requires Boolean occupancy and adaptive-period inputs.`
    );
  }
  for (const field of ['operativeTemperature', 'correctedComfortTemperature'] as const) {
    if (!Number.isFinite(hour[field])) {
      throw new Error(`DH end-hour ${expectedEndHour}: ${field} must be finite Kelvin.`);
    }
    // Reuse the public temperature domain without weakening its bounds.
    kelvinToCelsius(hour[field]);
  }
}

/**
 * Accumulate §13.5.3.7–.8's annual group indicators from genuine Th-D operands.
 *
 * The caller must produce the operative series with air conditioning disabled
 * (§13.5.3.1), Th-D weather/state/controls, and the corrected comfort threshold.
 * A mode label cannot establish that provenance. This function does not produce
 * those inputs and cannot turn a Th-B/Bbio temperature series into DH.
 *
 * REQ-045: group DH and pedagogical hours from explicit Th-D operands.
 * @source ✅ Annexe III (arrêté du 4 août 2021), §13.5.3.2 Eq.2542;
 * §13.5.3.7 Eqs.2548–2550; §13.5.3.8 Eq.2551.
 */
export function calculateGroupDhAnnual(input: GroupDhAnnualInput): GroupDhAnnualResult {
  const accumulator = createGroupDhAccumulator(input);
  if (!Array.isArray(input.hourlyInputs) || input.hourlyInputs.length !== ANNUAL_HOURS) {
    throw new Error(
      `Annual DH requires all ${ANNUAL_HOURS} hourly records, including inactive hours.`
    );
  }
  for (let index = 0; index < ANNUAL_HOURS; index += 1) {
    accumulator.add(input.hourlyInputs[index]);
  }
  return accumulator.finish();
}

/** One hour's increments in °C·h and hours, including zeros outside the two gates. */
export interface GroupDhContribution {
  readonly degreeHours: number;
  readonly hoursAtOrAboveComfort: 0 | 1;
  readonly hoursAtOrAboveComfortPlusOneDegree: 0 | 1;
  readonly hoursAtOrAboveComfortPlusTwoDegrees: 0 | 1;
}

/**
 * REQ-045: the annual solver and supplied-series route share a single ordered sum.
 * @source ✅ Annexe III §13.5.3.7–.8, Eqs.2548–2551.
 */
export function createGroupDhAccumulator({ mode, groupId }: Pick<GroupDhAnnualInput, 'mode' | 'groupId'>) {
  if (mode !== SimulationMode.TH_D) {
    throw new Error('Annual DH aggregation requires explicit Th-D hourly operands.');
  }
  if (typeof groupId !== 'string' || groupId.trim().length === 0) {
    throw new Error('Annual DH aggregation requires a nonempty groupId.');
  }

  // Mathematical sum identities and §13.5.3.7's explicit counter initialization.
  let completed = 0;
  let dh = 0;
  let discomfort = 0;
  let discomfortPlusOne = 0;
  let discomfortPlusTwo = 0;

  function add(hour: GroupDhHour): GroupDhContribution {
    if (completed === ANNUAL_HOURS) {
      throw new Error(`Annual DH cannot accept more than ${ANNUAL_HOURS} hourly records.`);
    }
    validateHour(hour, completed + 1);
    // One-hour timesteps: the Kelvin difference contributes the same °C·h.
    const eligible = hour.zoneOccupied && hour.adaptiveComfortPeriod;
    const excess = hour.operativeTemperature - hour.correctedComfortTemperature;
    const contribution: GroupDhContribution = {
      degreeHours: eligible ? Math.max(0, excess) : 0,
      hoursAtOrAboveComfort: eligible && excess >= 0 ? 1 : 0,
      hoursAtOrAboveComfortPlusOneDegree: eligible && excess >= 1 ? 1 : 0,
      hoursAtOrAboveComfortPlusTwoDegrees: eligible && excess >= 2 ? 1 : 0,
    };
    dh += contribution.degreeHours;
    discomfort += contribution.hoursAtOrAboveComfort;
    discomfortPlusOne += contribution.hoursAtOrAboveComfortPlusOneDegree;
    discomfortPlusTwo += contribution.hoursAtOrAboveComfortPlusTwoDegrees;
    completed += 1;
    return contribution;
  }

  function finish(): GroupDhAnnualResult {
    if (completed !== ANNUAL_HOURS) {
      throw new Error(`Annual DH requires all ${ANNUAL_HOURS} hourly records, received ${completed}.`);
    }
    return {
      mode,
      groupId,
      degreeHours: degreeHours(dh),
      hoursAtOrAboveComfort: hours(discomfort),
      hoursAtOrAboveComfortPlusOneDegree: hours(discomfortPlusOne),
      hoursAtOrAboveComfortPlusTwoDegrees: hours(discomfortPlusTwo),
    };
  }

  return { add, finish };
}
