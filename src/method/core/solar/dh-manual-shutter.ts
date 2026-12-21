/** REQ-024: bounded Th-D manual residential volet PM1; no PM2. */
import { UsageType } from '../building/types.js';
import { HOURS_PER_YEAR } from '../calendar/conventional-calendar.js';
import { SimulationMode } from '../modes/types.js';
import { type Celsius, type Kelvin, celsius, kelvinToCelsius } from '../../utils/units.js';
import { computeJourManual, type IoccGpm, type ManualGpmResult, type SaisonGpm } from './gpm-control.js';
import { GPM_FIRST_DAY_PREVIOUS_MAX_C, figure34UsageParameters, TOPJ1_LIM_MANU_C } from './gpm-constants.js';
import { VOLET_MANUAL_HAB, type SaisonKey } from './gpm-tables.js';

export interface DhManualShutterInput {
  readonly mode: SimulationMode.TH_D;
  readonly usage: UsageType.SINGLE_FAMILY_HOUSE | UsageType.COLLECTIVE_HOUSING;
  readonly pmType: 'volet';
  readonly gpmControl: 'manual';
  readonly pmMotorized: boolean;
  readonly hasSecondPM: false;
  /** Eq176: incident illuminance after any buffer reduction, lux. */
  readonly etpLux: number;
  readonly ioccGpm: IoccGpm;
  readonly saisonGpm: SaisonGpm;
  readonly adaptiveComfortPeriod: boolean;
  readonly previousDayMaxOperativeC: Celsius;
}

/**
 * @source ✅ Annexe III §5.9.3.6, Table 34 (p. 218), Figure 35 (p. 197),
 * Figure 34 and Eqs. 177–178, 183. The night cell in Table 34 applies to
 * both occupied and unoccupied shutter rows.
 */
export function computeDhManualShutterRprot(input: DhManualShutterInput): ManualGpmResult {
  if (!input || input.mode !== SimulationMode.TH_D || (input.usage !== UsageType.SINGLE_FAMILY_HOUSE && input.usage !== UsageType.COLLECTIVE_HOUSING) ||
      input.pmType !== 'volet' || input.gpmControl !== 'manual' ||
      typeof input.pmMotorized !== 'boolean' || input.hasSecondPM !== false) {
    throw new Error('DH manual shutters require Th-D, residential usage, manual volet PM1 with explicit motorization and explicit PM2 absence.');
  }
  if (!Number.isFinite(input.etpLux) || input.etpLux < 0) throw new Error('DH shutter Etp must be finite nonnegative lux.');
  if (input.ioccGpm !== -1 && input.ioccGpm !== 0 && input.ioccGpm !== 1) {
    throw new Error('DH shutter ioccGpm must be explicitly -1, 0 or 1.');
  }
  if (input.saisonGpm !== 'winter' && input.saisonGpm !== 'mid' && input.saisonGpm !== 'summer') {
    throw new Error('DH shutter requires an explicit own-group Saison_GPM.');
  }
  if (typeof input.adaptiveComfortPeriod !== 'boolean') throw new Error('DH shutter requires the explicit adaptive comfort flag.');
  if (!Number.isFinite(input.previousDayMaxOperativeC)) throw new Error('DH shutter previous-day operative maximum must be finite Celsius.');
  celsius(input.previousDayMaxOperativeC);
  const hot = input.previousDayMaxOperativeC >= TOPJ1_LIM_MANU_C;
  const key: SaisonKey = input.saisonGpm === 'summer'
    ? (hot ? 'summer_above' : 'summer_below') : input.saisonGpm;
  // ✅ §5.9.3.2.5/Eq180: authored Type_GPM=3 (manual motorized)
  // selects internal Type_GPM_manu=4; this is not automatic management.
  const baseline = input.pmMotorized ? VOLET_MANUAL_HAB.motorized : VOLET_MANUAL_HAB.nonMotorized;
  const modified = input.adaptiveComfortPeriod && hot;
  /** @source ✅ Table34: Type_GPM=3 daytime floor80%; other manual volet70%. */
  const daytimeMinimum = input.pmMotorized ? 0.8 : 0.7;
  /** @source ✅ Table34 merged night cell: BOTH shares max70%, all motorization. */
  const nighttimeMaximum = 0.7;
  const jour = computeJourManual(input.ioccGpm, input.etpLux);
  const base = modified ? Math.max(daytimeMinimum, baseline.occ.Rprot0[key]) : baseline.occ.Rprot0[key];
  // The source preserves the selected season's illuminance threshold; an
  // adaptive period must never manufacture a summer row or change Eclman.
  const threshold = baseline.occ.Eclman[key];
  const rprotOccupiedShare = jour
    ? (input.etpLux >= threshold ? 1 : base + (1 - base) * input.etpLux / threshold)
    : (modified ? Math.min(nighttimeMaximum, baseline.occ.nightRprot) : baseline.occ.nightRprot);
  const rprotUnoccupiedShare = jour
    ? (modified ? Math.max(daytimeMinimum, baseline.inocc.RprotDay[key]) : baseline.inocc.RprotDay[key])
    : (modified ? Math.min(nighttimeMaximum, baseline.inocc.nightRprot) : baseline.inocc.nightRprot);
  const partGpm = input.ioccGpm === 1 ? figure34UsageParameters(input.usage).pocc : 0;
  return { jour, rprotOccupiedShare, rprotUnoccupiedShare, partGpm,
    rprot: partGpm * rprotOccupiedShare + (1 - partGpm) * rprotUnoccupiedShare };
}

/** @source ✅ Annexe III §5.9.3.2.1 note after Eq175: first-day previous maximum. */
export const DH_FIRST_DAY_PREVIOUS_MAX_OPERATIVE_C: Celsius = celsius(GPM_FIRST_DAY_PREVIOUS_MAX_C);

export interface DhOperativeDayMaximumAdvance {
  readonly groupId: string;
  /** Physical hour h=1..8760, on the climate UTC clock, never the legal scenario clock. */
  readonly endHour: number;
  readonly previous: { readonly endHour: number; readonly operativeTemperature: Kelvin };
}

/**
 * Eq175 history of actual emission-corrected final operative predecessors.
 * The first current-day fold is empty until an actual endpoint arrives; this
 * is not a guessed physical seed. Later day resets are the source's literal0°C.
 * Only accepted chronology may advance this object, never stationary trials.
 */
export class DhOperativeDayMaximum {
  private readonly groupId: string;
  private lastEndHour = 0;
  private currentMaximumC: Celsius | undefined;
  private previousMaximumC = DH_FIRST_DAY_PREVIOUS_MAX_OPERATIVE_C;

  constructor(input: { readonly groupId: string }) {
    if (!input || typeof input.groupId !== 'string' || !input.groupId.trim()) {
      throw new Error('DH operative day maximum requires an identified group.');
    }
    this.groupId = input.groupId;
  }

  /** @source ✅ Annexe III Eq175: accumulate the predecessor BEFORE day rollover. */
  advance(input: DhOperativeDayMaximumAdvance): Celsius {
    if (!input || input.groupId !== this.groupId) throw new Error(`DH operative history ownership must match '${this.groupId}'.`);
    if (!Number.isSafeInteger(input.endHour) || input.endHour !== this.lastEndHour + 1 ||
        input.endHour < 1 || input.endHour > HOURS_PER_YEAR) {
      throw new Error(`DH operative history requires next contiguous endHour ${this.lastEndHour + 1} within 1..${HOURS_PER_YEAR}.`);
    }
    if (!input.previous || input.previous.endHour !== input.endHour - 1 ||
        !Number.isFinite(input.previous.operativeTemperature)) {
      throw new Error('DH operative history requires its finite immediately preceding final operative endpoint.');
    }
    const previousC = kelvinToCelsius(input.previous.operativeTemperature);
    const accumulated = this.currentMaximumC === undefined
      ? previousC : celsius(Math.max(this.currentMaximumC, previousC));
    // All possible refusals precede mutation. Physical h25 is the first
    // hour of UTC day2; endpoint24 belongs to the day being published.
    if (input.endHour > 1 && (input.endHour - 1) % 24 === 0) {
      this.previousMaximumC = accumulated;
      this.currentMaximumC = celsius(0);
    } else this.currentMaximumC = accumulated;
    this.lastEndHour = input.endHour;
    return this.previousMaximumC;
  }
}
