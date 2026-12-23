/**
 * Thermal inertia calculations for Th-BCE 2020
 * Source: Annexe III Section 5.21 (Tables 53-54)
 */

import { InertiaClass, INERTIA_PARAMETERS } from '../../utils/constants.js';
import { getRawValue, type ThermalCapacityPerArea } from '../../utils/units.js';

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
