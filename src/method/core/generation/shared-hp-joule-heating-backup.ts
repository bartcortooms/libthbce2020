/**
 * REQ-093: one direct Joule heating backup in the shared air/water heat-pump generation, dispatched by the
 * §8.17.3.7.2.2 cascade (id_type_priorite = 2) after the heat pump.
 *
 * ✅ Arrêté du 4 août 2021, Annexe III §§8.17–8.18.
 * - A:18940 « générateurs associés à la même génération … fonctionnement en cascade décrit au chapitre 8.17 … Il est
 *   alors fait appel au générateur d'appoint »; A:24531–24533 « Ces générateurs sont notamment à employer pour
 *   modéliser les appoints électriques des systèmes thermodynamiques »; A:22824 a direct electric backup
 *   (id_type^gnr = 500) is admitted on a hydraulic heating network.
 * - A:23337 storage forces the cascade and « le sous-assemblage avec ballon(s) se placent en premier générateur
 *   invoqué »; A:22672 id_priorite_ch is an integer index, minimum 1.
 * - §8.17.3.5.6 (A:23132–23133; original JORF:27087–27088) excludes the highest heating-priority
 *   generator's Q_fou and Q_Cef_Ch during relaunch. This is a separate Th-C account, not a dispatch change.
 * - ETAPE 4 (A:23810–23874): off-season « Les générateurs sont désactivés »; in season each generator of G_ch in
 *   ascending index order (« premier indicateur supérieur ») is called with R_pui_dispo = 1 − R_fonct_ecs and the
 *   remainder moves on (« Report de puissance »). ETAPE 5 Eq1035 (A:23877–23881): only « l'énergie restant à
 *   fournir par le dernier générateur de la cascade » is carried.
 * - §8.18 (A:24582–24646): type 500, idfougen 1 or 3 only, never mixed; Eq1066 η = 1, W_aux,pro = 0,
 *   Φ_threcact = 0; Eq1067 P_max = P_ngen; Eqs1068–1071 Q_fou = MIN(Q_req; P_max), Q_cons = Q_fou,
 *   Q_rest = Q_req − Q_cons, T_charge = Q_fou/P_max, Φ_vc = 0; Tableau 114 books Q_cef(1;50).
 * - Eqs1018–1019 (A:23369–23380, Rat_pngen) belong to « Mode de gestion sans priorité » only and are not applied.
 *
 * The readings of the printed slips (loop start « = 1 », Eq1030 « Q_rep_tot_ar », the heating update's
 * « Q_fou_fr »/« η_eff_fr »/« R_req = R_rest ») are recorded in REQ-093.
 */
import { calculateDirectJouleHour, type DirectJouleGenerator } from './direct-joule.js';
import { type WattHours, wattHours, watts } from '../../utils/units.js';

/** The public declaration; every key is required and no other key is read. */
export interface SharedHpJouleHeatingBackupDeclaration {
  readonly kind: 'DIRECT_JOULE_HEATING_BACKUP';
  readonly generatorId: string;
  /** The heat pump's own generation and group: a backup in the same generation (A:18940). */
  readonly generationId: string;
  readonly groupId: string;
  /** idfougen = 1 (A:24582–24587): a Joule generator is never mixed heating/ECS. */
  readonly service: 'HEATING';
  /** P_ngen (W), Eq1067 P_max = P_ngen. The method gives no conventional value. */
  readonly nominalPowerW: number;
  /** Rdim; §8.18 prints no Rdim, so only one generator is admitted. */
  readonly identicalGenerators: 1;
  /** id_type_priorite^gen = 2: storage forces the cascade (A:23337). */
  readonly generationManagement: 'CASCADE';
  /** id_priorite_ch of both cascade members (integers ≥ 1, A:22672); the backup's index is above the heat pump's. */
  readonly heatingPriority: { readonly heatPump: number; readonly backup: number };
  /** Caller evidence statement for this generator (free text). */
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}

/**
 * @source 🔧 Engineering closed declaration contract (REQ-093): eleven API keys bind the actual Joule
 * backup, its generation/group owners, power and evidence. Annexe III §8.2.6.1.2 (A18940) describes
 * same-generation backup; §8.17.3.6 (A23337) requires cascade for storage. These English keys are not a
 * printed regulatory schema, and confer no additional family admission.
 */
export const SHARED_HP_JOULE_HEATING_BACKUP_KEYS = ['kind', 'generatorId', 'generationId', 'groupId', 'service',
  'nominalPowerW', 'identicalGenerators', 'generationManagement', 'heatingPriority', 'source', 'basis'] as const;
/**
 * @source 🔧 Engineering two-member priority contract (REQ-093): heatPump and backup name explicit
 * declared cascade indices. Annexe III §8.17.3.1 (A22612) orders generators by id_priorite_ch; the route
 * admits the heat pump before its Joule backup. This key set supplies neither indices nor a universal
 * source requirement that every Joule generator run last.
 */
export const SHARED_HP_JOULE_HEATING_PRIORITY_KEYS = ['heatPump', 'backup'] as const;

export interface SharedHpJouleHeatingBackupRefusal {
  /** Relative to the declaration: '' is the declaration itself, '.nominalPowerW' one of its keys. */
  readonly inputPath: string;
  readonly kind: 'MISSING_INPUT' | 'UNSUPPORTED_SCOPE' | 'INVALID_DECLARATION';
  readonly message: string;
}
/** The heat pump the backup follows in the cascade. */
export interface SharedHpCascadeHeatPumpOwner {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
}

/**
 * @source 🔧 Engineering English diagnostic label for the REQ-093 backup declaration and its refusal
 * paths. It is neither an installed product identity nor a regulatory or physical parameter.
 */
const LABEL = 'Shared heat-pump Joule heating backup';
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const refusal = (inputPath: string, kind: SharedHpJouleHeatingBackupRefusal['kind'], message: string):
  SharedHpJouleHeatingBackupRefusal => ({ inputPath, kind, message: `${LABEL} ${inputPath === '' ? '(declaration)' : inputPath}: ${message}` });

/**
 * Structural and value admission of the declaration, before any hourly arithmetic: every stray key at its own
 * path first, then every missing key, then scope and value refusals. Nothing is defaulted.
 */
export function assessSharedHpJouleHeatingBackup(value: unknown, heatPump: SharedHpCascadeHeatPumpOwner | undefined):
  readonly SharedHpJouleHeatingBackupRefusal[] {
  if (Array.isArray(value)) {
    return [refusal('', 'UNSUPPORTED_SCOPE', 'exactly one Joule heating backup is admitted per shared generation; ' +
      'a second backup would need its own cascade index and is not modelled.')];
  }
  if (!isRecord(value)) return [refusal('', 'INVALID_DECLARATION', 'the backup must be one declaration object.')];
  const allowed: readonly string[] = SHARED_HP_JOULE_HEATING_BACKUP_KEYS;
  const stray = Object.keys(value).filter(key => !allowed.includes(key)).map(key => refusal(`.${key}`,
    'INVALID_DECLARATION', key === 'efficiency' || key === 'auxiliaryPowerW'
      ? 'the method fixes η = 1 and W_aux,pro = 0 (Eq1066); a declared value is refused, never read.'
      : 'undeclared key; no operand is ignored.'));
  const priority = value.heatingPriority;
  if (isRecord(priority)) {
    const priorityKeys: readonly string[] = SHARED_HP_JOULE_HEATING_PRIORITY_KEYS;
    stray.push(...Object.keys(priority).filter(key => !priorityKeys.includes(key)).map(key => refusal(
      `.heatingPriority.${key}`, 'INVALID_DECLARATION', 'undeclared cascade member; the generation holds the heat pump ' +
        'and one backup after the tank sub-assembly, which is always first (A:23337).')));
  }
  if (stray.length > 0) return stray;
  const missing = SHARED_HP_JOULE_HEATING_BACKUP_KEYS.filter(key => value[key] === undefined).map(key =>
    refusal(`.${key}`, 'MISSING_INPUT', `${key} is required; it has no conventional value.`));
  if (isRecord(priority)) {
    missing.push(...SHARED_HP_JOULE_HEATING_PRIORITY_KEYS.filter(key => priority[key] === undefined).map(key =>
      refusal(`.heatingPriority.${key}`, 'MISSING_INPUT', 'Declare both id_priorite_ch indices; none is inferred.')));
  }
  if (missing.length > 0) return missing;
  const issues: SharedHpJouleHeatingBackupRefusal[] = [];
  if (value.kind !== 'DIRECT_JOULE_HEATING_BACKUP') {
    issues.push(refusal('.kind', 'UNSUPPORTED_SCOPE', 'only a direct Joule generator (type 500) is admitted as the backup.'));
  }
  if (value.service !== 'HEATING') {
    issues.push(refusal('.service', 'UNSUPPORTED_SCOPE', 'the admitted backup serves heating only (idfougen = 1); ' +
      '« Un générateur à effet joule ne peut pas avoir une fonction mixte de chauffage et d\'ECS » (A:24587).'));
  }
  if (value.generationManagement !== 'CASCADE') {
    issues.push(refusal('.generationManagement', 'UNSUPPORTED_SCOPE', 'a generation with a storage sub-assembly is ' +
      'regulated in cascade (id_type_priorite = 2, A:23337); no other management mode is admitted.'));
  }
  if (value.identicalGenerators !== 1) {
    issues.push(refusal('.identicalGenerators', 'UNSUPPORTED_SCOPE', 'only Rdim = 1 is admitted: §8.18 prints ' +
      'P_max = P_ngen (Eq1067) with no Rdim.'));
  }
  if (typeof value.nominalPowerW !== 'number' || !Number.isFinite(value.nominalPowerW) || value.nominalPowerW <= 0) {
    issues.push(refusal('.nominalPowerW', 'INVALID_DECLARATION', 'P_ngen must be finite and positive (W); ' +
      'T_charge = Q_fou / P_max (Eq1070) is undefined at zero.'));
  }
  for (const key of ['generatorId', 'generationId', 'groupId', 'source'] as const) {
    if (!nonEmpty(value[key])) issues.push(refusal(`.${key}`, 'INVALID_DECLARATION', `${key} must be a nonempty string.`));
  }
  if (nonEmpty(value.generatorId) && value.generatorId === heatPump?.generatorId) {
    issues.push(refusal('.generatorId', 'INVALID_DECLARATION', 'the backup is a separate generator of the generation; ' +
      'it cannot reuse the heat pump\'s generatorId.'));
  }
  for (const key of ['generationId', 'groupId'] as const) {
    if (nonEmpty(value[key]) && value[key] !== heatPump?.[key]) {
      issues.push(refusal(`.${key}`, 'INVALID_DECLARATION', `the backup belongs to the heat pump's own ${key} ` +
        '(« générateurs associés à la même génération », A:18940).'));
    }
  }
  if (value.basis !== 'ACTUAL_DECLARATION' && value.basis !== 'REFERENCE_EQUIPMENT') {
    issues.push(refusal('.basis', 'INVALID_DECLARATION', 'basis is ACTUAL_DECLARATION or REFERENCE_EQUIPMENT.'));
  }
  if (!isRecord(priority)) {
    issues.push(refusal('.heatingPriority', 'INVALID_DECLARATION', 'heatingPriority must be an object { heatPump, backup }.'));
  } else {
    const indices = SHARED_HP_JOULE_HEATING_PRIORITY_KEYS.filter(key =>
      !Number.isSafeInteger(priority[key]) || (priority[key] as number) < 1);
    for (const key of indices) {
      issues.push(refusal(`.heatingPriority.${key}`, 'INVALID_DECLARATION', 'id_priorite_ch is an integer ≥ 1 (A:22672).'));
    }
    if (indices.length === 0 && priority.backup === priority.heatPump) {
      issues.push(refusal('.heatingPriority.backup', 'INVALID_DECLARATION', 'two cascade members cannot share one ' +
        'id_priorite_ch: the next generator is the « premier indicateur supérieur » (A:23874), a strict order.'));
    } else if (indices.length === 0 && (priority.backup as number) < (priority.heatPump as number)) {
      issues.push(refusal('.heatingPriority.backup', 'UNSUPPORTED_SCOPE', 'a Joule called before the heat pump is ' +
        'admissible by the text (« L\'ordre de priorité est défini au travers des paramètres id_priorite_ch », A:22612), ' +
        'but this route admits only the heat pump as the priority generator and the Joule as its backup.'));
    }
  }
  return issues;
}

/** One cascade member in dispatch order (the tank sub-assembly precedes both, A:23337). */
export interface SharedHpHeatingCascadeMember {
  readonly role: 'HEAT_PUMP' | 'JOULE_BACKUP';
  readonly generatorId: string;
  readonly heatingPriority: number;
}
export interface PreparedSharedHpJouleHeatingBackup {
  readonly declaration: SharedHpJouleHeatingBackupDeclaration;
  readonly generator: DirectJouleGenerator;
  /** Ascending id_priorite_ch: the heat pump, then the backup. */
  readonly heatingCascade: readonly SharedHpHeatingCascadeMember[];
}

/** Admits the declaration or throws its first refusal; the prepared form is frozen. */
export function prepareSharedHpJouleHeatingBackup(value: unknown, heatPump: SharedHpCascadeHeatPumpOwner):
  PreparedSharedHpJouleHeatingBackup {
  const [first] = assessSharedHpJouleHeatingBackup(value, heatPump);
  if (first !== undefined) throw new Error(first.message);
  const declaration = value as SharedHpJouleHeatingBackupDeclaration;
  const heatingCascade = [
    { role: 'HEAT_PUMP' as const, generatorId: heatPump.generatorId, heatingPriority: declaration.heatingPriority.heatPump },
    { role: 'JOULE_BACKUP' as const, generatorId: declaration.generatorId, heatingPriority: declaration.heatingPriority.backup },
  ].sort((a, b) => a.heatingPriority - b.heatingPriority).map(member => Object.freeze(member));
  return Object.freeze({
    declaration: Object.freeze({ ...declaration, heatingPriority: Object.freeze({ ...declaration.heatingPriority }) }),
    generator: Object.freeze({ kind: 'DIRECT_JOULE' as const, generatorId: declaration.generatorId,
      generationId: declaration.generationId, groupId: declaration.groupId, service: 'HEATING' as const,
      nominalPower: watts(declaration.nominalPowerW) }),
    heatingCascade: Object.freeze(heatingCascade),
  });
}

export interface SharedHpJouleHeatingBackupHourRequest {
  readonly endHour: number;
  /** Q_rest after the heat pump in the same ETAPE 4 hour (Wh): the backup's Q_req (« Report de puissance »). */
  readonly heatPumpRemainder: WattHours;
  /** Aut_ch^gen for this hour; the same flag that authorizes the heat pump's heating. */
  readonly heatingAuthorized: boolean;
}

/**
 * ETAPE 4 after the heat pump. Off-season the generator is disabled (not called, nothing booked, the whole
 * remainder stays Q_rest); in season it is called with R_pui_dispo = 1 − R_fonct_ecs = 1 (heating-only, no ECS
 * runtime) and Eqs1066–1071 apply. Its Q_rest is the cascade's last remainder, Eq1035.
 */
export function calculateSharedHpJouleHeatingBackupHour(prepared: PreparedSharedHpJouleHeatingBackup,
  request: SharedHpJouleHeatingBackupHourRequest) {
  if (!prepared?.generator || prepared.generator.kind !== 'DIRECT_JOULE' || !request) {
    throw new Error(`${LABEL} hour requires a prepared backup and an explicit request.`);
  }
  if (typeof request.heatingAuthorized !== 'boolean') {
    throw new Error(`${LABEL} hour requires the explicit generation heating authorization.`);
  }
  const remainder = request.heatPumpRemainder;
  if (!Number.isFinite(remainder) || remainder < 0) {
    throw new Error(`${LABEL} heat-pump remainder must be finite and nonnegative (Wh); received ${remainder}.`);
  }
  const generator = prepared.generator;
  if (!request.heatingAuthorized) {
    // ✅ A:23818 « Hors saison de fonctionnement … Les générateurs sont désactivés pour le poste considéré ».
    // Not called: the kernel on a zero request only supplies the generator's source constants (Eqs1066/1071).
    const constants = calculateDirectJouleHour(generator, { generatorId: generator.generatorId,
      generationId: generator.generationId, groupId: generator.groupId, service: 'HEATING',
      endHour: request.endHour, requestedEnergyIncludingCarry: wattHours(0) });
    return Object.freeze({ generatorId: generator.generatorId, endHour: request.endHour, called: false as const,
      requestedEnergy: remainder, suppliedEnergy: wattHours(0), consumedEnergy: wattHours(0),
      remainingEnergy: remainder, loadingRatio: 0, maximumPower: constants.maximumPower,
      efficiency: constants.efficiency, auxiliaryEnergy: constants.auxiliaryEnergy,
      thermalLossEnergy: constants.thermalLossEnergy,
      electricity: Object.freeze({ ...constants.electricity, endUse: 'HEATING' as const, sourceUse: 1 as const }) });
  }
  const hour = calculateDirectJouleHour(generator, { generatorId: generator.generatorId,
    generationId: generator.generationId, groupId: generator.groupId, service: 'HEATING',
    endHour: request.endHour, requestedEnergyIncludingCarry: remainder });
  return Object.freeze({ generatorId: generator.generatorId, endHour: request.endHour, called: true as const,
    requestedEnergy: hour.requestedEnergy, suppliedEnergy: hour.suppliedEnergy, consumedEnergy: hour.consumedEnergy,
    remainingEnergy: hour.remainingEnergy, loadingRatio: hour.loadingRatio, maximumPower: hour.maximumPower,
    efficiency: hour.efficiency, auxiliaryEnergy: hour.auxiliaryEnergy, thermalLossEnergy: hour.thermalLossEnergy,
    electricity: Object.freeze({ ...hour.electricity, endUse: 'HEATING' as const, sourceUse: 1 as const }) });
}
export type SharedHpJouleHeatingBackupHour = ReturnType<typeof calculateSharedHpJouleHeatingBackupHour>;

/** REQ-093: source-counted Th-C Q_fou/Q_Cef_Ch, separate from the physical backup hour and final carry. */
export interface SharedHpJouleHeatingBackupAccounting {
  readonly suppliedEnergy: WattHours;
  readonly consumedEnergy: WattHours;
  readonly relaunchExcluded: boolean;
}

/**
 * @source ✅ Annexe III §8.17.3.5.6 (A23132–23133; J27087–27088): in a cascade during relaunch,
 * the highest id_priorite_ch generator's Q_fou and Q_Cef_Ch « n'est pas pris en compte ».
 * Apply this Th-C accounting rule after the physical dispatch of Eqs. 1066–1071.
 * Eq1035 still carries the physical last remainder; no request, loading ratio or successor is rewritten.
 */
export function accountSharedHpJouleHeatingBackupHour(prepared: PreparedSharedHpJouleHeatingBackup,
  physical: SharedHpJouleHeatingBackupHour, relaunchActive: boolean): SharedHpJouleHeatingBackupAccounting {
  if (typeof relaunchActive !== 'boolean' || prepared?.heatingCascade?.length !== 2 ||
      physical?.generatorId !== prepared.generator?.generatorId) {
    throw new Error(`${LABEL} accounting requires its owned physical hour, two-member cascade and explicit relaunch flag.`);
  }
  const highest = prepared.heatingCascade.reduce((selected, member) =>
    member.heatingPriority > selected.heatingPriority ? member : selected);
  const relaunchExcluded = relaunchActive && physical.generatorId === highest.generatorId;
  return Object.freeze({ suppliedEnergy: relaunchExcluded ? wattHours(0) : physical.suppliedEnergy,
    consumedEnergy: relaunchExcluded ? wattHours(0) : physical.consumedEnergy, relaunchExcluded });
}
