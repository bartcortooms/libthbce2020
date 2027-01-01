/** REQ-027: bounded manual DH bay geometry and exterior transport. */
import type { UsageWithBlinds } from '../solar/gpm-families.js';
import { type Building, type NoiseZone, type Window, type ProtectedPmAirPassageClass, Orientation } from '../building/types.js';
import { hasSummer, isHome } from '../internal-gains/use-scenarios.js';
import { HOURS_PER_YEAR, scenarioTime } from '../calendar/conventional-calendar.js';
import { SimulationMode } from '../modes/types.js';
import { orientationToRepositoryAzimuth } from '../solar/orientation-conventions.js';
import { isSupportedShutter, isSupportedVenetian, isSecondProtectionKnown } from '../solar/shutter-support.js';
import { CVENT_LOCAL_WIND_CORRECTION, figure34UsageParameters } from '../solar/gpm-constants.js';
import { type Kelvin, type MetersPerSecond, type SquareMeters, type CubicMetersPerHour,
  type KilogramsPerCubicMeter, celsius, kelvinToCelsius, squareMeters, cubicMetersPerHour } from '../../utils/units.js';
import { createNaturalOpeningExternalAirState } from './air-state.js';
import { automaticBayOpening, type AutomaticWindow } from './automatic-bay-opening.js';
import { requireBayOpeningFraction } from './bay-opening-fraction.js';
import { resolveBayOpeningNoiseExposure } from './bay-noise-exposure.js';
import { computeSors, computeSurventilationFlow, THETA_EI_SEUIL_BAS_C } from './bay-opening.js';
import { validateProtectedPmAirPassageDeclaration, parseProtectedPmAirPassageClass, requireRprotFraction } from './pm-air-passage.js';
import { resolveOpeningStackHeight } from './opening-stack-height.js';
import { bufferWindowsOf, type OpeningHypotheses } from './opening-hypotheses.js';
import { resolveSurventilationTraversant } from './surventilation-traversance.js';
import { createDhBayOpeningInitialState, computeDhBayOpeningControl, computeThCBayOpeningControl,
  type DhBayOpeningState, type DhBayOpeningControlResult, type DhBayOpeningProtection, type WindowHypotheses } from './dh-bay-opening-control.js';

export type DhBayOpeningsDeclaration = 'NONE' | {
  readonly kind: 'MANUAL_UNPROTECTED' | 'MANUAL_WITH_PM1';
  readonly groupId: string;
  readonly bayIds: readonly string[];
  /**
   * Authored Rouv_theta_op_man predecessor at endHour0, not physical area.
   * If supplied, requires exactly one finite [0,1] ratio per selected bay.
   * Omission preserves unresolved memory; no starting ratio is inferred.
   */
  readonly initialTemperatureOnlyRatios?: readonly {
    readonly bayId: string;
    readonly ratio: number;
  }[];
  /** Eq256: this family has no hygienic window-aeration system. */
  readonly hygienicWindowAeration: 'NONE';
};
/** Actual solar/GPM result for the same physical bay and hour. */
export interface DhBayOpeningPm1Closure {
  readonly endHour: number;
  readonly groupId: string;
  readonly bay: Window;
  readonly rprot: number;
}
export interface DhBayOpeningHourInput {
  readonly groupId: string;
  readonly endHour: number;
  readonly previousOperative: { readonly endHour: number; readonly temperature: Kelvin };
  readonly previousAir: { readonly endHour: number; readonly temperature: Kelvin };
  readonly outdoorTemperature: Kelvin;
  /** Actual weather wind; the group helper applies source Cvent=.9 once. */
  readonly windSpeed: MetersPerSecond;
  readonly legalHour: number;
  readonly occupied: boolean;
  readonly isHeatingSeasonWithoutCooling: boolean;
  /** The season for the settings of an automatic control. Needed where a window has its own. */
  readonly controlSeason?: Exclude<keyof AutomaticWindow, 'id'>;
  readonly occupiedCoolingSetpoint: Kelvin;
  readonly rawComfortLimit: Kelvin;
  readonly adaptiveComfortPeriod: boolean;
  /** Exactly one actual same-hour record per protected openable bay. */
  readonly pm1Closures?: readonly DhBayOpeningPm1Closure[];
}
/** AMB-077: whether a cooled group is in its own cooling season (Aut_fr,pro), not whether its equipment may run. */
export type ThCBayOpeningHourInput = Omit<DhBayOpeningHourInput, 'rawComfortLimit' | 'adaptiveComfortPeriod'> & {
  readonly inCoolingSeason: boolean;
};
export interface DhBayOpeningExchange {
  readonly groupId: string;
  readonly endHour: number;
  readonly totalOpeningArea: SquareMeters;
  readonly sors: SquareMeters;
  readonly volumeFlow: CubicMetersPerHour;
  /** Independent exterior inlet; never a pressure-balance component. */
  readonly massFlowKgPerS: number;
  readonly externalDensity: KilogramsPerCubicMeter;
  readonly bays: readonly DhBayOpeningControlResult[];
  /** Those among them that open towards an unheated space. They are no glazed bay of the envelope. */
  readonly bayIdsToUnheatedSpaces: readonly string[];
  readonly states: readonly DhBayOpeningState[];
}
export interface DhBayOpeningGroup {
  readonly groupId: string;
  readonly initialMemory: {
    readonly provenance: 'unresolved-initial-memory' | 'caller-authored-initial-memory';
    readonly states: readonly DhBayOpeningState[];
  };
  /** Original Window identities; records must come from the actual solar pass. */
  readonly protectedBays: readonly Window[];
  /** Prove zero first-hour exchange without advancing or solving controller memory. */
  zeroFlowStartup(outdoorTemperature: Kelvin): DhBayOpeningExchange;
  advance(input: DhBayOpeningHourInput): DhBayOpeningExchange;
}
interface PreparedBay {
  readonly bayId: string;
  /** Absent for a window to an unheated space, which has no protection here. */
  readonly bay?: Window;
  readonly protection: 'NONE' | { readonly kind: 'MANUAL_PM1'; readonly pmClass: ProtectedPmAirPassageClass };
  readonly maximumOpeningArea: SquareMeters;
  /** Absent for a flat window without a direction. */
  readonly azimuthDeg: number | undefined;
  readonly tiltDeg: number;
  readonly noiseZone: NoiseZone;
}
function physicalCelsius(temperature: Kelvin, context: string) {
  if (!Number.isFinite(temperature)) throw new Error(`${context} requires finite Kelvin temperature.`);
  return celsius(kelvinToCelsius(temperature));
}

/**
 * Validate every authored opening before any interval can advance. A Window's
 * operation label/fraction does not establish manual management; only the
 * explicit owned declaration does. Fixed manual shutters may coexist.
 */
export function prepareDhBayOpenings(building: Building, declaration: DhBayOpeningsDeclaration, hypotheses?: WindowHypotheses & OpeningHypotheses,
  automatic: readonly (string | AutomaticWindow)[] = []): DhBayOpeningGroup | undefined {
  return prepareResidentialBayOpenings(building, declaration, SimulationMode.TH_D, undefined, false, hypotheses, hypotheses, automatic);
}

/** REQ-060: physical/controller predecessor is caller-owned, never a selected start ratio. */
export function prepareThCBayOpenings(building: Building, declaration: DhBayOpeningsDeclaration,
  previous: { readonly endHour: number; readonly states: readonly DhBayOpeningState[] }, hypotheses?: WindowHypotheses & OpeningHypotheses, automatic?: readonly (string | AutomaticWindow)[]) {
  if (declaration !== 'NONE' && 'initialTemperatureOnlyRatios' in declaration) {
    throw new Error('Th-C bay memory belongs only to the explicit checkpoint, not a second initial-ratio declaration.');
  }
  const actualCooled = building.zones[0]?.isCooled;
  if (building.zones.length !== 1 || typeof actualCooled !== 'boolean') {
    throw new Error('Th-C bay openings require one actual zone with explicit Boolean isCooled.');
  }
  const prepared = prepareResidentialBayOpenings(building, declaration, SimulationMode.TH_C, previous, actualCooled, hypotheses, hypotheses, automatic);
  return prepared === undefined ? undefined : { protectedBays: prepared.protectedBays,
    advance: (input: ThCBayOpeningHourInput) => prepared.advance(input) };
}

/** The season whose settings a control has (AMB-584): that of heating also holds where cooling is allowed too. */
export const controlSeasonOf = ({ heatingAuthorized, coolingAuthorized }: { readonly heatingAuthorized: boolean; readonly coolingAuthorized: boolean }) =>
  heatingAuthorized ? 'heatingSeason' as const : coolingAuthorized ? 'coolingSeason' as const : 'betweenSeasons' as const;

type ResidentialOpeningHour = DhBayOpeningHourInput | ThCBayOpeningHourInput;
function requireThCCoolingSeason(input: ResidentialOpeningHour, actualCooled: boolean): boolean {
  if (!('inCoolingSeason' in input) || typeof input.inCoolingSeason !== 'boolean') {
    throw new Error('Th-C bay openings require an explicit same-hour inCoolingSeason Boolean.');
  }
  if (!actualCooled && input.inCoolingSeason) {
    throw new Error('Uncooled Th-C bay openings cannot be in a cooling season.');
  }
  return input.inCoolingSeason;
}
/** A group whose only windows that open give on an unheated space has a declaration without bays. */
const noOwnBays = (groupId: string): Exclude<DhBayOpeningsDeclaration, 'NONE'> => ({ kind: 'MANUAL_UNPROTECTED', groupId, bayIds: [], hygienicWindowAeration: 'NONE' });

/** Eqs. 246 and 247 for the windows with an automatic control, each with a memory of its own. They start the year shut. */
function automaticWindows(windows: readonly (string | AutomaticWindow)[], usage: UsageWithBlinds, everybodyInHeatingSeason: boolean) {
  const ratios = new Map(windows.map(window => [typeof window === 'string' ? window : window.id, 0])), withSettings = new Map(windows.flatMap(window => typeof window === 'string' ? [] : [[window.id, window]]));
  const { pocc } = figure34UsageParameters(usage);
  return (bay: PreparedBay, input: ResidentialOpeningHour, control: DhBayOpeningControlResult): DhBayOpeningControlResult => {
    const previousRatio = ratios.get(bay.bayId);
    if (previousRatio === undefined) return control;
    const own = withSettings.get(bay.bayId);
    if (own && !input.controlSeason) throw new Error('A window with settings of its own needs the season of the hour.');
    const { ratio, opening } = automaticBayOpening({ ...(own && input.controlSeason && { settings: own[input.controlSeason] }), previousRatio, reachableShare: everybodyInHeatingSeason && input.isHeatingSeasonWithoutCooling ? 1 : pocc, occupied: input.occupied, isHeatingSeasonWithoutCooling: input.isHeatingSeasonWithoutCooling,
      operativeC: kelvinToCelsius(input.previousOperative.temperature), outdoorC: kelvinToCelsius(input.outdoorTemperature),
      occupiedCoolingSetpointC: kelvinToCelsius(input.occupiedCoolingSetpoint), byHand: control.requestedRatioInterval.lower });
    ratios.set(bay.bayId, ratio);
    const area = squareMeters(opening * bay.maximumOpeningArea);
    return Object.freeze({ ...control, openingArea: squareMeters(Math.min(area, control.effectiveMaximumOpeningArea)),
      requestedRatioInterval: Object.freeze({ lower: opening, upper: opening }), requestedAreaInterval: Object.freeze({ lower: area, upper: area }) });
  };
}

function prepareResidentialBayOpenings(building: Building, authored: DhBayOpeningsDeclaration,
  mode: SimulationMode.TH_C | SimulationMode.TH_D,
  previous: { readonly endHour: number; readonly states: readonly DhBayOpeningState[] } | undefined,
  actualCooled: boolean, hypotheses?: WindowHypotheses, openings?: OpeningHypotheses, automatic: readonly (string | AutomaticWindow)[] = []) {
  if (building.zones.length !== 1 ||
      !(isHome(building.zones[0].usage) || hasSummer(building.zones[0].usage)) ||
      building.zones[0].groups.length !== 1) throw new Error('DH bay openings require one identified group of a home, an office or teaching.');
  const zone = building.zones[0];
  const group = zone.groups[0];
  const groupId = group.id, bufferWindows = bufferWindowsOf(group, openings);
  const declaration = authored === 'NONE' && bufferWindows.length ? noOwnBays(groupId) : authored;
  const ids = new Set<string>();
  const objects = new Set();
  const positiveBays = building.envelope.windows.filter(bay => {
    if (typeof bay.id !== 'string' || !bay.id.trim() || ids.has(bay.id) || objects.has(bay) || bay.groupId !== groupId) {
      throw new Error(`DH opening bay '${bay.id}' requires unique identity and owning group '${groupId}'.`);
    }
    ids.add(bay.id); objects.add(bay);
    // ✅ REQ101/§5.13.1: a group-to-buffer bay is not a direct outdoor opening.
    // Complete actual interface ownership is authored on the building, not inferred from optics.
    if (building.solarizedBuffers?.some(buffer => buffer.interfaceIds.includes(bay.id))) return false;
    if (bay.type === 'door') return false; // §5.13.1: access doors never contribute.
    return requireBayOpeningFraction(bay.aouvMaxFraction, `DH bay '${bay.id}'`) > 0;
  });
  if (authored === 'NONE' && positiveBays.length !== 0) throw new Error('DH bayOpenings NONE requires explicitly fixed bays.');
  if (declaration === 'NONE') {
    if (mode === SimulationMode.TH_C && (!previous || previous.states.length !== 0)) throw new Error('Fixed Th-C bays require an explicit empty opening checkpoint.');
    return undefined;
  }
  if (!declaration || (declaration.kind !== 'MANUAL_UNPROTECTED' && declaration.kind !== 'MANUAL_WITH_PM1') || declaration.groupId !== groupId ||
      declaration.hygienicWindowAeration !== 'NONE' || !Array.isArray(declaration.bayIds) || (declaration.bayIds.length === 0 && !bufferWindows.length)) {
    throw new Error('DH bay openings require an owned manual declaration and explicit hygienicWindowAeration NONE.');
  }
  const selected = new Set(declaration.bayIds);
  if (selected.size !== declaration.bayIds.length || selected.size !== positiveBays.length ||
      positiveBays.some(bay => !selected.has(bay.id))) {
    throw new Error('DH manual bayIds must match the complete unique set of positive opening fractions.');
  }
  const authoredRatios = new Map<string, number>();
  if (declaration.initialTemperatureOnlyRatios !== undefined) {
    const records = declaration.initialTemperatureOnlyRatios;
    if (!Array.isArray(records) || records.length !== selected.size) {
      throw new Error('DH initial temperature-only ratios must cover exactly all selected bays.');
    }
    for (const record of records) {
      if (!record || !selected.has(record.bayId) || authoredRatios.has(record.bayId)) {
        throw new Error('DH initial temperature-only ratios require unique selected bay IDs.');
      }
      if (!Number.isFinite(record.ratio) || record.ratio < 0 || record.ratio > 1) {
        throw new Error(`DH opening '${record.bayId}' initial temperature-only ratio must be finite within [0,1].`);
      }
      authoredRatios.set(record.bayId, record.ratio);
    }
  }
  const noise = resolveBayOpeningNoiseExposure(building);
  const bays: PreparedBay[] = positiveBays.map(bay => {
    const context = `DH opening bay '${bay.id}'`;
    if (!isSecondProtectionKnown(bay) || bay.nonSolarizedBuffer !== undefined ||
        bay.baySolar?.exposure !== 'EXTERIOR_AIR' || (bay.type !== undefined && bay.type !== 'window')) {
      throw new Error(`${context} requires an exterior glazed bay and an explicit PM2, or none.`);
    }
    validateProtectedPmAirPassageDeclaration(bay, context);
    let protection: PreparedBay['protection'] = 'NONE';
    if (bay.pmType !== undefined) {
      // REQ-024: actual mode-owned Venetian products; no cross-mode fallback.
      const factors = mode === SimulationMode.TH_C ? 'manualVenetianOpticsThC' as const : 'manualVenetianOpticsThD' as const;
      if (declaration.kind !== 'MANUAL_WITH_PM1' || !(isSupportedShutter(bay) || isSupportedVenetian(bay, building, factors))) {
        throw new Error(bay.pmType === 'store_venitien'
          ? `${context} requires a Venetian blind with a complete control and the factors declared for this calculation.`
          : `${context} requires a completely declared volet or roller blind as PM1.`);
      }
      protection = Object.freeze({ kind: 'MANUAL_PM1',
        pmClass: parseProtectedPmAirPassageClass(bay.pmAirPassageClass, context) });
    }
    if (!Number.isFinite(bay.area) || bay.area <= 0 || !Number.isFinite(bay.inclination) ||
        bay.inclination < 0 || bay.inclination > 180) throw new Error(`${context} requires positive finite area and inclination within0..180°.`);
    const noiseZone = noise.get(bay);
    if (noiseZone === undefined) throw new Error(`${context} has no authored noise exposure.`);
    if (bay.orientation === Orientation.HORIZONTAL && bay.inclination !== 0) {
      throw new Error(`${context} horizontal orientation requires horizontal inclination.`);
    }
    return Object.freeze({ bayId: bay.id, bay, protection,
      maximumOpeningArea: squareMeters(bay.area * requireBayOpeningFraction(bay.aouvMaxFraction, context)),
      azimuthDeg: bay.orientation === Orientation.HORIZONTAL ? undefined : orientationToRepositoryAzimuth(bay.orientation),
      tiltDeg: bay.inclination, noiseZone });
  });
  const protectedBays = Object.freeze(bays.flatMap(({ protection, bay }) => protection !== 'NONE' && bay ? [bay] : []));
  for (const { id, area, aouvMaxFraction, orientation, inclination, noiseZone } of bufferWindows) {
    if (ids.has(id)) throw new Error(`DH opening bay '${id}' is a window of the envelope and one to an unheated space.`);
    bays.push(Object.freeze({ bayId: id, protection: 'NONE' as const, maximumOpeningArea: squareMeters(area * aouvMaxFraction),
      azimuthDeg: orientation === Orientation.HORIZONTAL ? undefined : orientationToRepositoryAzimuth(orientation), tiltDeg: inclination, noiseZone }));
  }
  if (declaration.kind === 'MANUAL_WITH_PM1' && protectedBays.length === 0) {
    throw new Error('DH MANUAL_WITH_PM1 requires at least one protected openable bay.');
  }
  const httf = resolveOpeningStackHeight(zone.usage, group, openings), { limitInSectorBefore, roofWindowsInSectors } = openings ?? {};
  const traversant = resolveSurventilationTraversant(zone.usage, group);
  let states = Object.freeze(bays.map(bay => createDhBayOpeningInitialState({ groupId, bayId: bay.bayId,
    // A window to an unheated space starts shut where the others have a start.
    initialTemperatureOnlyRatio: authoredRatios.get(bay.bayId) ?? (bay.bay || declaration.initialTemperatureOnlyRatios === undefined ? undefined : 0) })));
  if (mode === SimulationMode.TH_C) {
    if (!previous || !Number.isSafeInteger(previous.endHour) || previous.endHour < 0 || previous.endHour >= HOURS_PER_YEAR ||
        !Array.isArray(previous.states)) {
      throw new Error('Th-C opening requires complete explicit predecessor states.');
    }
    // The declared start of the year has the windows of the envelope. The others start shut.
    const checkpoint = previous.endHour > 0 ? previous : { ...previous, states: [...previous.states,
      ...bufferWindows.filter(({ id }) => !previous.states.some(state => state.bayId === id)).map(({ id }) => ({ groupId, bayId: id, endHour: 0, interval: { lower: 0, upper: 0 } }))] };
    if (checkpoint.states.length !== bays.length) throw new Error('Th-C opening requires complete explicit predecessor states.');
    states = Object.freeze(bays.map(bay => {
      const matches = checkpoint.states.filter(state => state.bayId === bay.bayId);
      const entry = matches[0];
      if (matches.length !== 1 || entry.groupId !== groupId || entry.endHour !== checkpoint.endHour ||
          !entry.interval || !Number.isFinite(entry.interval.lower) || entry.interval.lower < 0 || entry.interval.upper > 1 ||
          entry.interval.lower !== entry.interval.upper) throw new Error(`Th-C bay '${bay.bayId}' requires its own exact predecessor ratio.`);
      return Object.freeze({ ...entry, interval: Object.freeze({ ...entry.interval }) });
    }));
  }
  const byControl = automaticWindows(automatic, zone.usage as UsageWithBlinds, hypotheses?.heatingSeason === true);
  const initialMemory = Object.freeze({
    provenance: declaration.initialTemperatureOnlyRatios === undefined
      ? 'unresolved-initial-memory' as const : 'caller-authored-initial-memory' as const,
    states,
  });
  const bayIdsToUnheatedSpaces = Object.freeze(bufferWindows.map(({ id }) => id));
  let lastEndHour = previous === undefined ? 0 : previous.endHour;
  const exchange = (endHour: number, outdoorTemperature: Kelvin, controls: readonly DhBayOpeningControlResult[],
    nextStates: readonly DhBayOpeningState[], volume: number, area: number, sors: number): DhBayOpeningExchange => {
    // ✅ Eq255, not Eq131 moist density or the CTA20°C convention. Eq256's
    // aeration branch is structurally absent under the explicit declaration.
    const external = createNaturalOpeningExternalAirState(physicalCelsius(outdoorTemperature, 'DH opening exterior'));
    const massFlow = volume / 3600 * external.density;
    if (!Number.isFinite(massFlow) || massFlow < 0) throw new Error('DH opening mass flow is not finite nonnegative kg/s.');
    return Object.freeze({ groupId: groupId, endHour, totalOpeningArea: squareMeters(area), sors: squareMeters(sors),
      volumeFlow: cubicMetersPerHour(volume), massFlowKgPerS: massFlow, externalDensity: external.density,
      bays: Object.freeze([...controls]), bayIdsToUnheatedSpaces, states: Object.freeze([...nextStates]) });
  };
  return Object.freeze({
    groupId: groupId, protectedBays, initialMemory,
    zeroFlowStartup(outdoorTemperature: Kelvin): DhBayOpeningExchange {
      if (lastEndHour !== 0) {
        throw new Error('DH opening startup requires unadvanced history.');
      }
      const exteriorC = physicalCelsius(outdoorTemperature, 'DH opening zero-flow startup');
      const firstLegalHour = scenarioTime(0).hourOfDay;
      // REQ-027: Figure61/Eq241 makes Mod_ext=0 at/below10°C for every
      // stationary temperature. Alternatively, AMB-042 night carry preserves
      // authored zero memory, so Eq240 gives zero without overriding Mod_ext.
      const firstHourCarriesMemory = firstLegalHour <= 7 || firstLegalHour >= 23;
      const knownClosed = firstHourCarriesMemory && states.every(state => state.interval.upper === 0);
      if (exteriorC > THETA_EI_SEUIL_BAS_C && !knownClosed) {
        throw new Error('Unsupported DH opening startup: zero first-hour airflow requires exterior temperature at or below10°C ' +
          'or explicitly authored zero temperature-only memory for every bay at the first legal night hour. ' +
          'Warm nonzero or unresolved memory requires an opening-coupled stationary solver.');
      }
      // Physical area/flow are proved zero; no missing latent ratio is chosen.
      return exchange(1, outdoorTemperature, [], states, 0, 0, 0);
    },
    advance(input: ResidentialOpeningHour): DhBayOpeningExchange {
      if (!input || input.groupId !== groupId || !Number.isSafeInteger(input.endHour) ||
          input.endHour !== lastEndHour + 1 || input.endHour < 1 || input.endHour > HOURS_PER_YEAR ||
          input.previousAir?.endHour !== input.endHour - 1) {
        throw new Error(`DH opening group '${groupId}' requires next contiguous endHour ${lastEndHour + 1} and its raw-air predecessor.`);
      }
      const inCoolingSeason = mode === SimulationMode.TH_C
        ? requireThCCoolingSeason(input, actualCooled) : false;
      const exteriorC = physicalCelsius(input.outdoorTemperature, 'DH opening exterior');
      const airC = physicalCelsius(input.previousAir.temperature, 'DH opening previous raw air');
      if (!Number.isFinite(input.windSpeed) || input.windSpeed < 0) throw new Error('DH opening wind must be finite nonnegative m/s.');
      // Validate the complete same-hour collection before invoking any bay.
      // Textual IDs alone cannot authenticate another Window's GPM result.
      const closures = new Map<Window, number>();
      if (input.pm1Closures === undefined) {
        if (protectedBays.length !== 0) throw new Error('DH protected openings require explicit same-hour PM1 closures.');
      } else {
        if (!Array.isArray(input.pm1Closures) || input.pm1Closures.length !== protectedBays.length) {
          throw new Error('DH PM1 closures must cover exactly the protected openable bays.');
        }
        for (const record of input.pm1Closures) {
          if (!record || record.groupId !== groupId || record.endHour !== input.endHour ||
              !protectedBays.includes(record.bay) || closures.has(record.bay)) {
            throw new Error('DH PM1 closure requires unique actual bay identity, owning group and same endHour.');
          }
          closures.set(record.bay, requireRprotFraction(record.rprot, `DH opening bay '${record.bay.id}' PM1 closure`));
        }
      }
      const controls = bays.map((bay, index) => {
        let protection: DhBayOpeningProtection = 'NONE';
        if (bay.protection !== 'NONE') {
          const rprot = bay.bay && closures.get(bay.bay);
          if (rprot === undefined) throw new Error(`DH opening bay '${bay.bayId}' has no PM1 closure.`);
          protection = { kind: 'MANUAL_PM1', groupId, bayId: bay.bayId, endHour: input.endHour,
            rprot, pmClass: bay.protection.pmClass };
        }
        const common = {
          usage: zone.usage as UsageWithBlinds, protection,
          groupId: groupId, bayId: bay.bayId, endHour: input.endHour, previous: states[index],
          previousOperative: input.previousOperative, legalHour: input.legalHour, occupied: input.occupied,
          isHeatingSeasonWithoutCooling: input.isHeatingSeasonWithoutCooling,
          occupiedCoolingSetpoint: input.occupiedCoolingSetpoint,
          outdoorTemperature: input.outdoorTemperature, noiseZone: bay.noiseZone, maximumOpeningArea: bay.maximumOpeningArea, hypotheses,
        };
        if (mode === SimulationMode.TH_C) {
          const control = byControl(bay, input, computeThCBayOpeningControl({ ...common, mode }));
          if (!actualCooled || !inCoolingSeason) return control;
          // 🔧 AMB-077 / REQ-089. Use §5.13.1 seasonal scope for Th-C despite the
          // whole-mode wording of Annexe II §2.2.1.3. In the cooling season of a
          // cooled group, close bays before aggregation while preserving the Figure 62
          // successor. The seasonal Cpr/GPM, Hges, Fs and pressure calculations stay separate.
          return Object.freeze({ ...control, openingArea: squareMeters(0), multiplier: 0,
            requestedRatioInterval: Object.freeze({ lower: 0, upper: 0 }),
            requestedAreaInterval: Object.freeze({ lower: squareMeters(0), upper: squareMeters(0) }) });
        }
        if (!('rawComfortLimit' in input) || input.rawComfortLimit === undefined) throw new Error('Th-D opening requires its actual raw comfort limit.');
        return byControl(bay, input, computeDhBayOpeningControl({ ...common, mode, rawComfortLimit: input.rawComfortLimit, adaptiveComfortPeriod: input.adaptiveComfortPeriod }));
      });
      const openings = controls.map((control, index) => ({ azimuthDeg: bays[index].azimuthDeg,
        tiltDeg: bays[index].tiltDeg, areaM2: control.openingArea }));
      const area = openings.reduce((sum, opening) => sum + opening.areaM2, 0);
      // AMB-031. Group Sors for facades with inclination ≥ 60°, and roof windows by our hypothesis alone (AMB-622).
      const sors = computeSors(openings, limitInSectorBefore, roofWindowsInSectors);
      // ✅ Eq254 has the absolute raw-air/exterior difference; this is not a
      // repair of a negative flow. MI traversance is source Table43, not data.
      const volume = computeSurventilationFlow(area, sors, CVENT_LOCAL_WIND_CORRECTION * input.windSpeed,
        httf, Math.abs(exteriorC - airC), traversant);
      const nextStates = Object.freeze(controls.map(control => control.state));
      const result = exchange(input.endHour, input.outdoorTemperature, controls, nextStates, volume, area, sors);
      // Atomic ownership: no first bay can advance if a later bay/flow refuses.
      states = nextStates;
      lastEndHour = input.endHour;
      return result;
    },
  });
}
