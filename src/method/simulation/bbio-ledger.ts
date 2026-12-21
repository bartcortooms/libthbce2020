import type { EnvelopeRadiationDiagnostics } from './ledger/energy-ledger.js';
import { orientationKey } from '../core/solar/orientation-conventions.js';
import type { Building } from '../core/building/types.js';
import type { AttributedEnvelopeTransmissionComponent } from '../core/thermal-model/envelope-transmission-adapter.js';
import { getRawValue, wattHours } from '../utils/units.js';
import type {
  LedgerAttribution,
  LedgerComponent,
  LedgerEmitter,
  LedgerEntry,
  LedgerFlowKind,
} from './ledger/energy-ledger.js';
import {
  calculateBayTransmission,
  calculateLinearBridgeTransmission,
  calculateOpaqueTransmission,
} from '../core/thermal-model/envelope-transmission.js';

/**
 * Static per-element conductance shares used by the provenance ledger to
 * decompose group transmission flows. Only solarized buffers need the shares
 * rebuilt for each hour's projected conductances. Observation only.
 */
interface LedgerEnvelopeElement {
  id: string;
  component: LedgerComponent;
  bayIndex?: number;
  orientation?: string;
  conductanceWK: number;
}

interface LedgerGroupStatics {
  /** Eq. 210 bay-path terms (windows + IN_WINDOW VR boxes); sum = static Hges (Eq. 341). */
  bays: LedgerEnvelopeElement[];
  bayTotalWK: number;
  /** Eq. 295 opaque + Eqs. 304/307 bridge terms; sum = HTH feeding Eq. 339 Hgem. */
  opaque: LedgerEnvelopeElement[];
  opaqueTotalWK: number;
}

export interface LedgerHourValues {
  hour: number;
  groupId: string;
  heatingW: number;
  coolingW: number;
  lightingW: number;
  lightingAttribution: LedgerAttribution;
  solarAirW: number;
  solarSurfaceW: number;
  solarMassW: number;
  envelopeBoundaryW: number;
  envelopeRadiation: EnvelopeRadiationDiagnostics;
  internalConvectiveW: number;
  /**
   * PRODUCED surface-bound radiative limb: Eq. 347 bay limb (before the
   * Eq. 361 loss) + AMB-040 light-partition limb. Injected = this − bay loss.
   */
  internalSurfaceProducedW: number;
  /** Eq. 361 share of the bay limb re-emitted through the glazing before injection. */
  internalBayLossW: number;
  /**
   * AMB-040 share of the emitted system radiative power lost through the
   * bays, bayLossShare·φsys-rad (signed like the emission).
   */
  systemRadiativeBayLossW: number;
  internalMassW: number;
  ventilationLossW: number;
  transmissionLossW: number;
  surfaceMeanC: number;
  massMeanC: number;
  exteriorC: number;
  hgesWK: number;
  hgemWK: number;
  /** Fs2 + Ftvc (W) — φsl credited on the bay path through θes. */
  glazingReemissionW: number;
  hgesOverrideActive: boolean;
  storageW: number;
}

/** Per-run provenance. The hour is emitted only after all group balances close. */
export class BbioLedger {
  private statics = new Map<string, LedgerGroupStatics>();
  private readonly pending: LedgerHourValues[] = [];

  constructor(private readonly ledger: LedgerEmitter) {}

  record(values: LedgerHourValues): void {
    this.pending.push(values);
  }

  publishHour(): void {
    for (const values of this.pending) this.emitLedgerEntriesForGroup(values);
    this.pending.length = 0;
  }

  /**
   * Build the static envelope decomposition used by the provenance ledger.
   * Reuses the exact production Eq. 210/295/304 term calculators — the same
   * inputs the RC coefficients are assembled from — so per-element shares
   * sum to the group coefficients by construction. Observation only.
   */
  prepare(
    envelope: Building['envelope'],
    groupIds: Iterable<string>,
    componentsFor: (groupId: string) => readonly AttributedEnvelopeTransmissionComponent[],
  ): void {
    const statics = new Map<string, LedgerGroupStatics>();
    for (const groupId of groupIds) {
      const components = componentsFor(groupId);
      const bays: LedgerEnvelopeElement[] = [];
      const opaque: LedgerEnvelopeElement[] = [];
      let bayTotalWK = 0;
      let opaqueTotalWK = 0;
      for (const component of components) {
        if (component.kind === 'bay') {
          const conductanceWK = getRawValue(calculateBayTransmission(component));
          if (component.family === 'window') {
            const window = envelope.windows[component.bayIndex];
            if (window === undefined || window.id !== component.id || window.groupId !== groupId) {
              throw new Error(
                `Ledger statics: envelope.windows[${component.bayIndex}] does not match bay ${component.id} in group ${groupId}.`
              );
            }
            bays.push({
              id: component.id,
              component: component.family,
              bayIndex: component.bayIndex,
              orientation: orientationKey(window.orientation),
              conductanceWK,
            });
          } else {
            bays.push({ id: component.id, component: component.family, conductanceWK });
          }
          bayTotalWK += conductanceWK;
        } else if (component.kind === 'opaque') {
          const conductanceWK = getRawValue(calculateOpaqueTransmission(component));
          opaque.push({ id: component.id, component: component.family, conductanceWK });
          opaqueTotalWK += conductanceWK;
        } else {
          const conductanceWK = getRawValue(calculateLinearBridgeTransmission(component));
          opaque.push({ id: component.id, component: 'thermal-bridge', conductanceWK });
          opaqueTotalWK += conductanceWK;
        }
      }
      statics.set(groupId, { bays, bayTotalWK, opaque, opaqueTotalWK });
    }
    this.statics = statics;
  }

  /**
   * Emit the computed energy terms of one group-hour with their source
   * equations. Omit zeros except at the Eq. 344 boundary, where signed
   * components can cancel. Emission does not feed back into the calculation.
   */
  private emitLedgerEntriesForGroup(values: LedgerHourValues): void {
    const emit = this.ledger;
    const statics = this.statics.get(values.groupId);
    if (statics === undefined) {
      throw new Error(`Ledger statics missing for group ${values.groupId}.`);
    }
    const line = (
      kind: LedgerFlowKind,
      component: LedgerComponent,
      quantityW: number,
      citation: string,
      attribution: LedgerAttribution = 'direct',
      element?: Pick<LedgerEntry, 'componentId' | 'bayIndex' | 'orientation'>,
      envelopeRadiation?: EnvelopeRadiationDiagnostics
    ): void => {
      if (quantityW === 0 && envelopeRadiation === undefined) return;
      emit({
        hour: values.hour,
        subjectId: values.groupId,
        subjectType: 'group',
        kind,
        component,
        componentId: element?.componentId,
        ...(element?.bayIndex === undefined ? {} : { bayIndex: element.bayIndex }),
        orientation: element?.orientation,
        citation,
        attribution,
        quantity: wattHours(quantityW), // Each completed step lasts exactly one hour.
        ...(envelopeRadiation === undefined ? {} : { envelopeRadiation }),
      });
    };

    // Indicator lines (feed Bch/Bfr through Annexe II Eq. 126).
    line(
      'need-heating',
      'heating-system',
      values.heatingW,
      'Annexe III §5.21.3.11–12 Eqs. 365–368, §5.21.3.14 group matrix (REQ-015); §8.1.3.5 Eq. 808/809; Bch: Annexe II Eq. 126'
    );
    line(
      'need-cooling',
      'cooling-system',
      values.coolingW,
      'Annexe III §5.21.3.11–12 Eqs. 365–368, §5.21.3.14 group matrix (REQ-015); §8.1.3.5 Eq. 808/809; Bfr: Annexe II Eq. 126'
    );
    line(
      'lighting',
      'lighting',
      values.lightingW,
      'Annexe III §7.1.3.6.1 Eq. 787 and §7.1.3.6.2 C_ECL_GR; §7.1.3.7 recoverable lighting input (REQ-008/REQ-028); B_Ecl: §13.1.3.2',
      values.lightingAttribution
    );

    // Report produced solar and internal gains. A separate loss line
    // accounts for the Eq. 361 deduction before injection.
    line(
      'gain',
      'solar-gain-air',
      values.solarAirW,
      'Annexe III Eq. 346 air-node flux, solar share fsa·Fs1 + Fs3 (fractions Eqs. 349-352; REQ-005/REQ-018)'
    );
    line(
      'gain',
      'solar-gain-surface',
      values.solarSurfaceW,
      'Annexe III surface-node solar limb f_rld·(1−fsa)·Fs1 (fractions Eqs. 351-352; no Eq. 361 loss; REQ-005/REQ-018)'
    );
    line(
      'gain',
      'solar-gain-mass',
      values.solarMassW,
      'Annexe III Eq. 348 mass-node flux, solar share (fractions Eqs. 349-352; REQ-005/REQ-018)'
    );
    line(
      'gain',
      'solar-gain-opaque',
      values.envelopeBoundaryW,
      'Annexe III Eqs. 289/297/285/300/306/308/309/345 signed envelope forcing via Eq. 344 θem (REQ-032/REQ-036)',
      'direct',
      undefined,
      values.envelopeRadiation
    );
    line(
      'gain',
      'internal-gain-convective',
      values.internalConvectiveW,
      'Annexe III Eq. 346 air-node flux, φint_conv + φint,occ_conv (gains §4.1.3.6, REQ-007; lighting heat §7.1.3.7, REQ-008/REQ-028)'
    );
    // Produced surface-bound limb; the Eq. 361 bay re-emission that happens
    // before injection is the explicit pre-injection loss line below.
    line(
      'gain',
      'internal-gain-radiative-surface',
      values.internalSurfaceProducedW,
      'Annexe III surface-node internal radiative flux before the Eq. 361 loss: Eq. 347 bay limb + AMB-040 light-partition limb (gains §4.1.3.6, REQ-007/REQ-035)'
    );
    line(
      'gain',
      'internal-gain-radiative-mass',
      values.internalMassW,
      'Annexe III Eq. 348 mass-node flux, radiative share (gains §4.1.3.6, REQ-007)'
    );

    // Pre-injection loss: the share of the produced bay limb that never
    // reaches θs. Σ produced gains − this ≡ EnergyFlows.internalGains.
    line(
      'loss',
      'internal-gain-radiative-bay-loss',
      values.internalBayLossW,
      'Annexe III §5.21.3.11 Eq. 361 bay re-emission of the internal radiative bay limb, (1 − k)·φl,baies (REQ-035/AMB-040)'
    );

    // System emission loss: the share of φsys-rad the Eq. 372 frs does not
    // recover at θs (AMB-040 net reading). need-heating − need-cooling − this
    // ≡ the system power injected into the RC nodes.
    line(
      'loss',
      'system-radiative-bay-loss',
      values.systemRadiativeBayLossW,
      'Annexe III Eq. 372 φsys-rad share not recovered at θs: Hges/(his·Atparois)·φsys-rad, Eq. 361 deduction on the bay share (REQ-025/AMB-040)'
    );

    // Losses, exactly as the hour's accounting evaluated them (Cas 1 means).
    line(
      'loss',
      'ventilation',
      values.ventilationLossW,
      'Annexe III §5.21.3.5 Hgei air-change path, Hgei·(θi−θei,eq) (Eqs. 333-335; REQ-009 heat recovery; REQ-017/AMB-005 flow)'
    );

    // Bay (Hges) transmission path: Hges·(θs,moy − θes), decomposed as
    // Hges·(θs,moy − θe) minus the φsl = Fs2+Ftvc credit carried by θes.
    const surfaceDeltaK = values.surfaceMeanC - values.exteriorC;
    if (values.hgesWK !== 0) {
      if (values.hgesOverrideActive) {
        // Attribution boundary: under a current-hour Eq. 210/211 Uap
        // override the per-bay proportions are not observable here — one
        // honest aggregate line instead of a fake static split.
        line(
          'loss',
          'window',
          values.hgesWK * surfaceDeltaK,
          'Annexe III Eq. 210/211 current-hour Usp/Uap bay blend (REQ-024); Eq. 341 Hges',
          'aggregate'
        );
      } else {
        for (const bay of statics.bays) {
          line(
            'loss',
            bay.component,
            bay.conductanceWK * surfaceDeltaK,
            bay.component === 'vr-box'
              ? 'Annexe IV §3.2.5.1 Formula 15 Uc·Ac (IN_WINDOW VR box); Eq. 341 Hges'
              : 'Annexe III Eq. 210 bay term A·b_therm·Usp; Eq. 341 Hges',
            'direct',
            { componentId: bay.id, bayIndex: bay.bayIndex, orientation: bay.orientation }
          );
        }
      }
    }
      line(
        'loss',
        'glazing-reemission-credit',
        -values.glazingReemissionW,
        'Annexe III Eqs. 342/343 equivalent exterior temperature θes = θei + φsl/Hges, φsl = Fs2 + Ftvc'
      );

    // Opaque + bridge (Hgem) transmission path: Hgem·(θmq,moy − θe),
    // pro-rata to each element's Eq. 295 / Eqs. 304+307 HTH share (the
    // Eq. 339 HTH→Hgem amplification is a scalar on the sum — AMB-013).
    const massPathW = values.hgemWK * (values.massMeanC - values.exteriorC);
    if (massPathW !== 0 && statics.opaqueTotalWK !== 0) {
      for (const element of statics.opaque) {
        line(
          'loss',
          element.component,
          (element.conductanceWK / statics.opaqueTotalWK) * massPathW,
          element.component === 'thermal-bridge'
            ? 'Annexe III Eqs. 304/307 bridge term L·b_therm·ψ; Eq. 339 Hgem (AMB-013), pro-rata HTH share'
            : 'Annexe III Eq. 295 opaque term A·b_therm·U; Eq. 339 Hgem (AMB-013), pro-rata HTH share',
          'pro-rata',
          { componentId: element.id }
        );
      }
    }

    // Mass-node storage (state change, not a loss).
    line(
      'storage',
      'mass-storage',
      values.storageW,
      'Annexe III §5.21.3.11 Eq. 365 mass-node dynamics; Cmq·Δθmq/Δt (AMB-034 initial endpoint)'
    );

    // Record the signed remainder using the same terms as the first-law check.
    const residualW =
      values.solarAirW +
      values.solarSurfaceW +
      values.solarMassW +
      values.envelopeBoundaryW +
      values.internalConvectiveW +
      values.internalSurfaceProducedW +
      values.internalMassW +
      values.heatingW -
      values.internalBayLossW -
      values.systemRadiativeBayLossW -
      values.ventilationLossW -
      values.transmissionLossW -
      values.coolingW -
      values.storageW;
    line(
      'residual',
      'balance-residual',
      residualW,
      'First-law hourly closure residual (bounded by the scale-aware energy-balance tolerance)'
    );
  }
}
