/**
 * Signed heat account of one Th-D hour. It reads the settled operands and
 * temperatures of that hour, and nothing here feeds back into the solver.
 *
 * Σ gain − Σ loss − Σ storage = residual, in Wh over one hour.
 *
 * - `gain`: positive = heat produced for the group.
 * - `loss`: positive = heat leaving by the named path, at the Cas 1 mean
 *   temperatures. A negative loss is heat entering that way. The two
 *   `*-radiative-bay-loss` lines and `system-radiative-bay-loss` are shares of a
 *   gain that the glazing takes before it reaches a node (Eqs. 361 and 372).
 * - `storage`: positive = the mass warms.
 *
 * Losses come from the solved temperatures and gains from the produced powers,
 * so a source that is missing here or in the solver shows up in the residual.
 */
import type { Building } from '../../core/building/types.js';
import type { InternalGainDistribution } from '../../core/internal-gains/types.js';
import type { RoutedInternalGains } from '../../core/internal-gains/internal-gain-routing.js';
import type { AttributedEnvelopeTransmissionComponent } from '../../core/thermal-model/envelope-transmission-adapter.js';
import type { DhSingleEmitterHeatingStepResult } from '../../core/thermal-model/dh-heating-emission.js';
import { COOLED_FLOOR_CONVECTIVE_SHARE } from '../../core/generation/ground-cooling.js';
import type { HeatTransferCoefficients } from '../../core/types.js';
import { orientationKey } from '../../core/solar/orientation-conventions.js';
import { VENTILATION_CONSTANTS } from '../../core/ventilation/types.js';
import { InterfaceValidator } from '../../validation/interface-validator.js';
import { type JoulesPerKelvin, type Kelvin, type WattsPerKelvin, kelvinToCelsius, wattHours } from '../../utils/units.js';
import type { SolarGainResult } from '../module-integrator.js';
import type { LedgerAttribution, LedgerEntry } from './energy-ledger.js';
import { envelopeShares } from './envelope-shares.js';

export type ComfortLedgerComponent =
  // gains by node, as in Th-B
  | 'solar-gain-air' | 'solar-gain-surface' | 'solar-gain-mass'
  | 'internal-gain-convective' | 'internal-gain-radiative-surface' | 'internal-gain-radiative-mass'
  // sunlight absorbed by the envelope, and its exchange with the cold sky
  | 'window-absorbed-solar' | 'opaque-absorbed-solar' | 'bridge-absorbed-solar'
  | 'window-cold-sky' | 'opaque-cold-sky' | 'bridge-cold-sky'
  // equipment
  | 'heating-system' | 'hot-water-recovery' | 'generator-recovery' | 'heating-network-recovery' | 'ceiling-fan'
  // a floor cooled with the ground, and the cold pipes that lead to it
  | 'ground-cooling' | 'ground-cooling-pipes'
  // shares of radiant gains taken by the glazing before they reach a node
  | 'internal-gain-radiative-bay-loss' | 'recovery-radiative-bay-loss' | 'system-radiative-bay-loss'
  // air, by the path through which it enters
  | 'mechanical-supply' | 'air-inlets' | 'infiltration' | 'window-airing' | 'other-groups'
  // transmission
  | 'window' | 'wall' | 'roof' | 'floor' | 'vr-box' | 'thermal-bridge'
  // state and closure
  | 'mass-storage' | 'sequential-mass-storage' | 'annual-mass-storage' | 'balance-residual';

/** One signed line. The fields it shares with a Th-B line have the same meaning. */
export interface ComfortLedgerEntry extends Omit<LedgerEntry, 'kind' | 'component' | 'envelopeRadiation'> {
  calculation: 'dh';
  kind: 'gain' | 'loss' | 'storage' | 'residual';
  component: ComfortLedgerComponent;
}

/** Hours are chosen before they are calculated, so the others prepare nothing. */
export interface ComfortLedgerRecording {
  readonly selects: (hour: number) => boolean;
  readonly emit: (entry: ComfortLedgerEntry) => void;
}

export type ComfortAirPath = 'mechanical-supply' | 'air-inlets' | 'infiltration' | 'window-airing' | 'other-groups';

interface Heat {
  readonly convective: number;
  readonly radiative: number;
}

/** Operands the thermal step consumed and its result does not repeat. */
export interface ComfortHeatSources {
  readonly previousMass: Kelvin;
  readonly inlets: readonly {
    readonly path: ComfortAirPath;
    readonly massFlowKgPerS: number;
    readonly air: { readonly temperature: number; readonly humidityRatio: number };
  }[];
  readonly hotWater: Heat;
  /** Heat that cold pipes to a floor cooled with the ground took out in the preceding hour, 0 or negative. */
  readonly coldPipes: Heat;
  readonly generator: Heat | undefined;
  readonly heatingNetwork: Heat | undefined;
  readonly fanW: number | undefined;
}

interface ComfortLedgerHour {
  readonly hour: number;
  readonly outdoorC: number;
  readonly envelope: Building['envelope'];
  /** This hour's terms, projected when the group adjoins a solarized buffer. */
  readonly components: readonly AttributedEnvelopeTransmissionComponent[];
  readonly dailyCapacity: JoulesPerKelvin;
  readonly Hgmqs: WattsPerKelvin;
  readonly forcing: {
    readonly solar: SolarGainResult;
    readonly internal: InternalGainDistribution;
    readonly routed: RoutedInternalGains;
    /** The same routing for a unit source of recovered radiant heat. */
    readonly recoveryRouting: RoutedInternalGains;
    readonly Hgem: WattsPerKelvin;
    readonly eq339Coupling?: HeatTransferCoefficients['eq339Coupling'];
  };
  readonly heating: DhSingleEmitterHeatingStepResult;
  readonly sources: ComfortHeatSources;
}

const airPaths: readonly (readonly [ComfortAirPath, string])[] = [
  ['mechanical-supply', 'Annexe III §5.21.3.5 Eqs. 333–335 for the supplied air of §6.3'],
  ['air-inlets', 'Annexe III §5.21.3.5 Eqs. 333–335 for the outdoor air inlets of §5.6'],
  ['infiltration', 'Annexe III §5.21.3.5 Eqs. 333–335 for the envelope leakage of §5.6'],
  ['window-airing', 'Annexe III §5.21.3.5 Eqs. 333–335 for the opened windows of §5.13.3.3 Eqs. 255–256'],
  ['other-groups', 'Annexe III §5.21.3.5 Eqs. 333–335 for the air of other groups, through the Hall of §5.5.3.2 (Eqs. 130 and 174)'],
];

export function comfortLedgerHour(input: ComfortLedgerHour): ComfortLedgerEntry[] {
  const { hour, outdoorC, forcing, heating, sources } = input;
  const { solar, internal, routed, recoveryRouting, Hgem, eq339Coupling } = forcing;
  const { thermal, heatingPower } = heating;
  const { bays } = solar;
  if (bays === undefined) throw new Error(`The Th-D ledger requires the window terms of hour ${hour}.`);
  const airC = kelvinToCelsius(thermal.meanTemperatures.air);
  const surfaceDeltaK = kelvinToCelsius(thermal.meanTemperatures.resolution) - outdoorC;
  const massMeanC = (kelvinToCelsius(sources.previousMass) + kelvinToCelsius(thermal.finalState.mass)) / 2;

  const entries: ComfortLedgerEntry[] = [];
  let residualW = 0;
  const line = (kind: ComfortLedgerEntry['kind'], component: ComfortLedgerComponent, powerW: number, citation: string,
    attribution: LedgerAttribution = 'direct', element?: Pick<LedgerEntry, 'componentId' | 'bayIndex' | 'orientation'>): void => {
    if (powerW === 0 && kind !== 'residual') return;
    if (kind !== 'residual') residualW += kind === 'gain' ? powerW : -powerW;
    entries.push({ calculation: 'dh', hour, subjectId: thermal.groupId, subjectType: 'group', kind, component,
      ...element, citation, attribution, quantity: wattHours(powerW) }); // A step lasts exactly one hour.
  };

  line('gain', 'solar-gain-air', solar.direct, 'Annexe III Eq. 346, solar share fsa·Fs1 + Fs3');
  line('gain', 'solar-gain-surface', solar.diffuseShortwave, 'Annexe III Eqs. 351–352, solar share at the surface node');
  line('gain', 'solar-gain-mass', solar.diffuseLongwave, 'Annexe III Eq. 348, solar share at the mass node');
  line('gain', 'internal-gain-convective', internal.convective, 'Annexe III Eq. 346, §4.1.3.6 occupants and appliances, §7.1.3.7 lighting');
  line('gain', 'internal-gain-radiative-surface', routed.rawBayRadiativePower + routed.lightPartitionRadiativePower,
    'Annexe III Eq. 347 before the Eq. 361 loss (AMB-040)');
  line('gain', 'internal-gain-radiative-mass', routed.massRadiativePower, 'Annexe III Eqs. 348 and 350');
  line('loss', 'internal-gain-radiative-bay-loss', routed.bayLossRadiativePower, 'Annexe III §5.21.3.11 Eq. 361 (AMB-040)');

  // §11.1: heat lost by equipment in the preceding hour, produced here before the Eq. 361 loss.
  let recoveredRadiantW = 0;
  const recovery = (component: ComfortLedgerComponent, heat: Heat | undefined, citation: string): void => {
    if (heat === undefined) return;
    recoveredRadiantW += heat.radiative;
    line('gain', component, heat.convective + heat.radiative, citation);
  };
  recovery('hot-water-recovery', sources.hotWater, 'Annexe III §11.1 Eqs. 2357 and 2364–2365, §9.7 Eq. 1732, from the preceding hour');
  recovery('generator-recovery', sources.generator, 'Annexe III §11.1.3.2 Eqs. 2362 and 2364–2365, from the preceding hour');
  recovery('heating-network-recovery', sources.heatingNetwork, 'Annexe III §11.1.3.1 Eqs. 2356, 2358 and 2364–2365, from the preceding hour');
  const cold = sources.coldPipes, removedW = heating.groundCooling?.removedWh ?? 0;
  recoveredRadiantW += cold.radiative;
  line('loss', 'ground-cooling-pipes', -(cold.convective + cold.radiative), 'Annexe III §8.31.3.5.1 Eq. 1632 and §11.1 Eqs. 2364–2365, from the preceding hour');
  line('loss', 'ground-cooling', removedW, 'Annexe III §8.31.3.3.3 Eq. 1612');
  line('loss', 'recovery-radiative-bay-loss', recoveredRadiantW * recoveryRouting.bayLossRadiativePower,
    'Annexe III §5.21.3.11 Eq. 361 (AMB-040), all recovered radiant heat');
  line('gain', 'ceiling-fan', sources.fanW ?? 0, 'Annexe III §11.1 Eqs. 2355 and 2364–2365, from the preceding hour');
  line('gain', 'heating-system', heatingPower, 'Annexe III §8.1.3.4–5 Eqs. 806–808');
  line('loss', 'system-radiative-bay-loss',
    (heatingPower * (1 - heating.emitter.convectiveFraction) - removedW * (1 - COOLED_FLOOR_CONVECTIVE_SHARE)) * thermal.behaviorLine.bayLossShare, 'Annexe III Eq. 372 (AMB-040)');

  for (const [path, citation] of airPaths) {
    let lossW = 0;
    for (const { path: entered, massFlowKgPerS, air } of sources.inlets) {
      if (entered !== path) continue;
      lossW += massFlowKgPerS * (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT +
        VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * air.humidityRatio) * (airC - air.temperature);
    }
    line('loss', path, lossW, citation);
  }

  // Eq. 342 carries Fs2 + Ftvc on the window path. These are this hour's terms, shutters included.
  for (const bay of bays) {
    const element = { componentId: bay.bayId, bayIndex: bay.bayIndex,
      orientation: orientationKey(input.envelope.windows[bay.bayIndex].orientation) };
    line('loss', 'window', bay.transmissionWK * surfaceDeltaK, 'Annexe III Eqs. 210–211, Eq. 341 Hges', 'direct', element);
    line('gain', 'window-absorbed-solar', bay.fs2W, 'Annexe III Eq. 220 Fs2, Eqs. 342–343', 'direct', element);
    line('loss', 'window-cold-sky', -bay.ftvcW, 'Annexe III Eq. 222 Ftvc, Eqs. 342–343', 'direct', element);
  }
  const shares = envelopeShares(input.envelope, thermal.groupId, input.components);
  for (const box of shares.bays) {
    if (box.component !== 'vr-box') continue; // The windows are above, with their shutters.
    line('loss', 'vr-box', box.conductanceWK * surfaceDeltaK, 'Annexe IV §3.2.5.1 Formula 15, Annexe III Eq. 341 Hges',
      'direct', { componentId: box.id });
  }
  const massPathW = Hgem * (massMeanC - outdoorC);
  for (const element of shares.opaque) {
    line('loss', element.component, massPathW * element.conductanceWK / shares.opaqueTotalWK,
      element.component === 'thermal-bridge' ? 'Annexe III Eqs. 304 and 307, share of Eq. 339 Hgem (AMB-013)'
        : 'Annexe III Eq. 295, share of Eq. 339 Hgem (AMB-013)', 'pro-rata', { componentId: element.id });
  }
  // Eq. 344 scales the whole of Eq. 345, and the solver only has its sums over the elements.
  const toMass = InterfaceValidator.opaqueSourceMultiplier({ Hgem, Hgmqs: input.Hgmqs, eq339Coupling }, 'Th-D ledger Eq. 344');
  line('gain', 'opaque-absorbed-solar', solar.opaqueSolar * toMass, 'Annexe III Eq. 289 through Eqs. 344–345', 'aggregate');
  line('gain', 'bridge-absorbed-solar', solar.bridgeSolar * toMass, 'Annexe III Eqs. 300 and 308 through Eqs. 344–345', 'aggregate');
  line('loss', 'opaque-cold-sky', -solar.opaqueColdSky * toMass, 'Annexe III Eqs. 285 and 297 through Eqs. 344–345', 'aggregate');
  line('loss', 'bridge-cold-sky', -solar.bridgeColdSky * toMass, 'Annexe III Eqs. 306 and 309 through Eqs. 344–345', 'aggregate');

  line('storage', 'mass-storage', input.dailyCapacity * (thermal.finalState.mass - sources.previousMass) / 3600,
    'Annexe III §5.21.3.11 Eq. 365, Cmq·Δθmq/Δt');
  // The slower masses give the daily node the flow they do not keep.
  line('storage', 'sequential-mass-storage', -thermal.sequential.heatFlow, 'Annexe III §5.21.3.10 Eqs. 354–356');
  line('storage', 'annual-mass-storage', -thermal.annual.heatFlow, 'Annexe III §5.21.3.10 Eqs. 358–360');
  line('residual', 'balance-residual', residualW, 'Gains minus losses minus storage');
  return entries;
}
