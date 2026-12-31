/** REQ-050 / REQ-069: separate Th-D own-season dispatch for two explicit single-group topologies. */
import { HOURS_PER_YEAR } from '../calendar/conventional-calendar.js';
import { SeasonAuthorizationThB, type SeasonHourInput, type SeasonHourRule } from './season-authorization-thb.js';
import type { SeasonalAuthorization } from './types.js';

export interface DhSeasonHourControl {
  /** REQ-046: flag for this physical UTC hour, not a legal-day approximation. */
  readonly adaptivePeriod: boolean;
  readonly heatingSetpointC: number;
  readonly coolingSetpointC: number;
}

export interface DhSeasonConfiguration {
  /** AMB-061: the one-group hydraulic HP has its own Th-D history, not Th-C propagation. */
  readonly topology: 'ISOLATED_DIRECT_ELECTRIC_GROUP' | 'ISOLATED_SHARED_HP_HYDRONIC_GROUP';
  readonly areaM2: number;
  readonly nbHOccRef: number;
  readonly hourlyControls: readonly DhSeasonHourControl[];
  /** θrm of each UTC day in °C (Eq. 57). */
  readonly runningMeanC: readonly number[];
  readonly seasonHour?: SeasonHourRule | undefined;
}

export type DhSeasonHourInput = Omit<SeasonHourInput, 'qSysFrWh'>;

/**
 * @source ✅ Annexe II §1.4.1; Annexe III §4.6 and §8.4.3.2 Eq841.
 * REQ-050 extends the emission-need history to Th-D with a Boolean exception
 * for adaptive comfort. Th-D uses the AMB-036/037/044 recurrences with its own
 * hourly history, independent of Bbio.
 * 🔧 AMB-088: every group, cooled or not, has the cooling season of Eqs. 87–90 here. It decides how people use
 * shutters, windows and a glazed buffer space. It starts no machine: the need for cooling stays 0 (§13.5.3.1).
 */
export class SeasonAuthorizationThD extends SeasonAuthorizationThB {
  private readonly controls: readonly DhSeasonHourControl[];

  constructor(config: DhSeasonConfiguration) {
    if (config === undefined || config === null ||
        (config.topology !== 'ISOLATED_DIRECT_ELECTRIC_GROUP' &&
          config.topology !== 'ISOLATED_SHARED_HP_HYDRONIC_GROUP')) {
      throw new Error('DH seasons require an explicit supported single-group topology.');
    }
    if (!Array.isArray(config.hourlyControls) || config.hourlyControls.length !== HOURS_PER_YEAR) {
      throw new Error('DH seasons require all 8760 hourly adaptive flags and scenario setpoints.');
    }
    const controls = Array.from(config.hourlyControls, (control, iteration) => {
      if (control === undefined || control === null || typeof control.adaptivePeriod !== 'boolean' ||
          !Number.isFinite(control.heatingSetpointC) || !Number.isFinite(control.coolingSetpointC) ||
          control.heatingSetpointC < -50 || control.heatingSetpointC > 100 ||
          control.coolingSetpointC < -50 || control.coolingSetpointC > 100 ||
          control.heatingSetpointC > control.coolingSetpointC) {
        throw new Error(`DH season control at iteration ${iteration} requires an explicit flag and ordered finite setpoints in [-50,100]°C.`);
      }
      return { ...control };
    });
    super({
      areaM2: config.areaM2, nbHOccRef: config.nbHOccRef, runningMeanC: config.runningMeanC, seasonHour: config.seasonHour,
      heatingSetpointC: controls[0].heatingSetpointC,
      coolingSetpointC: controls[0].coolingSetpointC,
    });
    this.controls = controls;
  }

  protected override isAdaptivePeriod(iteration: number): boolean {
    return this.controls[iteration].adaptivePeriod;
  }

  protected override requiresSequentialHours(): boolean { return true; }

  protected override getHourSetpoints(iteration: number): { heating: number; cooling: number } {
    const control = this.controls[iteration];
    return { heating: control.heatingSetpointC, cooling: control.coolingSetpointC };
  }

  /**
   * Record the topology's genuine ungated DH need (REQ050 emitter or AMB061
   * generator entry) and free-evolution operative temperature. The returned authorization applies to the next
   * hour, or is the terminal authorization after iteration8759.
   */
  override pushHour(input: DhSeasonHourInput): SeasonalAuthorization {
    if (input === undefined || input === null) {
      throw new Error('DH seasons require an explicit completed hourly input.');
    }
    if ('qSysFrWh' in input) {
      throw new Error('DH seasons do not accept cooling demand: active cooling is disabled.');
    }
    // §13.5.3.1 explicitly removes active cooling; this is its absent energy
    // contribution, not a missing physical input default.
    return super.pushHour({ ...input, qSysFrWh: 0 });
  }
}
