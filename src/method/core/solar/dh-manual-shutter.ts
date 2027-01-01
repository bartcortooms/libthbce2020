/** REQ-024: bounded Th-D manual volet or roller blind of a home or of a building without homes as PM1. */
import { hasSummer, isHome } from '../internal-gains/use-scenarios.js';
import { HOURS_PER_YEAR } from '../calendar/conventional-calendar.js';
import { SimulationMode } from '../modes/types.js';
import { type Celsius, type Kelvin, celsius, kelvinToCelsius } from '../../utils/units.js';
import { computeJourManual, type IoccGpm, type ManualGpmResult, type SaisonGpm } from './gpm-control.js';
import { GPM_FIRST_DAY_PREVIOUS_MAX_C, figure34UsageParameters, TOPJ1_LIM_MANU_C, VVENTLIM_MANU_SE_MS } from './gpm-constants.js';
import { hasBlindsOfHomes, atNight, blindFamilyOf, isHospital, isOtherUse, isRestaurant, type UsageWithBlinds } from './gpm-families.js';
import type { SaisonKey } from './gpm-tables.js';

export interface DhManualShutterInput {
  readonly mode: SimulationMode.TH_D;
  readonly usage: UsageWithBlinds;
  readonly pmType: 'volet' | 'store_enroulable';
  readonly gpmControl: 'manual';
  readonly pmMotorized: boolean;
  /** The screen against glare. It changes how people use the first protection, but not after a hot day of the adaptive period (Eq. 201). */
  readonly hasSecondPM: boolean;
  /** Eq176: incident illuminance after any buffer reduction, lux. */
  readonly etpLux: number;
  readonly ioccGpm: IoccGpm;
  readonly saisonGpm: SaisonGpm;
  readonly adaptiveComfortPeriod: boolean;
  readonly previousDayMaxOperativeC: Celsius;
  /** Prot_ext and the corrected wind Vvent,c in m/s. Only a roller blind uses them (Eq. 192). */
  readonly storeIsExterior?: boolean;
  readonly windSpeedMs?: number;
}

/** ✅ Eqs. 192 and 193: people at home raise an exterior roller blind in the wind. Nobody does so in an empty home, and never a shutter. */
function raisedByWind({ pmType, storeIsExterior, ioccGpm, windSpeedMs }: DhManualShutterInput): boolean {
  if (pmType === 'volet') return false;
  if (typeof storeIsExterior !== 'boolean') throw new Error('DH manual roller blind requires explicit Prot_ext (storeIsExterior).');
  if (!storeIsExterior || ioccGpm !== 1) return false;
  if (windSpeedMs === undefined || !Number.isFinite(windSpeedMs) || windSpeedMs < 0) throw new Error('DH exterior roller blind requires the finite nonnegative corrected wind Vvent,c.');
  return windSpeedMs >= VVENTLIM_MANU_SE_MS;
}

/** ✅ Table 34, night after a hot day, both shares and every motorization: at most 70 % for a shutter of a home or of another building where people sleep and 50 % for one of an office or for teaching, 50 % for a roller blind. In a restaurant at most 70 % for both (AMB-646), and in a hospital at night 50 % (AMB-674). The column « Autres » prints 70 % alone, also for a roller blind, which is 20 % closed on other nights (AMB-643). */
const hotNight = ({ pmType, usage }: DhManualShutterInput, ordinary: number): number =>
  isOtherUse(usage) ? 0.7 : isRestaurant(usage) ? Math.min(0.7, ordinary) : isHospital(usage) ? Math.min(0.5, ordinary) : pmType === 'volet' ? Math.min(hasBlindsOfHomes(usage) ? 0.7 : 0.5, ordinary) : 0.5;

/** ✅ Table 34, day after a hot day: at least 80 % closed with a motor and 70 % without, and 70 % and 60 % in a restaurant. The column « Autres » has 70 % with people and 60 % without, whatever the motor. */
function hotDay({ usage, pmMotorized }: DhManualShutterInput): { readonly occupied: number; readonly empty: number } {
  if (isOtherUse(usage)) return { occupied: 0.7, empty: 0.6 };
  const both = isRestaurant(usage) ? (pmMotorized ? 0.7 : 0.6) : pmMotorized ? 0.8 : 0.7;
  return { occupied: both, empty: both };
}

/**
 * @source ✅ Annexe III §5.9.3.6, Table 34 (p. 218), Figure 35 (p. 197),
 * Figure 34 and Eqs. 177–178, 183. The night cell in Table 34 applies to
 * both occupied and unoccupied shutter rows. A roller blind follows Figure 38
 * (p. 200), its own night value in Table 34 and the wind of Eqs. 192–193 (AMB-210).
 */
export function computeDhManualShutterRprot(input: DhManualShutterInput): ManualGpmResult {
  if (!input || input.mode !== SimulationMode.TH_D || !(isHome(input.usage) || hasSummer(input.usage)) ||
      (input.pmType !== 'volet' && input.pmType !== 'store_enroulable') || input.gpmControl !== 'manual' ||
      typeof input.pmMotorized !== 'boolean' || typeof input.hasSecondPM !== 'boolean') {
    throw new Error('DH manual shutters require Th-D, a home or a use with rooms, a manual volet or roller blind as PM1 with explicit motorization and an explicit PM2 or none.');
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
  const matrices = blindFamilyOf(input.usage)[input.pmType].manual;
  const baseline = input.pmMotorized ? matrices.motorized : matrices.nonMotorized;
  const modified = input.adaptiveComfortPeriod && hot;
  const occupiedNight = atNight(baseline.occ.nightRprot, input.saisonGpm), emptyNight = atNight(baseline.inocc.nightRprot, input.saisonGpm);
  const daytimeMinimum = hotDay(input);
  const jour = computeJourManual(input.ioccGpm, input.etpLux);
  const partGpm = input.ioccGpm === 1 ? figure34UsageParameters(input.usage).pocc : 0;
  if (raisedByWind(input)) return { jour, rprotOccupiedShare: 0, rprotUnoccupiedShare: 0, partGpm, rprot: 0 };
  const base = modified ? Math.max(daytimeMinimum.occupied, baseline.occ.Rprot0[key]) : baseline.occ.Rprot0[key];
  // The source preserves the selected season's illuminance threshold; an
  // adaptive period must never manufacture a summer row or change Eclman.
  const threshold = baseline.occ.Eclman[key];
  const rprotOccupiedShare = jour
    ? input.hasSecondPM && !modified ? baseline.occ.RprotWithPm2[key] : (input.etpLux >= threshold ? 1 : base + (1 - base) * input.etpLux / threshold)
    : (modified ? hotNight(input, occupiedNight) : occupiedNight);
  const rprotUnoccupiedShare = jour
    ? (modified ? Math.max(daytimeMinimum.empty, baseline.inocc.RprotDay[key]) : baseline.inocc.RprotDay[key])
    : (modified ? hotNight(input, emptyNight) : emptyNight);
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
  /** Our hypothesis SHUTTER_DAY_ENDS_AT_21_UTC, for a comparison only: 22:00 in winter time and 23:00 in summer time. */
  private readonly endsAt21Utc: boolean;
  private lastEndHour = 0;
  private currentMaximumC: Celsius | undefined;
  private previousMaximumC = DH_FIRST_DAY_PREVIOUS_MAX_OPERATIVE_C;

  constructor(input: { readonly groupId: string; readonly endsAt21Utc?: boolean }) {
    if (!input || typeof input.groupId !== 'string' || !input.groupId.trim()) {
      throw new Error('DH operative day maximum requires an identified group.');
    }
    this.groupId = input.groupId;
    this.endsAt21Utc = input.endsAt21Utc === true;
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
    if (this.endsAt21Utc) {
      // The hour that just ended at 21 UTC opens the new day.
      const rolls = (input.endHour - 1) % 24 === 21 && this.currentMaximumC !== undefined;
      if (rolls) this.previousMaximumC = this.currentMaximumC!;
      this.currentMaximumC = rolls ? previousC : accumulated;
    } else if (input.endHour > 1 && (input.endHour - 1) % 24 === 0) {
      this.previousMaximumC = accumulated;
      this.currentMaximumC = celsius(0);
    } else this.currentMaximumC = accumulated;
    this.lastEndHour = input.endHour;
    return this.previousMaximumC;
  }
}
