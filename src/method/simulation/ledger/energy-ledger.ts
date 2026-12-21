/**
 * Hourly Bbio energy ledger. Each line identifies a heat-balance term or
 * need (Bch, Bfr, Becl) and its source equation. Recording a line has no
 * effect on the thermal calculation.
 *
 * ## Sign conventions
 *
 * All quantities are branded `WattHours` over one hourly timestep.
 *
 * - `need-heating`: positive = heat DELIVERED by the conventional system
 *   (Eq. 808/809 φch). Sums to Bch × SREF.
 * - `need-cooling`: positive = heat EXTRACTED by the conventional system
 *   (Eq. 808/809 φfr magnitude). Sums to Bfr × SREF.
 * - `lighting`: positive = electrical lighting consumption C_ECL
 *   (§7.1.3.6.2). Emitted from the same calculation as the recoverable
 *   lighting gain; sums to Becl × SREF when physical group area and SREF
 *   describe the same extent.
 * - `gain`: positive = heat PRODUCED for the group this hour, on the
 *   produced basis (see below), not the injected one.
 * - `loss`: positive = heat removed via the named path, as the engine
 *   accounts it (Cas 1 mean-temperature conductance flows). A negative
 *   `loss` line is a real accounted gain through that path (e.g. summer
 *   ventilation when θe > θi) — the sign is preserved, never clamped.
 *   One loss component is a PRE-INJECTION loss rather than a node path:
 *   `internal-gain-radiative-bay-loss` (Eq. 361), see below. Another is a
 *   SYSTEM-EMISSION loss: `system-radiative-bay-loss`, the AMB-040 share of
 *   the emitted radiative power that the Eq. 372 frs does not recover at θs
 *   (signed like the emission: positive when heating, negative when cooling).
 * - `storage`: positive = heat charged into the mass node (Cmq·Δθmq/Δt).
 * - `residual`: signed first-law closure residual of the hour,
 *   residual = Σgains + need-heating − Σlosses − need-cooling − storage.
 *   The residual is recorded separately and must fall within the
 *   scale-aware energy-balance tolerance.
 *
 * ## Produced versus injected gains
 *
 * Production covers zone internal sources allocated to the group and
 * solar Fs1 + Fs3 before the Eq. 346 and Eqs. 351–352 split. Injection
 * is the power reaching each RC node (φi/φs/φmq). Only the glazing share
 * of internal radiation incurs Eq. 361 bay loss (§5.21.3.11, AMB-040).
 * Solar gains enter in full (REQ-035/REQ-005).
 *
 * The ledger records produced gains and the signed pre-injection loss
 * on separate lines. Each group-hour must satisfy produced − loss = injected.
 * This check uses the routing calculation's own Eq. 361 loss. Opaque forcing
 * uses the same Eq. 344 input on both sides, so the first-law balance checks it.
 *
 * ## Reconciliation identities
 *
 * 1. Σ(need-heating) ≡ SimulationResults.annualTotals.heatingNeeds (Wh)
 * 2. Σ(need-cooling) ≡ SimulationResults.annualTotals.coolingNeeds (Wh)
 * 3. Σ(lighting)     ≡ LightingResult.annualEnergyTotal (Wh)
 * 4. Per (hour, subject): gains + need-heating − losses − need-cooling
 *    − storage − residual ≡ 0 (exact by construction, asserted).
 * 5. Bbio points recomputed from ledger sums ≡ BbioResult.totalBbio
 *    (Annexe II Eq. 126: α1·Bch + α2·Bfr + β·Becl).
 * 6. Driver lines ≡ EnergyFlows on the SAME basis: Σ gain lines ≡
 *    Σ EnergyFlows.solarGainsProduced / internalGainsProduced; Σ node-path
 *    loss and storage lines ≡ the injected-basis loss/storage flows.
 * 7. Per hour: Σ produced gain lines − Σ pre-injection loss lines ≡
 *    Σ EnergyFlows injected gains (the produced-versus-injected closure).
 * “≡” allows floating-point summation differences (RECONCILIATION_REL_TOL).
 *
 * ## Attribution boundaries
 *
 * - Bay ("window") transmission decomposes per bay from the static Eq. 210
 *   Usp terms ONLY while no current-hour Eq. 210/211 Uap override is active
 *   for the group. Under an active override the per-bay proportions are not
 *   observable at this level. One aggregate `window` line carries the
 *   whole Hges path (attribution: 'aggregate'), including any IN_WINDOW
 *   vr-box conductance (Annexe IV §3.2.5.1 Formula 15) that gets its own
 *   `vr-box` line in the non-override case.
 * - Opaque/bridge transmission decomposes pro-rata to each component's
 *   HTH share (Eq. 295 / Eqs. 304+307). The Eq. 339 series amplification
 *   HTH→Hgem is a scalar factor on the summed HTH, distributed pro-rata
 *   (attribution: 'pro-rata'); a per-component Hgem does not exist in the
 *   source equations.
 * - Internal gains are split per RC destination node (convective / surface
 *   / mass), not per emitting source (occupants vs equipment vs lighting
 *   heat) — the engine aggregates sources upstream of the observed boundary.
 *   The surface line is the produced bay + light-partition limb; the Eq. 361
 *   bay re-emission is the separate pre-injection loss line.
 * - Ventilation is one line (Hgei); the mechanical/infiltration/natural
 *   split inside the aggregated coefficient is not attributed here.
 */

import { WattHours, Watts, wattHours } from '../../utils/units.js';

/** What kind of accounting line this is (fixes the sign convention). */
export type LedgerFlowKind =
  | 'need-heating'
  | 'need-cooling'
  | 'lighting'
  | 'gain'
  | 'loss'
  | 'storage'
  | 'residual';

/** Physical/regulatory component a line is attributed to. */
export type LedgerComponent =
  // indicator lines
  | 'heating-system'
  | 'cooling-system'
  | 'lighting'
  // heat-balance driver lines: gains
  | 'solar-gain-air'
  | 'solar-gain-surface'
  | 'solar-gain-mass'
  | 'solar-gain-opaque'
  | 'internal-gain-convective'
  | 'internal-gain-radiative-surface'
  | 'internal-gain-radiative-mass'
  // pre-injection loss (produced − this = injected; invariant 7)
  | 'internal-gain-radiative-bay-loss'
  // system emission share lost through the bays (AMB-040 net frs, Eq. 372)
  | 'system-radiative-bay-loss'
  // heat-balance driver lines: losses
  | 'ventilation'
  | 'window'
  | 'wall'
  | 'roof'
  | 'floor'
  | 'vr-box'
  | 'thermal-bridge'
  | 'glazing-reemission-credit'
  // state / closure
  | 'mass-storage'
  | 'balance-residual';

/** How the quantity was attributed to the component. */
export type LedgerAttribution =
  /** The engine computed this exact quantity for this exact component. */
  | 'direct'
  /** Exact linear share of a summed conductance (Eq. 295/304/339 pro-rata). */
  | 'pro-rata'
  /** Component-level split not observable; aggregate over the category. */
  | 'aggregate';

/** Raw Eq. 345 component powers, diagnostic only; never extra ledger quantities. */
export interface EnvelopeRadiationDiagnostics {
  opaqueSolar: Watts;
  opaqueColdSky: Watts;
  bridgeSolar: Watts;
  bridgeColdSky: Watts;
}

export interface LedgerEntry {
  /** Simulation hour of year, 0–8759. */
  hour: number;
  /** Thermal group id, or a zone id for explicitly zone-scoped observations. */
  subjectId: string;
  subjectType: 'group' | 'zone';
  kind: LedgerFlowKind;
  component: LedgerComponent;
  /** Envelope element id when the line is a per-element split. */
  componentId?: string;
  /** Zero-based index in the authored envelope.windows for a per-window line, even when ids repeat. */
  bayIndex?: number;
  /** Orientation for per-bay lines (from the authored window). */
  orientation?: string;
  /** Fiche/equation citation, taken from the markers at the emit site. */
  citation: string;
  attribution: LedgerAttribution;
  /** Signed energy over the hour; see the sign conventions above. */
  quantity: WattHours;
  /** Only the Eq. 344 boundary line carries these non-additive raw powers. */
  envelopeRadiation?: EnvelopeRadiationDiagnostics;
}

/**
 * Emit hook. Optional everywhere it is threaded; callers use the
 * `emit?.(entry)`-style short-circuit so a disabled ledger costs nothing.
 */
export type LedgerEmitter = (entry: LedgerEntry) => void;

/**
 * Equality tolerance for reconciliation sums. Ledger sums replay the exact
 * addends the engine accumulated, but not necessarily in the same order, so
 * only last-bits floating-point noise is tolerated. Any genuine calculation
 * or accounting change moves totals by far more than this.
 */
export const RECONCILIATION_REL_TOL = 1e-9;

/** |a − b| ≤ tol·max(1, |a|, |b|) — relative with an absolute floor of tol. */
export function withinReconciliationTolerance(
  a: number,
  b: number,
  relTol: number = RECONCILIATION_REL_TOL
): boolean {
  return Math.abs(a - b) <= relTol * Math.max(1, Math.abs(a), Math.abs(b));
}

/**
 * Loss components that occur BEFORE injection into an RC node. They are
 * subtracted from produced gain lines to reach the injected basis and are
 * NOT node-path losses (they do not reconcile with EnergyFlows
 * ventilation/transmission losses).
 */
export const PRE_INJECTION_LOSS_COMPONENTS: ReadonlySet<LedgerComponent> = new Set<LedgerComponent>([
  'internal-gain-radiative-bay-loss',
]);

/** True for the pre-injection loss lines (see PRE_INJECTION_LOSS_COMPONENTS). */
export function isPreInjectionLossEntry(entry: LedgerEntry): boolean {
  return entry.kind === 'loss' && PRE_INJECTION_LOSS_COMPONENTS.has(entry.component);
}

/**
 * Loss components of the SYSTEM emission that never reach an RC node: the
 * AMB-040 share of φsys-rad lost through the bays (Eq. 372 frs read net of
 * the Eq. 361 deduction). need-heating − need-cooling − these ≡ the system
 * power injected into the nodes. Like the pre-injection gain loss, they are
 * NOT node-path losses (they do not reconcile with EnergyFlows
 * ventilation/transmission losses); they reconcile with
 * EnergyFlows.systemRadiativeBayLoss.
 */
export const SYSTEM_EMISSION_LOSS_COMPONENTS: ReadonlySet<LedgerComponent> = new Set<LedgerComponent>([
  'system-radiative-bay-loss',
]);

/** True for the system-emission loss lines (see SYSTEM_EMISSION_LOSS_COMPONENTS). */
export function isSystemEmissionLossEntry(entry: LedgerEntry): boolean {
  return entry.kind === 'loss' && SYSTEM_EMISSION_LOSS_COMPONENTS.has(entry.component);
}

/** Simple in-memory collector for ledger entries. */
export class LedgerCollector {
  readonly entries: LedgerEntry[] = [];

  /** Bound emitter suitable for SimulationConfig.ledger. */
  readonly emit: LedgerEmitter = (entry) => {
    this.entries.push(entry);
  };
}

/** Sum the quantities of entries matching a predicate (Wh). */
export function sumLedger(
  entries: readonly LedgerEntry[],
  predicate: (entry: LedgerEntry) => boolean
): WattHours {
  let total = 0;
  for (const entry of entries) {
    if (predicate(entry)) total += entry.quantity as number;
  }
  return wattHours(total);
}

/** Hours per month for the regulatory non-leap year (Jan..Dec). */
export const LEDGER_MONTH_HOURS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map(
  (days) => days * 24
);

/** Map an hour of year (0–8759) to a month index (0–11). */
export function monthOfHour(hour: number): number {
  if (!Number.isInteger(hour) || hour < 0 || hour >= 8760) {
    throw new Error(`Ledger hour must be an integer in [0, 8759]; got ${String(hour)}.`);
  }
  let remaining = hour;
  for (let month = 0; month < 12; month++) {
    if (remaining < LEDGER_MONTH_HOURS[month]) return month;
    remaining -= LEDGER_MONTH_HOURS[month];
  }
  return 11;
}

/** Raw monthly indicator energy for one ledger subject, in Wh. */
export interface LedgerMonthlyNeeds {
  heatingWh: number[];
  coolingWh: number[];
  lightingWh: number[];
}

/** Subject-preserving monthly indicator totals; no SREF normalization occurs here. */
export interface LedgerMonthlyNeedsBySubject {
  group: Map<string, LedgerMonthlyNeeds>;
  zone: Map<string, LedgerMonthlyNeeds>;
}

/**
 * Aggregate the three Bbio need observations by subject and calendar month.
 *
 * Raw Wh are deliberate: group/zone/building SREF belongs to the source
 * hierarchy used by the reporting consumer, not to the generic ledger.
 */
export function aggregateMonthlyNeedsBySubject(
  entries: readonly LedgerEntry[]
): LedgerMonthlyNeedsBySubject {
  const result: LedgerMonthlyNeedsBySubject = {
    group: new Map(),
    zone: new Map(),
  };

  for (const entry of entries) {
    const field =
      entry.kind === 'need-heating'
        ? 'heatingWh'
        : entry.kind === 'need-cooling'
          ? 'coolingWh'
          : entry.kind === 'lighting'
            ? 'lightingWh'
            : undefined;
    if (field === undefined) continue;

    const subjects = result[entry.subjectType];
    let needs = subjects.get(entry.subjectId);
    if (needs === undefined) {
      needs = {
        heatingWh: new Array(12).fill(0),
        coolingWh: new Array(12).fill(0),
        lightingWh: new Array(12).fill(0),
      };
      subjects.set(entry.subjectId, needs);
    }
    needs[field][monthOfHour(entry.hour)] += entry.quantity as number;
  }

  return result;
}

export interface LedgerAggregate {
  /** component → month(0-11) → Wh */
  byComponentMonth: Map<LedgerComponent, number[]>;
  /** component → annual Wh */
  byComponent: Map<LedgerComponent, number>;
  /** component → componentId → annual Wh (per-element splits only) */
  byComponentElement: Map<LedgerComponent, Map<string, number>>;
}

/** Aggregate entries per component × month and per element. */
export function aggregateLedger(entries: readonly LedgerEntry[]): LedgerAggregate {
  const byComponentMonth = new Map<LedgerComponent, number[]>();
  const byComponent = new Map<LedgerComponent, number>();
  const byComponentElement = new Map<LedgerComponent, Map<string, number>>();

  for (const entry of entries) {
    const month = monthOfHour(entry.hour);
    let months = byComponentMonth.get(entry.component);
    if (months === undefined) {
      months = new Array(12).fill(0);
      byComponentMonth.set(entry.component, months);
    }
    months[month] += entry.quantity as number;
    byComponent.set(
      entry.component,
      (byComponent.get(entry.component) ?? 0) + (entry.quantity as number)
    );
    if (entry.componentId !== undefined) {
      let elements = byComponentElement.get(entry.component);
      if (elements === undefined) {
        elements = new Map<string, number>();
        byComponentElement.set(entry.component, elements);
      }
      elements.set(
        entry.componentId,
        (elements.get(entry.componentId) ?? 0) + (entry.quantity as number)
      );
    }
  }

  return { byComponentMonth, byComponent, byComponentElement };
}

export interface HourClosureViolation {
  hour: number;
  subjectId: string;
  /** Wh left unexplained after gains/losses/needs/storage/residual. */
  closureWh: number;
}

export interface LedgerReconciliationReport {
  ok: boolean;
  /** Σ need-heating (Wh) vs the engine's accumulated total (Wh). */
  heating: { ledgerWh: number; engineWh: number; ok: boolean };
  cooling: { ledgerWh: number; engineWh: number; ok: boolean };
  /** Present only when lighting entries and/or an expected total exist. */
  lighting?: { ledgerWh: number; expectedWh: number; ok: boolean };
  /** Per-hour first-law closure (invariant 4). */
  closure: { checkedHours: number; violations: HourClosureViolation[] };
  /** Residual line statistics — the diagnostic "unattributed" quantity. */
  residual: { totalWh: number; maxAbsWh: number };
}

/**
 * Verify the reconciliation invariant against the engine's computed totals.
 *
 * @param entries       all collected ledger entries
 * @param engineHeatingWh engine annual heating needs (Wh)
 * @param engineCoolingWh engine annual cooling needs (Wh)
 * @param expectedLightingWh optional Becl total (Wh) to reconcile lighting
 */
export function reconcileLedger(
  entries: readonly LedgerEntry[],
  engineHeatingWh: number,
  engineCoolingWh: number,
  expectedLightingWh?: number
): LedgerReconciliationReport {
  const heatingWh = sumLedger(entries, (entry) => entry.kind === 'need-heating') as number;
  const coolingWh = sumLedger(entries, (entry) => entry.kind === 'need-cooling') as number;
  const lightingWh = sumLedger(entries, (entry) => entry.kind === 'lighting') as number;

  // Per (hour, subject) closure: gains + heating − losses − cooling − storage − residual = 0
  const closureByKey = new Map<string, { hour: number; subjectId: string; sum: number }>();
  let residualTotal = 0;
  let residualMaxAbs = 0;
  for (const entry of entries) {
    // C_ECL is already contained in the emitted internal-gain powers. It is
    // an indicator observation and must not enter the first-law sum again.
    if (entry.kind === 'lighting' || entry.subjectType !== 'group') continue;
    const key = `${entry.hour}\0${entry.subjectId}`;
    let bucket = closureByKey.get(key);
    if (bucket === undefined) {
      bucket = { hour: entry.hour, subjectId: entry.subjectId, sum: 0 };
      closureByKey.set(key, bucket);
    }
    const quantity = entry.quantity as number;
    switch (entry.kind) {
      case 'gain':
      case 'need-heating':
        bucket.sum += quantity;
        break;
      case 'loss':
      case 'need-cooling':
      case 'storage':
      case 'residual':
        bucket.sum -= quantity;
        break;
      default: {
        const exhaustive: never = entry.kind;
        throw new Error(`Unknown ledger flow kind: ${String(exhaustive)}`);
      }
    }
    if (entry.kind === 'residual') {
      residualTotal += quantity;
      if (Math.abs(quantity) > residualMaxAbs) residualMaxAbs = Math.abs(quantity);
    }
  }

  const violations: HourClosureViolation[] = [];
  for (const bucket of closureByKey.values()) {
    // The residual line is constructed as the exact remainder, so only
    // floating-point re-summation noise can survive here.
    if (Math.abs(bucket.sum) > 1e-6) {
      violations.push({ hour: bucket.hour, subjectId: bucket.subjectId, closureWh: bucket.sum });
    }
  }

  const heatingOk = withinReconciliationTolerance(heatingWh, engineHeatingWh);
  const coolingOk = withinReconciliationTolerance(coolingWh, engineCoolingWh);
  const lighting =
    expectedLightingWh === undefined
      ? undefined
      : {
          ledgerWh: lightingWh,
          expectedWh: expectedLightingWh,
          ok: withinReconciliationTolerance(lightingWh, expectedLightingWh),
        };

  return {
    ok: heatingOk && coolingOk && (lighting?.ok ?? true) && violations.length === 0,
    heating: { ledgerWh: heatingWh, engineWh: engineHeatingWh, ok: heatingOk },
    cooling: { ledgerWh: coolingWh, engineWh: engineCoolingWh, ok: coolingOk },
    lighting,
    closure: { checkedHours: closureByKey.size, violations },
    residual: { totalWh: residualTotal, maxAbsWh: residualMaxAbs },
  };
}
