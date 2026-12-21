/**
 * Lighting needs (Becl) calculation for the Bbio indicator.
 *
 * Bureaux (REQ-039): the same §7.1.3.6.2 procedure with the ch. 15 office
 * Iecl, the §7.1.3.1 Eq. 782 powers (2·Eréf/100 per Tableau 79 local) and
 * the Tableau 79 C1 column for Gest_ecl = 2. Explicit project lighting
 * locals supply group-area and daylight fractions; their actual controlled
 * powers are summed before deriving the hourly power-weighted factor.
 *
 * REQ-028 / REQ-029: residential consumption per Annexe III §7.1.3.6.2:
 *
 *   Si Iecl(h) = 0 : C_ECL_local = 0
 *   Si Iecl(h) = 1 : C_ECL_local = Pecl_tot · C1 · C2 · A_local / 1000  [kWh]
 *
 * Residential lighting uses Pecl_tot = 1 W/m² (Eq. 781, REQ-008), C1 = 0.9
 * (interrupteur seul) and Ratioecl_nat = 1, so CTRLecl_einat equals C2.
 * AMB-011: the hourly C2 comes from illuminance and declared window optics
 * via Einat and Tableau 80. Window area and orientation alone cannot supply it.
 * The standalone calculation without hourly factors grants no daylight credit
 * (Einat = 0, C2 = 1).
 */

import { bureauxLightingBaseWPerM2, validateBureauxLighting } from '../../core/lighting/bureaux-lighting.js';
import { scenarioTime } from '../../core/calendar/conventional-calendar.js';
import { Building, RegulatoryReferenceSurface } from '../../core/building/types.js';
import { resolveBuildingRegulatoryReferenceSurface } from '../../core/building/regulatory-reference-surface.js';
import {
  KilowattHoursPerSquareMeter,
  kilowattHoursPerSquareMeter,
  getRawValue,
  WattsPerSquareMeter,
  wattsPerSquareMeter,
  Hours,
  hours,
  WattHours,
  wattHours,
} from '../../utils/units.js';
import {
  ieclResidential,
  RESIDENTIAL_C1,
  RESIDENTIAL_PECL_TOT_W_PER_M2,
  CREC_ECL_CONV,
  CREC_ECL_RAD,
} from '../../core/lighting/index.js';
import {
  getBureauxLightingIndicator,
} from '../../core/internal-gains/bureaux-scenario.js';
import { UsageType } from '../../core/building/types.js';

export interface LightingResult {
  annualEnergy: KilowattHoursPerSquareMeter; // kWh/m²/year
  annualEnergyTotal: WattHours; // Wh/year over the canonical SREF
  referenceSurface: RegulatoryReferenceSurface;
  hourlyProfile: WattsPerSquareMeter[]; // W/m² for each hour
  totalHours: Hours; // Hours with lighting on
}

/** Usage families with a transcribed Th-B lighting procedure. */
type ThBLightingUsage = 'habitation' | 'bureaux';

export class LightingNeedsCalculator {
  /** REQ-008: §7.1.3.6.2 / §7.1.3.7 fix the lighting conventions. */
  constructor() {
    if (arguments.length !== 0) {
      throw new Error(
        'LightingNeedsCalculator uses fixed Th-BCE lighting conventions; constructor arguments are not supported.'
      );
    }
  }

  /**
   * Calculate annual lighting needs for a building.
   *
   * @param hourlyDaylightFactors REQ-028: hourly CTRLecl_einat (≡ residential
   *   C2) from the simulation's Einat chain
   *   (`SimulationResults.hourlyDaylightC2`). When absent, habitation uses
   *   C2 = 1 (Tableau 80 Einat = 0 limit, no daylight credit). Offices
   *   require the explicit hourly series weighted by base local power.
   */
  calculateAnnualNeeds(
    building: Building,
    hourlyDaylightFactors?: number[]
  ): LightingResult {
    if (hourlyDaylightFactors !== undefined && hourlyDaylightFactors.length !== 8760) {
      throw new Error(
        `hourlyDaylightFactors must have 8760 entries (one C2 per hour); ` +
          `got ${hourlyDaylightFactors.length}.`
      );
    }

    const referenceContext = resolveBuildingRegulatoryReferenceSurface(building);

    // Th-B lighting procedures implemented: the habitation family
    // (§7.1.3.6.2 conventions) and Bureaux (§7.1.3.1 Eq. 782 powers,
    // Tableau 79 C1, ch. 15 Iecl — REQ-039). Any other usage has neither its
    // ch. 15 Iecl scenario nor its Tableau 79 rows transcribed; returning
    // Becl = 0 for it would be a silent default, so it fails fast.
    const lightingUsage = this.resolveLightingUsage(referenceContext.usage.usage);
    if (lightingUsage === 'bureaux') {
      return this.calculateBureauxNeeds(building, referenceContext.surface, hourlyDaylightFactors);
    }

    // REQ-028: the residential §7.1.3.6.2 curve stays in [0,1]. Validate
    // every supplied cell before Iecl can mask invalid unlit-hour inputs.
    if (hourlyDaylightFactors !== undefined) {
      for (let hour = 0; hour < 8760; hour++) {
        const factor = hourlyDaylightFactors[hour];
        if (typeof factor !== 'number' || !Number.isFinite(factor) || factor < 0 || factor > 1) {
          throw new Error(`Residential hourly lighting factor ${hour} must be a finite number in [0,1].`);
        }
      }
    }

    let weightedAnnualEnergy = 0; // kWh/m²/year (weighted average)
    let totalHours = hours(0);
    const hourlyProfile: WattsPerSquareMeter[] = new Array(8760).fill(wattsPerSquareMeter(0));

    const zoneAreas = building.zones.map((zone) => {
      const area = getRawValue(zone.area);
      if (!Number.isFinite(area) || area <= 0) {
        throw new Error(
          `Zone '${zone.id}' area must be positive and finite for local lighting aggregation; got ${area}.`
        );
      }
      return { zone, area };
    });
    const totalLocalArea = zoneAreas.reduce((sum, entry) => sum + entry.area, 0);

    // Calculate for each zone. These local physical areas distribute the
    // per-local lighting calculation; they never replace the building SREF.
    for (const { area: zoneArea } of zoneAreas) {
      const weight = zoneArea / totalLocalArea;
      const zoneResult = this.calculateZoneNeeds(hourlyDaylightFactors);

      for (let hour = 0; hour < 8760; hour++) {
        hourlyProfile[hour] = wattsPerSquareMeter(
          getRawValue(hourlyProfile[hour]) + getRawValue(zoneResult.hourlyProfile[hour]) * weight
        );
      }

      // Weight the kWh/m²/year value by zone area fraction
      weightedAnnualEnergy += getRawValue(zoneResult.annualEnergy) * weight;
      totalHours = hours(getRawValue(totalHours) + getRawValue(zoneResult.totalHours) * weight);
    }

    const annualEnergy = kilowattHoursPerSquareMeter(weightedAnnualEnergy);
    return {
      annualEnergy,
      annualEnergyTotal: wattHours(
        getRawValue(annualEnergy) * getRawValue(referenceContext.surface.value) * 1000
      ),
      referenceSurface: referenceContext.surface,
      hourlyProfile,
      totalHours,
    };
  }

  /**
   * Calculate lighting needs for a single (residential) zone.
   *
   * ✅ Annexe III §7.1.3.6.2:
   *   Si Iecl(h) = 0 : C_ECL_local = 0
   *   Si Iecl(h) = 1 : C_ECL_local = Pecl_tot · C1 · C2 · A_local / 1000
   * The hourly per-m² power is Pecl_tot·C1·C2 (W/m²); Pecl_aux = 0 W/m² for
   * residential, so the Eq. 787 Max(·; Pecl_aux) is the product itself.
   * The zone parameter carries no lighting-specific inputs — every
   * residential parameter is conventional (§7.1.3.6.2).
   */
  private calculateZoneNeeds(
    hourlyDaylightFactors?: number[]
  ): Omit<LightingResult, 'annualEnergyTotal' | 'referenceSurface'> {
    const hourlyProfile: WattsPerSquareMeter[] = new Array(8760).fill(wattsPerSquareMeter(0));
    let totalEnergy = 0; // Wh/m²
    let totalHours = hours(0);

    for (let hour = 0; hour < 8760; hour++) {
      // §4.1.3.1 / REQ-037: the Iecl scenario is read at the LEGAL-time cell
      // of the UTC iteration (cell 2 at iteration 0; DST at 1895/1896 and
      // 7031/7032), never at `hour % 24`.
      const { dayOfYear, hourOfDay } = scenarioTime(hour);

      // ✅ §4.1.3.6.13 Eq. 54: Iecl = p_light_a × p_light_s of the usage's
      // ch. 15 habitation scenario, with the December vacation week zeroed.
      // Same source as the §7.1.3.7 heat-gain path.
      const iecl = ieclResidential(dayOfYear, hourOfDay);
      if (iecl === 0) {
        continue;
      }

      // REQ-028: C2 (CTRLecl_einat) from the Einat chain; without chain
      // output, Einat = 0 → C2 = 1 (Tableau 80 point A — no daylight credit).
      const c2 = hourlyDaylightFactors === undefined ? 1 : hourlyDaylightFactors[hour];

      // Pecl_tot · C1 per m²: habitation ✅ §7.1.3.6.2 (1 W/m² × C1 = 0,9,
      // interrupteur seul, Gest_ecl = 1).
      const peclC1PerM2 = RESIDENTIAL_PECL_TOT_W_PER_M2 * RESIDENTIAL_C1;

      const lightingPower = wattsPerSquareMeter(peclC1PerM2 * c2 * iecl);
      hourlyProfile[hour] = lightingPower;

      if (getRawValue(lightingPower) > 0) {
        totalEnergy += getRawValue(lightingPower) * 1; // W/m² × 1 h = Wh/m²
        totalHours = hours(getRawValue(totalHours) + 1);
      }
    }

    return {
      annualEnergy: kilowattHoursPerSquareMeter(totalEnergy / 1000), // kWh/m²/year
      hourlyProfile,
      totalHours,
    };
  }

  /**
   * Office locals contribute physical watts over group area (Eq.787).
   * The simulation supplies a factor weighted by those same unattenuated
   * powers, so summing before this multiplication is algebraically exact.
   * SREF normalises the resulting energy; it never creates lighting area.
   */
  private calculateBureauxNeeds(
    building: Building, referenceSurface: RegulatoryReferenceSurface, hourlyFactors?: number[]
  ): LightingResult {
    if (hourlyFactors === undefined) {
      throw new Error('Office lighting requires the hourly power-weighted daylight factors from its explicit local calculation.');
    }
    let baseW = 0;
    for (const zone of building.zones) {
      for (const group of zone.groups) {
        const context = `Office group '${group.id}'`;
        const area = getRawValue(group.area);
        if (!Number.isFinite(area) || area <= 0) throw new Error(`${context}: lighting group area must be positive and finite.`);
        validateBureauxLighting(group.bureauxLighting, context);
        baseW += area * bureauxLightingBaseWPerM2(group.bureauxLighting, context);
      }
    }
    const sref = getRawValue(referenceSurface.value);
    const hourlyProfile: WattsPerSquareMeter[] = [];
    let annualWh = 0;
    let litHours = 0;
    for (let hour = 0; hour < 8760; hour++) {
      const time = scenarioTime(hour);
      const iecl = getBureauxLightingIndicator(time.dayOfYear, time.hourOfDay);
      const factor = hourlyFactors[hour];
      if (!Number.isFinite(factor) || factor < 0 || factor > 1) throw new Error(`Office hourly lighting factor ${hour} must be finite in [0,1].`);
      const powerW = baseW * iecl * factor;
      hourlyProfile.push(wattsPerSquareMeter(powerW / sref));
      annualWh += powerW;
      if (powerW > 0) litHours++;
    }
    return {
      annualEnergy: kilowattHoursPerSquareMeter(annualWh / 1000 / sref),
      annualEnergyTotal: wattHours(annualWh), referenceSurface, hourlyProfile,
      totalHours: hours(litHours),
    };
  }

  private resolveLightingUsage(usage: UsageType): ThBLightingUsage {
    switch (usage) {
      case UsageType.SINGLE_FAMILY_HOUSE:
      case UsageType.COLLECTIVE_HOUSING:
        return 'habitation';
      case UsageType.OFFICE:
        return 'bureaux';
      default:
        throw new Error(
          `Th-B lighting needs (Becl) are not implemented for usage ${String(usage)}: its ch. 15 ` +
            'Iecl scenario and Tableau 79 rows are not transcribed (only the habitation family ' +
            'and Bureaux are — REQ-039). Refusing to report Becl = 0 for it (NO SILENT DEFAULTS).'
        );
    }
  }

  /**
   * Calculate heat gains from lighting.
   * ✅ Annexe III §7.1.3.7: Fecl_C = Crec_ecl_conv·C_ECL_GR;
   * Fecl_R = Crec_ecl_rad·C_ECL_GR (0,5/0,5; Crec_ecl_non_emis = 0).
   */
  calculateHeatGains(lightingPower: WattsPerSquareMeter): {
    convective: WattsPerSquareMeter;
    radiative: WattsPerSquareMeter;
  } {
    return {
      convective: wattsPerSquareMeter(getRawValue(lightingPower) * CREC_ECL_CONV),
      radiative: wattsPerSquareMeter(getRawValue(lightingPower) * CREC_ECL_RAD),
    };
  }
}
