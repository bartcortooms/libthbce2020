/**
 * Non-ducted air/air heat pump for heating (REQ-083/084) or reversible operation
 * with whole-house cooling (REQ-088–090).
 *
 * Declare the 7 °C / 20 °C heating pivot, its COP status and Pabs, or the certified or
 * justified values of the table, nominal power at 7 °C, Rdim, Fonc_compr, operating limits, indoor-unit class, ceiling band and
 * shut-off. Confirm non-ducted units and outdoor air / recycled air operation.
 * Adding cooling requires the 35 °C / 27 °C cooling pivot and status, nominal
 * cooling power, operating limits, Typepgrm_fr and cooling shut-off.
 *
 * The assembler supplies the method conventions, machine kind and full emitter
 * shares. An attempted override reports the affected input path.
 */
import { assessAirToAirHeatPumpDeclaration, type AirToAirHeatPumpConventionalGenerator,
  type AirToAirHeatingLimits } from '../core/generation/air-to-air-heat-pump.js';
import { assessAirToAirCoolingDeclaration, type AirToAirCoolingLimits,
  type AirToAirReversibleGenerator } from '../core/generation/air-to-air-cooling.js';
import type { CompressorControl, ConventionalCoolingPerformance, ConventionalHeatingPerformance, MeasuredCoolingCells,
  MeasuredHeatingCells } from '../core/generation/heating-thermodynamic-matrix.js';
import { assessNonDuctedAirServedAreaEntries, type DhEmitterCeilingBand,
  type DhSingleAirEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import type { ThCSingleAirCoolingEmitterInput } from '../core/thermal-model/thc-cooling-emission.js';
import type { ThCCoolingProgramming } from '../simulation/thc-hourly-controls.js';
import type { ThCCooledGroupDeclaration } from '../simulation/residential-thc-hour.js';
import type { DhInstalledReversibleAirToAirHpCooling } from '../simulation/dh-cooling-context.js';
import { AIR_TO_AIR_HEATING_CONVENTIONS, type ConventionalEntry } from './reference-installations.js';
import { celsius, wattHours, type Watts } from '../utils/units.js';

export const AIR_TO_AIR_INSTALLATION = 'AIR_TO_AIR_HEAT_PUMP' as const;
export type CompactAirToAirShutoff = 'TOTAL_SHUTOFF' | 'NO_TOTAL_SHUTOFF';

/** The heating mode of the machine. Its pivot is at θamont 7 °C / θaval 20 °C (A:27401). */
export interface CompactAirToAirHeating {
  /**
   * SOURCE_DEFAULT_COP (Statut_val_pivot_ch = 2, 0,8 × 3,5 = 2,8) or DECLARED_COP (= 1), each with Pabs and Pnom at 7 °C.
   * MEASURED_CELLS (Statut_données_PC = 1) has certified values, which count in full, and values justified by the test of an
   * accredited laboratory, which count for 0,9 (Eq1238). They stand at the temperatures of Tableau 153, at least at the pivot.
   */
  performance: ConventionalHeatingPerformance | MeasuredHeatingCells;
  /** Lim_θ in heating (none, either or both); no conventional value. */
  limits: AirToAirHeatingLimits;
}
/** Present only for the reversible machine cooling the whole house (REQ-090). */
export interface CompactAirToAirCooling {
  /**
   * SOURCE_DEFAULT_EER (Statut_val_pivot_fr = 2, 0,8 × 2,7 = 2,16) or DECLARED_EER, with Pabs at θamont 35 °C / θaval 27 °C.
   * MEASURED_CELLS as in heating, at the temperatures of Tableau 198. Each mode has its own status.
   */
  performance: ConventionalCoolingPerformance | MeasuredCoolingCells;
  /** Pngen_fr (Eqs1017–1018, A 23367–23368): « deux puissances nominales différentes sont nécessaires ». */
  nominalCoolingPowerW: Watts;
  /** Lim_θ_fr (none, either or both); no conventional value. */
  limits: AirToAirCoolingLimits;
  /** Typepgrm_fr (Tableau 93, A 19501–19509); no conventional value. */
  programming: ThCCoolingProgramming;
  /** The indoor units in cooling: which Tableau 87 cooling row applies (regulator/emitter pair with or without total shut-off). */
  emitter: { temporalControl: { shutoff: CompactAirToAirShutoff } };
  source: string;
}
export interface CompactAirToAirHeatPump {
  /** Attested: Sys_Thermo_Ch/Fr/Rev = 2 « air extérieur / air recyclé »; extract-air units are outside this route. */
  technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR';
  /** Attested: non-ducted units, whose fans are inside Pabs (§8.26.1, Eq1442); ducted units (Eq1443) are refused. */
  indoorUnits: 'NON_DUCTED'; outdoorUnit: 'NON_DUCTED';
  /** Rdim (A 27004); a multi-split is one machine with its indoor units. */
  identicalMachines: number;
  heating: CompactAirToAirHeating;
  /** Fonc_compr of the machine, one for both modes; no conventional value (A 26957). */
  compressor: { kind: CompressorControl['kind'] };
  cooling?: CompactAirToAirCooling;
  source: string; basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
/** The pump's own indoor units in heating: the group's sole full-share air emitter. */
export interface CompactAirToAirEmitter {
  /** Tableau 82. Choose « Classe B2 : diffusion d'air » or « Classe C : autres cas ». */
  spatialClass: DhSingleAirEmitterInput['spatialClass'];
  ceilingBand: DhEmitterCeilingBand;
  /** Which Tableau 87 heating row applies; the δθvt_ch status is the route's default election. */
  temporalControl: { shutoff: CompactAirToAirShutoff };
  /**
   * REQ-084. Enter one served area per indoor unit, up to 100 m² each (A 18754).
   * 🔧 The air fiche leaves the area basis unspecified. These areas partition
   * geometry.shabM2. The same units serve cooling when the pump is reversible.
   */
  servedAreasM2: number[];
  /** Required for two storeys: actual own-floor placement and area evidence, never inferred from this list. */
  twoStoreyPlacement?: import('./compact-air-to-air-placement.js').CompactAirToAirTwoStoreyPlacement;
  source: string;
}

type Need = (condition: boolean, inputPath: string, message: string) => void;
type Reasons = Array<{ inputPath: string; message: string }>;
type Convention = Pick<ConventionalEntry, 'election' | 'anchors' | 'authority'> & { readonly value: unknown };

/** Cooling conventions and their source references accompany the heating conventions. */
export const AIR_TO_AIR_COOLING_CONVENTIONS = Object.freeze({
  emitterTypology: { value: 4, election: 'Typo_emetteur_fr = 4',
    anchors: ['A:27003'], authority: 'REGULATORY_TEXT' } as const satisfies Convention,
  continuous: { value: { status: 'SOURCE_DEFAULT' }, election: 'Statut_Fonctionnement_Continu = 2 (par défaut), cooling mode',
    anchors: ['A:29563-29568'], authority: 'REGULATORY_TEXT' } as const satisfies Convention,
  temporalStatus: { value: 'SOURCE_DEFAULT', election: 'δθvt_fr à défaut de valeur certifiée (−2,0 K / −1,8 K)',
    anchors: ['A:18153-18155'], authority: 'REGULATORY_TEXT' } as const satisfies Convention,
  /** Family literal: the indoor units blow air, Tableau 84 « Classe B : diffusion d'air ». */
  spatialClass: { value: 'B', election: 'Classe B : diffusion d\'air (the split\'s indoor units)',
    anchors: ['A:18078'], authority: 'REGULATORY_TEXT' } as const satisfies Convention,
  distribution: { value: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', election: 'réseau fictif id_type = 0, sans pertes ni auxiliaires',
    anchors: ['A:19894-19896'], authority: 'REGULATORY_TEXT' } as const satisfies Convention,
});

/**
 * Record the basis for each value in provenance.airToAirConventions.
 * One emitter serves the whole group. Eqs. 87 and 845 prescribe the cooling start.
 * The caller's hour-zero convention sets the initial carry and count to zero.
 */
export const AIR_TO_AIR_ROUTE_LITERALS = Object.freeze({
  heatingEmitterFullShare: { value: { servedAreaRatio: 1, servedEnergyRatio: 1, complementaryEmitters: 'NONE',
    presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' },
  election: 'Family literal: the indoor units are the sole full-share heating emitter (Rat_s = Rat_t = 1, no complementary ' +
    'emitter, presence detection or back loss); their fans are inside Pabs, so no local fan',
  anchors: ['A:18176-18215', 'A:33904'], authority: 'REGULATORY_TEXT' } as const satisfies Convention,
  coolingEmitterFullShare: { value: { servedAreaRatio: 1, servedEnergyRatio: 1, complementaryEmitters: 'NONE',
    localFans: 'NONE', backLoss: 'NONE' },
  election: 'Family literal: the indoor units are the sole full-share cooling emitter (Eq796 Rat_s_fr = Rat_t_fr = 1); no ' +
    'local fans (AMB-064, Gest_VCV = 0) and no back loss',
  anchors: ['A:18176-18215', 'A:18438', 'AMB-064'], authority: 'REGULATORY_TEXT' } as const satisfies Convention,
  coolingYearStart: { value: { effective: { utcDay: 0, authorized: false }, restartTarget: 100 },
    election: 'Eq87 Aut_fr,pro = 0 in the first week; Eq845 θiifr_relance(h = 0) = 100 °C',
    anchors: ['A:3160-3164', 'A:19534'], authority: 'REGULATORY_TEXT' } as const satisfies Convention,
  coolingZeroCarry: { value: { remainingEnergy: 0, undersizedHours: 0 },
    election: 'Hour-zero convention (initial.hourZeroConvention): zero Eq1015 cooling carry and zero Eq1062 undersizing ' +
      'count, as the heating and ECS carries',
    anchors: ['A:23328', 'A:24502'], authority: 'ENGINEERING_ASSUMPTION' } as const satisfies Convention,
});

const HP = 'installation.heatPump';
const EMITTER = 'installation.emitter';
const COOLING = `${HP}.cooling`;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const named = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const SHUTOFFS: readonly string[] = ['TOTAL_SHUTOFF', 'NO_TOTAL_SHUTOFF'];
const CEILING_BANDS: readonly string[] = ['BELOW_4', 'FROM_4_TO_BELOW_6', 'FROM_6_TO_BELOW_8', 'ABOVE_8'];

const TAUX = 'Taux is the route\'s « Statut_taux = 2 » default (0,02 in heating; one Waux,0 common to both modes of a ' +
  'reversible machine, A:29508–29518); a certified or justified Taux requires an expanded installation declaration.';
const MEASURED_GRID = 'Certified or justified values (Statut_données_PC = 1) belong to a performance of kind MEASURED_CELLS, in the mode that they are for.';
const WIRING = 'The route names the generator, generation and group; they are not caller inputs.';
const KIND_BY_VARIANT = 'The route derives the machine kind, service and category from the presence of installation.heatPump.cooling: ' +
  'heating-only AIR_OUTDOOR_RECYCLED_AIR_HEATING / NON_REVERSIBLE_HEATING (Tableau 145) without it, the reversible ' +
  'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE / REVERSIBLE (Tableau 146, A 27176–27183) with it.';
const FULL_SHARE = 'The indoor units are the group\'s sole full-share emitter (Rat_s = Rat_t = 1, no complementary emitter); ' +
  'partial service is outside this route.';

/**
 * Stray keys of one closed record, each refused at its own path: a known key with the reason it is not an input,
 * any other key with the caller's `fallback`. `Object.hasOwn` keeps inherited names (`constructor`, `toString`)
 * out of `known`, so every message is a string.
 */
function closed(record: Record<string, unknown>, path: string, allowed: readonly string[],
  known: Readonly<Record<string, string>>, reasons: Reasons, fallback: (key: string) => string): void {
  for (const key of Object.keys(record).filter(key => !allowed.includes(key)))
    reasons.push({ inputPath: `${path}.${key}`, message: Object.hasOwn(known, key) ? known[key] : fallback(key) });
}

function validatePivot(value: unknown, path: string, mode: 'HEATING' | 'COOLING', need: Need, reasons: Reasons): void {
  const [defaultKind, declaredKind, declaredKey, coefficient, extra] = mode === 'HEATING'
    ? ['SOURCE_DEFAULT_COP', 'DECLARED_COP', 'declaredCopPivot', 'cop', ['nominalHeatingPowerAt7W']]
    : ['SOURCE_DEFAULT_EER', 'DECLARED_EER', 'declaredEerPivot', 'eer', []];
  const point = mode === 'HEATING' ? '7 °C outdoor / 20 °C indoor air (A:27401)' : '35 °C outdoor / 27 °C indoor air (A 28889)';
  need(isRecord(value), path, `Declare the ${mode.toLowerCase()} pivot at ${point} with its status: ${defaultKind}, ${declaredKind} or MEASURED_CELLS.`);
  if (!isRecord(value)) return;
  const measured = value.kind === 'MEASURED_CELLS', grid = ['outdoorAirTemperaturesC', 'indoorAirTemperaturesC', coefficient, 'absorbedPowerW', 'performanceStatus'];
  need(measured || value.kind === defaultKind || value.kind === declaredKind, `${path}.kind`,
    `Declare the status ${defaultKind} (no information available: the default pivot), ${declaredKind} (declared pivot) or MEASURED_CELLS (certified or justified values).`);
  const allowed = measured ? ['kind', ...grid, ...extra] : ['kind', 'absorbedPowerPivotW', ...extra, ...(value.kind === declaredKind ? [declaredKey] : [])];
  closed(value, path, allowed, { [declaredKey]: `${defaultKind} imposes the default pivot; a declared value belongs to ${declaredKind}.`,
    ...(mode === 'COOLING' ? { nominalHeatingPowerAt7W: 'The cooling pivot carries no heating class; the nominal cooling power is installation.heatPump.cooling.nominalCoolingPowerW.' } : {}),
    ...(measured ? { absorbedPowerPivotW: 'A measured value has its Pabs in absorbedPowerW, at the same temperatures.' }
      : { status: MEASURED_GRID, cop: MEASURED_GRID, eer: MEASURED_GRID, absorbedPowerW: MEASURED_GRID }) }, reasons, () => 'Unknown pivot field.');
  if (value.kind === declaredKind) need(positive(value[declaredKey]), `${path}.${declaredKey}`, 'Declare the finite positive declared pivot.');
  // The values themselves are checked where the table is completed.
  if (measured) for (const key of grid) need(Array.isArray(value[key]), `${path}.${key}`, 'Declare this for every measured pair of temperatures.');
  else need(positive(value.absorbedPowerPivotW), `${path}.absorbedPowerPivotW`, `Declare the finite positive Pabs at the pivot, W; it is a product value.`);
  if (mode === 'HEATING') need(positive(value.nominalHeatingPowerAt7W), `${path}.nominalHeatingPowerAt7W`,
    'Declare the finite positive nominal heating power at 7 °C, W (the « inférieure à 100 kW » class test, A:27432).');
}

function validateLimits(value: unknown, path: string, mode: 'HEATING' | 'COOLING', need: Need, reasons: Reasons): void {
  const fields = mode === 'HEATING' ? ['minimumOutdoorAirC', 'maximumIndoorAirC'] : ['maximumOutdoorAirC', 'minimumIndoorAirC'];
  need(isRecord(value) && ['NONE', 'EITHER', 'BOTH'].includes(value.selector as string), path,
    `Declare Lim_θ of the product: selector NONE, or EITHER/BOTH with ${fields.join(' and ')}; it has no conventional value.`);
  if (!isRecord(value)) return;
  const limited = value.selector === 'EITHER' || value.selector === 'BOTH';
  closed(value, path, ['selector', ...(limited ? fields : [])], {}, reasons, key => limited
    ? `Unknown operating-limit field ${key}.`
    : value.selector === 'NONE'
      ? `Selector NONE takes no other field; remove ${key}, or select EITHER or BOTH with both limit temperatures.`
      : `${key} is not examined without a valid selector: declare selector NONE, EITHER or BOTH first.`);
  if (limited) for (const field of fields)
    need(typeof value[field] === 'number' && Number.isFinite(value[field]), `${path}.${field}`, 'Declare the finite limit temperature, °C.');
}

function validateShutoff(value: unknown, path: string, mode: 'heating' | 'cooling', need: Need, reasons: Reasons): void {
  need(isRecord(value), path, `Declare the ${mode} temporal control { shutoff }: which Tableau 87 row applies.`);
  if (!isRecord(value)) return;
  closed(value, path, ['shutoff'], { status: mode === 'heating'
    ? 'δθvt_ch is the route\'s Tableau 87 default « à défaut de valeur certifiée » (A:18147–18152); a certified or justified variation requires an expanded installation declaration.'
    : 'δθvt_fr is the route\'s Tableau 87 default « à défaut de valeur certifiée » (A:18153–18155); a certified or justified variation requires an expanded installation declaration.',
  variationK: 'A certified temporal variation requires an expanded installation declaration.',
  measuredVariationK: 'A justified temporal variation requires an expanded installation declaration.' }, reasons,
  () => 'Unknown temporal-control field.');
  need(SHUTOFFS.includes(value.shutoff as string), `${path}.shutoff`,
    'Declare TOTAL_SHUTOFF or NO_TOTAL_SHUTOFF: whether the regulator/emitter pair allows a total stop of the emission.');
}

function validateCooling(value: unknown, need: Need, reasons: Reasons): void {
  need(isRecord(value), COOLING, 'Declare the reversible machine\'s cooling mode record, or omit it for a heating-only pump.');
  if (!isRecord(value)) return;
  closed(value, COOLING, ['performance', 'nominalCoolingPowerW', 'limits', 'programming', 'emitter', 'source'], {
    compressor: 'Fonc_compr is one per machine: declare it once at installation.heatPump.compressor; the route writes it in both modes.',
    idleRatio: TAUX, distribution: `The route writes the fictitious lossless id_type 0 cooling network (A:19894–19896).`,
    dehumidification: 'AMB-064: a dehumidifying cooling installation is refused until a dehumidification kernel exists.',
    localFans: 'AMB-064: local fans (Gest_VCV > 0, A 18438) dehumidify and are refused; the split\'s fans are inside Pabs (§8.26.1).',
    servedAreaRatio: `Partial cooling is refused (Eq796 Rat_s_fr = 1). ${FULL_SHARE}`,
    servedEnergyRatio: `Partial cooling is refused (Eq796 Rat_t_fr = 1). ${FULL_SHARE}`,
  }, reasons, () => 'Unknown cooling field.');
  validatePivot(value.performance, `${COOLING}.performance`, 'COOLING', need, reasons);
  need(positive(value.nominalCoolingPowerW), `${COOLING}.nominalCoolingPowerW`,
    'Declare the finite positive nominal cooling power Pngen_fr, W (A 23367–23368); it is a product value.');
  validateLimits(value.limits, `${COOLING}.limits`, 'COOLING', need, reasons);
  const programming = value.programming;
  need(isRecord(programming) && ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'].includes(programming.kind as string),
    `${COOLING}.programming`, 'Declare Typepgrm_fr { kind: FIXED_CLOCK, CLOCK_WITH_ROOM_CONTROL or NO_CLOCK } (Tableau 93); it has no conventional value.');
  if (isRecord(programming)) closed(programming, `${COOLING}.programming`, ['kind'], {}, reasons, () => 'Unknown programming field.');
  const emitter = value.emitter;
  need(isRecord(emitter), `${COOLING}.emitter`, 'Declare the indoor units in cooling: { temporalControl: { shutoff } }.');
  if (isRecord(emitter)) {
    closed(emitter, `${COOLING}.emitter`, ['temporalControl'], {
      localFans: 'AMB-064: an emitter with local fans (Gest_VCV > 0, A 18438) dehumidifies (A 18640) and is refused; the split\'s fans are inside Pabs (§8.26.1).',
      servedAreaRatio: `Partial cooling is refused (Eq796 Rat_s_fr = 1). ${FULL_SHARE}`,
      servedEnergyRatio: `Partial cooling is refused (Eq796 Rat_t_fr = 1). ${FULL_SHARE}`,
      complementaryEmitters: FULL_SHARE,
      spatialClass: 'The indoor units blow air: Tableau 84 « Classe B : diffusion d\'air » (A:18078) is the family\'s class; the route writes it.',
      ceilingBand: 'The cooling emitter is the same indoor units in the same rooms: its ceiling band is installation.emitter.ceilingBand.',
      servedAreasM2: 'The cooling emitter is the same indoor units: declare their served areas once at installation.emitter.servedAreasM2; the route writes them on the cooling emitter.',
      kind: 'The route writes the SINGLE_NON_DUCTED_AIR_COOLING emitter.', backLoss: 'An air unit has no back loss (Eq795 applies to integrated emitters).',
    }, reasons, () => 'Unknown cooling-emitter field.');
    validateShutoff(emitter.temporalControl, `${COOLING}.emitter.temporalControl`, 'cooling', need, reasons);
  }
  need(named(value.source), `${COOLING}.source`, 'Attribute the cooling pivot, nominal power, limits, programming and shut-off.');
}

/**
 * Check the pump and emitter, including attempts to override fixed values.
 * Hot water, ventilation and heating programming use the common checks.
 */
export function validateCompactAirToAir(heatPump: unknown, emitter: unknown, need: Need, reasons: Reasons): void {
  need(isRecord(heatPump), HP, 'Declare the air/air heat pump record (installation.heatPump).');
  if (isRecord(heatPump)) {
    const cooled = heatPump.cooling !== undefined;
    const categoryMessage = heatPump.category === 'REVERSIBLE' && !cooled
      ? 'A reversible machine cools the house: declare installation.heatPump.cooling (REQ-090); the route then writes the reversible category.'
      : heatPump.category === 'NON_REVERSIBLE_HEATING' && cooled
        ? 'A heating-only machine cannot carry installation.heatPump.cooling; with the cooling record the route writes the reversible category.'
        : KIND_BY_VARIANT;
    closed(heatPump, HP, ['technology', 'indoorUnits', 'outdoorUnit', 'identicalMachines', 'heating', 'compressor', 'cooling',
      'source', 'basis'], { kind: KIND_BY_VARIANT, service: KIND_BY_VARIANT, category: categoryMessage, idleRatio: TAUX,
      generatorId: WIRING, generationId: WIRING, groupId: WIRING,
      performance: 'Declare the heating pivot at installation.heatPump.heating.performance.',
      limits: 'Declare the heating limits at installation.heatPump.heating.limits.',
      cop: MEASURED_GRID, absorbedPowerW: MEASURED_GRID, outdoorAirTemperaturesC: MEASURED_GRID,
      indoorAirTemperaturesC: MEASURED_GRID, performanceStatus: MEASURED_GRID }, reasons, () => 'Unknown air/air heat pump field.');
    need(heatPump.technology === 'OUTDOOR_AIR_TO_RECYCLED_AIR', `${HP}.technology`,
      'Attest an outdoor-air / recycled-air unit (Sys_Thermo = 2); an extract-air / supply-air unit (Sys_Thermo = 3, a ' +
      'ventilation-coupled unit) is outside this route.');
    for (const key of ['indoorUnits', 'outdoorUnit'] as const)
      need(heatPump[key] === 'NON_DUCTED', `${HP}.${key}`,
        'Attest non-ducted units (their fans are inside Pabs, §8.26.1, Eq1442); ducted fan power (Eq1443) is not modelled.');
    need(typeof heatPump.identicalMachines === 'number' && Number.isSafeInteger(heatPump.identicalMachines) &&
      heatPump.identicalMachines >= 1, `${HP}.identicalMachines`,
    'Declare Rdim, the number of identical machines, as a positive integer (A 27004); it has no conventional value.');
    const heating = heatPump.heating;
    need(isRecord(heating), `${HP}.heating`, 'Declare the heating mode { performance, limits }.');
    if (isRecord(heating)) {
      closed(heating, `${HP}.heating`, ['performance', 'limits'], { idleRatio: TAUX,
        compressor: 'Fonc_compr is one per machine: declare it at installation.heatPump.compressor.' }, reasons, () => 'Unknown heating-mode field.');
      validatePivot(heating.performance, `${HP}.heating.performance`, 'HEATING', need, reasons);
      validateLimits(heating.limits, `${HP}.heating.limits`, 'HEATING', need, reasons);
    }
    const compressor = heatPump.compressor;
    need(isRecord(compressor) && (compressor.kind === 'ON_OFF' || compressor.kind === 'VARIABLE'), `${HP}.compressor`,
      'Declare Fonc_compr { kind: ON_OFF or VARIABLE }; it has no conventional value (A 26957).');
    if (isRecord(compressor)) closed(compressor, `${HP}.compressor`, ['kind'], {
      emitterTypology: 'Typo_emetteur = 4 « très légère: systèmes à air » is fixed by the family\'s emitter (A:27003); the route writes it.',
      continuous: 'LRcontmin and CcP_LRcontmin are the route\'s « Statut_Fonctionnement_Continu = 2 » defaults (A:29563–29568); ' +
        'certified or justified values require an expanded installation declaration.' }, reasons, () => 'Unknown compressor field.');
    if (cooled) validateCooling(heatPump.cooling, need, reasons);
    need(named(heatPump.source), `${HP}.source`, 'Attribute the heat pump product record.');
    need(heatPump.basis === 'ACTUAL_DECLARATION' || heatPump.basis === 'REFERENCE_EQUIPMENT', `${HP}.basis`,
      'Declare whether the heat pump is actual or reference equipment.');
  }
  need(isRecord(emitter), EMITTER,
    'Declare the indoor units in heating: { spatialClass, ceilingBand, temporalControl, servedAreasM2, source }.');
  if (!isRecord(emitter)) return;
  closed(emitter, EMITTER, ['spatialClass', 'ceilingBand', 'temporalControl', 'servedAreasM2', 'twoStoreyPlacement', 'source'], {
    localFans: 'The indoor-unit fans are inside the heat pump Pabs (§8.26.1, A 33904); a local fan would count them twice.',
    servedAreaRatio: FULL_SHARE, servedEnergyRatio: FULL_SHARE, complementaryEmitters: FULL_SHARE,
    presenceDetection: 'Presence detection is not admitted on this route.',
    convectionCategory: 'A Joule emitter field: the air/air family heats through the pump\'s own indoor units.',
    kind: 'The route writes the SINGLE_NON_DUCTED_AIR emitter.', backLoss: 'An air unit has no back loss.' }, reasons,
  () => 'Unknown air-emitter field.');
  need(emitter.spatialClass === 'B2' || emitter.spatialClass === 'C', `${EMITTER}.spatialClass`,
    'Declare the Tableau 82 class of the indoor units: B2 (« diffusion d\'air ») or C (« autres cas »).');
  need(CEILING_BANDS.includes(emitter.ceilingBand as string), `${EMITTER}.ceilingBand`, 'Select the emitter ceiling-height band explicitly.');
  validateShutoff(emitter.temporalControl, `${EMITTER}.temporalControl`, 'heating', need, reasons);
  // REQ-084. Enforce the 100 m² per-unit limit (A 18754). The family check verifies total SHAB.
  for (const issue of assessNonDuctedAirServedAreaEntries(emitter.servedAreasM2, 'HEATING'))
    reasons.push({ inputPath: `${EMITTER}.servedAreasM2${issue.inputPath}`, message: issue.message });
  need(named(emitter.source), `${EMITTER}.source`, 'Attribute the emitter declaration.');
}

const compressorOf = (kind: CompressorControl['kind'], continuous: { readonly value: unknown }): CompressorControl =>
  kind === 'ON_OFF' ? { kind, emitterTypology: 4 }
    : { kind, emitterTypology: 4, continuous: continuous.value as { status: 'SOURCE_DEFAULT' } };

export interface CompactAirToAirOwner { generatorId: string; generationId: string; groupId: string; zoneId: string; systemId: string }
export interface CompactAirToAirAuthored {
  generator: AirToAirHeatPumpConventionalGenerator | AirToAirReversibleGenerator;
  emitter: DhSingleAirEmitterInput;
  cooled?: { thc: ThCCooledGroupDeclaration; installedCooling: DhInstalledReversibleAirToAirHpCooling;
    checkpoint: { carry: { generatorId: string; generationId: string; remainingEnergy: ReturnType<typeof wattHours> };
      effective: { utcDay: 0; authorized: false }; restartTarget: ReturnType<typeof celsius>; undersizedHours: 0 } };
  /** Provenance of every CONVENTIONAL entry the route wrote, output paths, election and anchors. */
  conventions: Array<{ outputPaths: string[]; election: string; anchors: readonly string[];
    authority: 'REGULATORY_TEXT' | 'ENGINEERING_ASSUMPTION' }>;
}

/** Map a kernel admission path (`.heating.performance.x`, `.cooling.limits`, `.performance`) to its compact path. */
function compactPath(kernelPath: string, reversible: boolean): string {
  if (kernelPath === '') return HP;
  const path = kernelPath.slice(1);
  if (reversible && path.startsWith('cooling.')) return `${COOLING}.${path.slice('cooling.'.length)}`;
  if (reversible && path.startsWith('heating.')) return `${HP}.heating.${path.slice('heating.'.length)}`;
  if (path.startsWith('performance') || path.startsWith('limits')) return `${HP}.heating.${path}`;
  return `${HP}.${path}`;
}

/**
 * Build the pump and indoor units. Reversible systems also supply the Th-C cooled group,
 * the Th-D link and the cooling start. Report product errors at the compact input path.
 */
export function authorCompactAirToAir(heatPump: CompactAirToAirHeatPump, emitter: CompactAirToAirEmitter,
  owner: CompactAirToAirOwner): { authored: CompactAirToAirAuthored } | { reasons: Reasons } {
  const ids = { generatorId: owner.generatorId, generationId: owner.generationId, groupId: owner.groupId };
  const H = AIR_TO_AIR_HEATING_CONVENTIONS, C = AIR_TO_AIR_COOLING_CONVENTIONS, L = AIR_TO_AIR_ROUTE_LITERALS;
  const idleRatio = H.idleRatio.value;
  const unit = { technology: heatPump.technology, indoorUnits: heatPump.indoorUnits, outdoorUnit: heatPump.outdoorUnit,
    identicalMachines: heatPump.identicalMachines };
  const cooling = heatPump.cooling;
  const generator: AirToAirHeatPumpConventionalGenerator | AirToAirReversibleGenerator = cooling === undefined
    ? { kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', ...ids, service: 'HEATING', category: 'NON_REVERSIBLE_HEATING', ...unit,
      performance: heatPump.heating.performance, idleRatio, compressor: compressorOf(heatPump.compressor.kind, H.continuous),
      limits: heatPump.heating.limits }
    : { kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', ...ids, service: 'HEATING_AND_COOLING', category: 'REVERSIBLE', ...unit,
      idleRatio,
      heating: { performance: heatPump.heating.performance, compressor: compressorOf(heatPump.compressor.kind, H.continuous),
        limits: heatPump.heating.limits },
      cooling: { performance: cooling.performance, nominalCoolingPowerW: cooling.nominalCoolingPowerW,
        compressor: compressorOf(heatPump.compressor.kind, C.continuous), limits: cooling.limits } };
  const refused = cooling === undefined ? assessAirToAirHeatPumpDeclaration(generator) : assessAirToAirCoolingDeclaration(generator);
  if (refused.length > 0) return { reasons: refused.map(error => ({ inputPath: compactPath(error.inputPath, cooling !== undefined),
    message: error.message })) };
  const airEmitter: DhSingleAirEmitterInput = { kind: 'SINGLE_NON_DUCTED_AIR', spatialClass: emitter.spatialClass,
    ceilingBand: emitter.ceilingBand,
    temporalControl: { status: H.temporalStatus.value, shutoff: emitter.temporalControl.shutoff },
    ...L.heatingEmitterFullShare.value, servedAreasM2: [...emitter.servedAreasM2] };
  const heatingSlots = cooling === undefined ? ['thc.generators.heating', 'dh.airToAirHeatPump']
    : ['thc.generators.heating.heating', 'thc.generators.cooling.heating', 'dh.airToAirHeatPump.heating'];
  const machineSlots = ['thc.generators.heating', ...(cooling === undefined ? [] : ['thc.generators.cooling']), 'dh.airToAirHeatPump'];
  const conventions: CompactAirToAirAuthored['conventions'] = [
    { outputPaths: machineSlots.map(path => `${path}.idleRatio`), election: H.idleRatio.election, anchors: H.idleRatio.anchors,
      authority: H.idleRatio.authority },
    { outputPaths: heatingSlots.map(path => `${path}.compressor.emitterTypology`), election: H.emitterTypology.election,
      anchors: H.emitterTypology.anchors, authority: H.emitterTypology.authority },
    ...(heatPump.compressor.kind === 'VARIABLE' ? [{ outputPaths: heatingSlots.map(path => `${path}.compressor.continuous`),
      election: H.continuous.election, anchors: H.continuous.anchors, authority: H.continuous.authority }] : []),
    { outputPaths: ['thc.emitter.temporalControl.status', 'dh.emitter.temporalControl.status'],
      election: H.temporalStatus.election, anchors: H.temporalStatus.anchors, authority: H.temporalStatus.authority },
    { outputPaths: Object.keys(L.heatingEmitterFullShare.value).flatMap(key => [`thc.emitter.${key}`, `dh.emitter.${key}`]),
      election: L.heatingEmitterFullShare.election, anchors: L.heatingEmitterFullShare.anchors,
      authority: L.heatingEmitterFullShare.authority }];
  if (cooling === undefined) return { authored: { generator, emitter: airEmitter, conventions } };
  const coolingSlots = ['thc.generators.heating.cooling', 'thc.generators.cooling.cooling', 'dh.airToAirHeatPump.cooling'];
  conventions.push(
    { outputPaths: coolingSlots.map(path => `${path}.compressor.emitterTypology`), election: C.emitterTypology.election,
      anchors: C.emitterTypology.anchors, authority: C.emitterTypology.authority },
    ...(heatPump.compressor.kind === 'VARIABLE' ? [{ outputPaths: coolingSlots.map(path => `${path}.compressor.continuous`),
      election: C.continuous.election, anchors: C.continuous.anchors, authority: C.continuous.authority }] : []),
    { outputPaths: ['thc.cooling.emitter.temporalControl.status'], election: C.temporalStatus.election,
      anchors: C.temporalStatus.anchors, authority: C.temporalStatus.authority },
    { outputPaths: ['thc.cooling.emitter.spatialClass'], election: C.spatialClass.election, anchors: C.spatialClass.anchors,
      authority: C.spatialClass.authority },
    { outputPaths: ['thc.cooling.distribution'], election: C.distribution.election, anchors: C.distribution.anchors,
      authority: C.distribution.authority },
    { outputPaths: Object.keys(L.coolingEmitterFullShare.value).map(key => `thc.cooling.emitter.${key}`),
      election: L.coolingEmitterFullShare.election, anchors: L.coolingEmitterFullShare.anchors,
      authority: L.coolingEmitterFullShare.authority },
    { outputPaths: ['thc.initialCheckpoint.state.cooling.effective', 'thc.initialCheckpoint.state.cooling.restartTarget'],
      election: L.coolingYearStart.election, anchors: L.coolingYearStart.anchors, authority: L.coolingYearStart.authority },
    { outputPaths: ['thc.initialCheckpoint.state.cooling.carry.remainingEnergy', 'thc.initialCheckpoint.state.cooling.undersizedHours'],
      election: L.coolingZeroCarry.election, anchors: L.coolingZeroCarry.anchors, authority: L.coolingZeroCarry.authority });
  const coolingEmitter: ThCSingleAirCoolingEmitterInput = { kind: 'SINGLE_NON_DUCTED_AIR_COOLING',
    spatialClass: C.spatialClass.value, ceilingBand: emitter.ceilingBand,
    temporalControl: { status: C.temporalStatus.value, shutoff: cooling.emitter.temporalControl.shutoff },
    ...L.coolingEmitterFullShare.value, servedAreasM2: [...emitter.servedAreasM2] };
  return { authored: { generator, emitter: airEmitter, conventions, cooled: {
    thc: { emitter: coolingEmitter, programming: { kind: cooling.programming.kind }, distribution: C.distribution.value },
    installedCooling: { kind: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING', systemId: owner.systemId, zoneId: owner.zoneId,
      groupId: owner.groupId, generatorId: owner.generatorId, generationId: owner.generationId,
      dependencies: { heating: 'SAME_AIR_TO_AIR_HEAT_PUMP', ventilation: 'NONE', recirculation: 'NONE',
        dehumidification: 'NONE', recoveredHeat: 'NONE' } },
    // ✅ Eq87 Aut_fr,pro = 0 in the first week (A 3164) and Eq845 θiifr_relance(h = 0) = 100 °C (A 19534); the zero
    // carry and count belong to the caller's hour-zero convention, as the heating and ECS carries do.
    checkpoint: { carry: { generatorId: owner.generatorId, generationId: owner.generationId,
      remainingEnergy: wattHours(L.coolingZeroCarry.value.remainingEnergy) },
    effective: { ...L.coolingYearStart.value.effective }, restartTarget: celsius(L.coolingYearStart.value.restartTarget),
    undersizedHours: L.coolingZeroCarry.value.undersizedHours } } } };
}
