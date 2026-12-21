/**
 * Thermal inertia calculations for Th-BCE 2020
 * Source: Annexe III Section 5.21 (Tables 53-54)
 */

import { InertiaClass, INERTIA_PARAMETERS } from '../../utils/constants.js';
import { getRawValue, type ThermalCapacityPerArea } from '../../utils/units.js';

/**
 * Inertia parameters for a thermal group
 */
export interface InertiaParameters {
  /** Daily inertia class */
  dailyClass: InertiaClass;

  /** Sequential inertia class (14 days) */
  sequentialClass?: InertiaClass;

  /** Annual inertia class */
  annualClass?: InertiaClass;

  /** Custom daily mass surface area ratio (m²/m²) */
  customAmqSurf?: number;

  /** Custom daily thermal capacity (kJ/(K·m²)) */
  customCmqSurf?: number;

  /** Custom sequential thermal capacity (kJ/(K·m²)) */
  customCmsSurf?: number;

  /** Custom annual thermal capacity (kJ/(K·m²)) */
  customCmaSurf?: number;
}

/**
 * Calculate daily inertia parameters
 * @source ✅ Annexe III, Table 53 - Daily inertia parameters
 */
export function getDailyInertiaParameters(
  inertiaClass: InertiaClass,
  customValues?: { amqSurf?: number; cmqSurf?: number }
): { amqSurf: number; cmqSurf: number } {
  if (inertiaClass === 0 && customValues) {
    // Custom values. Annexe III §5.21 Tableau 52 bounds both declared inputs
    // at Min 0, so presence is tested explicitly rather than by truthiness:
    // `!value` would reject the in-range 0 and report it as "missing".
    const { amqSurf, cmqSurf } = customValues;
    if (amqSurf === undefined || cmqSurf === undefined) {
      throw new Error('Custom inertia class requires both amqSurf and cmqSurf');
    }
    if (!Number.isFinite(amqSurf) || amqSurf < 0) {
      throw new Error(
        `Custom inertia amqSurf must be a finite value ≥ 0 (Annexe III §5.21 Tableau 52 Amq_surf); received ${String(amqSurf)}.`
      );
    }
    if (!Number.isFinite(cmqSurf) || cmqSurf < 0) {
      throw new Error(
        `Custom inertia cmqSurf must be a finite value ≥ 0 (Annexe III §5.21 Tableau 52 Cmq_surf); received ${String(cmqSurf)}.`
      );
    }
    return {
      amqSurf,
      cmqSurf,
    };
  }

  const params = INERTIA_PARAMETERS[inertiaClass as keyof typeof INERTIA_PARAMETERS];
  if (!params) {
    throw new Error(`Invalid inertia class: ${inertiaClass}`);
  }

  return {
    amqSurf: params.Amq_surf,
    cmqSurf: params.Cmq_surf,
  };
}

/**
 * The declared daily-inertia inputs of one thermal group, as Annexe III §5.21
 * Tableau 52 presents them: `Type_inertie_quo` (0..5) plus, for the
 * personnalisée class only, the group's own `Amq_surf` and `Cmq_surf`.
 */
export interface GroupDailyInertiaDeclaration {
  /** Group identifier, used only to name the group in error messages. */
  id: string;
  /** Type_inertie_quo (Annexe III §5.21 Tableau 52: Min 0, Max 5). */
  inertiaClass: number;
  /** Declared pair, admitted by §5.21.3.3 for Type_inertie_quo = 0 only. */
  customInertia?: { Amq_surf: number; Cmq_surf: ThermalCapacityPerArea };
}

/**
 * The SINGLE gate every consumer of a group's daily inertia goes through.
 *
 * Annexe III §5.21.3.3: "La valeur Type_inertie_quo = 0 : Personnalisée
 * permet la saisie directe des valeurs de Amq_surf et Cmq_surf." Class 0
 * therefore consumes the declaration and has no Tableau 53 row; classes 1-5
 * consume their Tableau 53 row.
 *
 * It exists because Amq_surf reaches three different equations — Eq. 326
 * Hgmqs, Eq. 320 Cmq, and the Eqs. 351/352 solar split — and each used to
 * decide for itself whether the declaration applied. One run could therefore
 * carry two different Amq. A declaration that contradicts its class is
 * rejected rather than silently dropped or silently preferred: the source
 * gives no rule for consuming both.
 */
export function resolveGroupDailyInertia(
  group: GroupDailyInertiaDeclaration
): { amqSurf: number; cmqSurf: number } {
  if (group.inertiaClass === InertiaClass.CUSTOM) {
    if (group.customInertia === undefined) {
      throw new Error(
        `Thermal group '${group.id}' declares Type_inertie_quo = 0 (personnalisée, Annexe III ` +
          '§5.21.3.3) but no customInertia. Class 0 has no Annexe III §5.21.3.3 Tableau 53 row; ' +
          'supply Amq_surf and Cmq_surf, or declare a tabulated class 1-5.'
      );
    }
    return getDailyInertiaParameters(InertiaClass.CUSTOM, {
      amqSurf: group.customInertia.Amq_surf,
      cmqSurf: getRawValue(group.customInertia.Cmq_surf),
    });
  }

  if (group.customInertia !== undefined) {
    throw new Error(
      `Thermal group '${group.id}' declares both Type_inertie_quo = ${String(group.inertiaClass)} ` +
        'and an explicit customInertia. Annexe III §5.21.3.3 admits the declared Amq_surf/Cmq_surf ' +
        'pair for the personnalisée class 0 only, and gives no rule for combining it with a ' +
        'Tableau 53 row; declare exactly one of the two.'
    );
  }

  return getDailyInertiaParameters(group.inertiaClass);
}

/**
 * Calculate sequential inertia parameters (14-day)
 * @source ✅ Annexe III, Table 54 - Sequential inertia parameters
 */
export function getSequentialInertiaParameters(
  sequentialClass: InertiaClass | undefined,
  dailyCmqSurf: number,
  customCmsSurf?: number
): number {
  if (sequentialClass === 0 && customCmsSurf !== undefined) {
    return customCmsSurf;
  }

  if (sequentialClass === undefined || sequentialClass === 1 || sequentialClass === 2) {
    // Default or very light: use daily value
    return dailyCmqSurf;
  }

  /**
   * Sequential inertia values from Table 54
   * @source ✅ Annexe III, Table 54 - Cms values
   * @units kJ/(K·m²)
   */
  const sequentialValues: Record<number, number> = {
    /**
     * Light sequential inertia
     * @source ✅ Annexe III, Table 54
     * @value 250 kJ/(K·m²)
     */
    [InertiaClass.LIGHT]: 250,
    /**
     * Medium sequential inertia
     * @source ✅ Annexe III, Table 54
     * @value 500 kJ/(K·m²)
     */
    [InertiaClass.MEDIUM]: 500,
    /**
     * Heavy sequential inertia
     * @source ✅ Annexe III, Table 54
     * @value 850 kJ/(K·m²)
     */
    [InertiaClass.HEAVY]: 850,
  };

  return sequentialValues[sequentialClass] || dailyCmqSurf;
}

/**
 * Calculate annual inertia parameters
 * By default, same as sequential
 */
export function getAnnualInertiaParameters(
  annualClass: 0 | 1 | undefined,
  sequentialCmsSurf: number,
  customCmaSurf?: number
): number {
  if (annualClass === 0 && customCmaSurf !== undefined) {
    return customCmaSurf;
  }

  // Default: use sequential value
  return sequentialCmsSurf;
}

/**
 * Calculate total internal surface area
 * Atparois = 4.5 × Agr (conventional value)
 */
export function calculateTotalInternalSurfaceArea(groupArea: number): number {
  return 4.5 * groupArea;
}

/**
 * Calculate light element surface area (Al)
 * This includes windows and light internal partitions
 * Source: Annexe III - Al = surface of light internal walls + windows
 *
 * Light elements are those with:
 * - Low thermal capacity OR
 * - High thermal resistance near internal surface
 *
 * @param totalInternalArea - Total internal surface area (Atparois)
 * @param windowArea - Total window area (Abaies)
 * @param massiveSurfaceArea - Area of massive elements (Amq)
 * @returns Al - Light element surface area in m²
 */
export function calculateLightElementSurfaceArea(
  totalInternalArea: number,
  windowArea: number,
  massiveSurfaceArea: number
): number {
  // Al = Atparois + Abaies - Amq
  // This formula ensures light + massive = total internal surfaces
  // We ensure Al >= 0 as it cannot be negative
  const lightArea = totalInternalArea + windowArea - massiveSurfaceArea;
  return Math.max(0, lightArea);
}

/**
 * Complete inertia calculation for a group
 */
export class ThermalInertiaCalculator {
  private groupArea: number;
  private params: InertiaParameters;

  constructor(groupArea: number, params: InertiaParameters) {
    this.groupArea = groupArea;
    this.params = params;
  }

  /**
   * Get daily mass parameters
   */
  getDailyMassParameters(): {
    Amq: number; // m²
    Cmq: number; // kJ/K
  } {
    const { amqSurf, cmqSurf } = getDailyInertiaParameters(this.params.dailyClass, {
      amqSurf: this.params.customAmqSurf,
      cmqSurf: this.params.customCmqSurf,
    });

    return {
      Amq: amqSurf * this.groupArea,
      Cmq: cmqSurf * this.groupArea,
    };
  }

  /**
   * Get sequential mass parameters
   */
  getSequentialMassParameters(): {
    Ams: number; // m²
    Cms: number; // kJ/K
  } {
    const daily = this.getDailyMassParameters();
    const dailyCmqSurf = daily.Cmq / this.groupArea;
    const cmsSurf = getSequentialInertiaParameters(
      this.params.sequentialClass,
      dailyCmqSurf,
      this.params.customCmsSurf
    );

    // Surface area for sequential is same as daily
    return {
      Ams: daily.Amq,
      Cms: cmsSurf * this.groupArea,
    };
  }

  /**
   * Get annual mass parameters
   */
  getAnnualMassParameters(): {
    Ama: number; // m²
    Cma: number; // kJ/K
  } {
    const sequential = this.getSequentialMassParameters();
    const cmaSurf = getAnnualInertiaParameters(
      this.params.annualClass as 0 | 1 | undefined,
      sequential.Cms / this.groupArea,
      this.params.customCmaSurf
    );

    // Surface area for annual is same as sequential
    return {
      Ama: sequential.Ams,
      Cma: cmaSurf * this.groupArea,
    };
  }

  /**
   * Get all inertia parameters
   */
  getAllParameters(): {
    daily: { Amq: number; Cmq: number };
    sequential: { Ams: number; Cms: number };
    annual: { Ama: number; Cma: number };
  } {
    return {
      daily: this.getDailyMassParameters(),
      sequential: this.getSequentialMassParameters(),
      annual: this.getAnnualMassParameters(),
    };
  }

  /**
   * Calculate thermal time constants
   */
  getTimeConstants(): {
    daily: number; // hours
    sequential: number; // hours
    annual: number; // hours
  } {
    const params = this.getAllParameters();

    /**
     * Total internal surface exchange coefficient (hci + hrs)
     * @source ✅ Annexe II, Section 7.15.2.2 - his = hci + hrs = 2.5 + 6.6
     * @units W/(m²·K)
     */
    const his = 9.1;

    return {
      daily: params.daily.Cmq / (3.6 * his * params.daily.Amq),
      sequential: params.sequential.Cms / (3.6 * his * params.sequential.Ams),
      annual: params.annual.Cma / (3.6 * his * params.annual.Ama),
    };
  }
}

/**
 * Forfait method for simplified inertia determination
 * Based on construction type and isolation
 */
export function getInertiaClassForfait(params: {
  floorType: 'CONCRETE' | 'WOOD' | 'OTHER';
  wallType: 'HEAVY' | 'LIGHT';
  hasInteriorInsulation: boolean;
  hasExteriorInsulation: boolean;
}): InertiaClass {
  // Simplified logic - should be refined based on full regulatory rules

  if (params.wallType === 'LIGHT' || params.floorType === 'WOOD') {
    return InertiaClass.LIGHT;
  }

  if (params.hasInteriorInsulation) {
    // Interior insulation reduces accessible thermal mass
    return InertiaClass.LIGHT;
  }

  if (params.hasExteriorInsulation || !params.hasInteriorInsulation) {
    // Exterior insulation or no insulation keeps mass accessible
    if (params.floorType === 'CONCRETE') {
      return InertiaClass.HEAVY;
    }
    return InertiaClass.MEDIUM;
  }

  return InertiaClass.MEDIUM;
}

/**
 * Points method for detailed inertia calculation
 * This would need full implementation based on component details
 */
export function calculateInertiaPoints(components: {
  floors: Array<{ area: number; points: number }>;
  walls: Array<{ area: number; points: number }>;
  ceilings: Array<{ area: number; points: number }>;
}): InertiaClass {
  // Calculate total points
  let totalPoints = 0;
  let totalArea = 0;

  for (const floor of components.floors) {
    totalPoints += floor.area * floor.points;
    totalArea += floor.area;
  }

  for (const wall of components.walls) {
    totalPoints += wall.area * wall.points;
    totalArea += wall.area;
  }

  for (const ceiling of components.ceilings) {
    totalPoints += ceiling.area * ceiling.points;
    totalArea += ceiling.area;
  }

  const averagePoints = totalArea > 0 ? totalPoints / totalArea : 0;

  // Thresholds would need to be defined based on regulation
  if (averagePoints < 8) return InertiaClass.VERY_LIGHT;
  if (averagePoints < 15) return InertiaClass.LIGHT;
  if (averagePoints < 25) return InertiaClass.MEDIUM;
  if (averagePoints < 35) return InertiaClass.HEAVY;
  return InertiaClass.VERY_HEAVY;
}
