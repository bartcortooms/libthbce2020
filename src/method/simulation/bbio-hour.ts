import type { NoiseZone, Orientation, Window } from '../core/building/types.js';

/** Complete, detached observation of one successful Th-B timestep. */
export interface BbioHour {
  /** UTC weather iteration, zero based. */
  readonly hour: number;
  /** Conventional legal day, one based, including day 366 at the year boundary. */
  readonly dayOfYear: number;
  /** Legal hour (0–23) used for schedules and setpoints. */
  readonly hourOfDay: number;
  readonly outdoorC: number;
  /** Each owner occurs once in calculation order (donors before receivers). */
  readonly groups: readonly BbioGroupHour[];
}

export interface BbioTemperatures {
  readonly airC: number;
  /** Fictive θs node used to reconstruct mean radiant temperature (Eqs. 369–370). */
  readonly surfaceC: number;
  readonly massC: number;
  readonly operativeC: number;
}

/** Actual pre-distribution terms from one bay in a selected Th-B hour. */
export interface BbioBayHour {
  /** Position in building.envelope.windows. Textual IDs may repeat. */
  readonly bayIndex: number;
  readonly bayId: string;
  /** Compass code or degrees clockwise from south. */
  readonly orientation: `${Orientation}` | number;
  readonly areaM2: number;
  /** Corrected incident totals at the bay, after masking and buffer effects. */
  readonly irradianceWm2: number;
  readonly illuminanceLux: number;
  /** Shortwave, inward re-emission and ventilated-gap gains, Eqs. 219–221. */
  readonly fs1W: number;
  readonly fs2W: number;
  readonly fs3W: number;
  /** Signed cold-sky contribution, Eq. 222. */
  readonly ftvcW: number;
  /** Eq. 210 or 211, excluding separately modelled roller boxes. */
  readonly transmissionWK: number;
  /** Present only for a movable protection. */
  readonly shade?: {
    readonly type: NonNullable<Window['pmType']>;
    readonly control: NonNullable<Window['gpmControl']>;
    /** PM1 share used in the solar calculation. */
    readonly rprot: number;
    /** Weight of the protected U value in the thermal calculation. */
    readonly uApShare: number;
    /** Effective PM2 fraction of the remaining light path, if declared. */
    readonly rprot2ForLight?: number;
  };
  /** Present only where the opening controller ran, including zero requests. */
  readonly opening?: {
    readonly noiseZone: NoiseZone;
    readonly cpr: number;
    readonly rouv: number;
    readonly maximumM2: number;
    readonly requestedM2: number;
    readonly actualM2: number;
  };
}

/**
 * The model and inputs follow the small thermal kernel's unit conventions.
 * For replay === 'kernel' the same thermal step can be inspected with
 * prepare(group.model).explain({ previousMassC: group.previousMassC }, group.inputs).
 * Use this hour's coefficients, which include ventilation and shading.
 * Replay solves the RC balance with the actual applied powers. It cannot
 * restart annual controls, humidity, or the seasonal authorization history.
 */
export interface BbioGroupHour {
  readonly groupId: string;
  readonly zoneId: string;
  /** Integration area. Regulatory reference surfaces are reported separately. */
  readonly areaM2: number;
  /** In envelope order, restricted to this group. */
  readonly bays: readonly BbioBayHour[];
  readonly occupied: boolean;
  readonly heatingAuthorized: boolean;
  readonly coolingAuthorized: boolean;
  readonly heatingSetpointC: number;
  readonly coolingSetpointC: number;
  /** Cas 1 mean operative temperature without heating or cooling. */
  readonly freeOperativeC: number;
  /** Zero-power sensor temperature θsd,0. Psd and ptop both equal 0.5 in Th-B. */
  readonly freeSensedC: number;
  /** Eq. 806 total slope a1. A 1 K change in sensor target requires this many W. */
  readonly demandSlopeWK: number;
  /** Eqs. 807–808 heating need before seasonal authorization, used by §4.6. */
  readonly heatingBeforeSeasonW: number;
  /** Eqs. 807–808 cooling need before seasonal authorization, as a positive magnitude. */
  readonly coolingBeforeSeasonW: number;
  /** Authorized thermal needs and actual lighting, positive in W. A step lasts one hour. */
  readonly heatingW: number;
  readonly coolingW: number;
  readonly lightingW: number;
  /** Eq. 365 predecessor, identical to start.massC. */
  readonly previousMassC: number;
  readonly start: BbioTemperatures;
  /** Cas 1, used for hourly losses and control. */
  readonly mean: BbioTemperatures;
  /** Cas 2, propagated to the next hour. */
  readonly end: BbioTemperatures;
  /** replayBbio(group) supports all three branches. prepare accepts the ordinary kernel only. */
  readonly replay: 'kernel' | 'signed' | 'isolated';
  readonly model: {
    readonly airOutsideWK: number;
    readonly surfaceOutsideWK: number;
    readonly massOutsideWK: number;
    readonly airSurfaceWK: number;
    readonly surfaceMassWK: number;
    readonly capacityJK: number;
  };
  /** Signed node injections relative to a single exterior temperature. */
  readonly inputs: {
    readonly outdoorC: number;
    readonly airW: number;
    readonly surfaceW: number;
    readonly massW: number;
  };
  readonly flows: BbioFlows;
}

/**
 * Positive losses leave the group, positive storage charges the mass.
 * The first law uses injected gains. Lighting is already in internal gains.
 * The entering-air correction and glazing re-emission are already reflected
 * in ventilation and transmission losses respectively.
 */
export interface BbioFlows {
  readonly internalProducedW: number;
  readonly internalBayLossW: number;
  readonly internalInjectedW: number;
  readonly internalAirW: number;
  readonly internalSurfaceW: number;
  readonly internalMassW: number;
  /** Fs1 + Fs3 plus the signed opaque/bridge boundary on both bases. */
  readonly solarProducedW: number;
  readonly solarInjectedW: number;
  /** Bay gains only. The Eq. 344 boundary is shown separately. */
  readonly solarAirW: number;
  readonly solarSurfaceW: number;
  readonly solarMassW: number;
  /** Eq. 344 mass forcing includes opaque/bridge solar and cold-sky exchange. */
  readonly envelopeBoundaryW: number;
  /** Signed system contributions to each node, negative for cooling. */
  readonly systemAirW: number;
  readonly systemSurfaceW: number;
  readonly systemMassW: number;
  readonly systemRadiativeBayLossW: number;
  /** Fs2 + Ftvc. */
  readonly glazingReemissionW: number;
  /** Hgei × (equivalent inlet temperature − outside temperature). */
  readonly enteringAirCorrectionW: number;
  readonly transmissionLossW: number;
  readonly ventilationLossW: number;
  readonly storageW: number;
  /** Injected gains + heating − cooling − losses − storage. */
  readonly residualW: number;
}
