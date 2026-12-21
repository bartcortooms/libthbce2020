/** Convert the authored building envelope into exact RC transmission inputs. */

import type { Building, Envelope, Floor, Roof, VRBox, Wall, Window } from '../building/types.js';
import { resolveNonSolarizedBufferBay, type NonSolarizedBufferBayBoundary } from '../building/non-solarized-buffer-bay.js';
import { validateMixedGroundWallBoundary } from '../building/mixed-ground-wall.js';
import { VRBoxConfiguration } from '../building/types.js';
import type {
  BayTransmissionComponent,
  LinearBridgeTransmissionComponent,
  OpaqueTransmissionComponent,
  ThermalReductionFactor,
} from './envelope-transmission.js';
import {
  declaredBayUValue,
  declaredOpaqueUValue,
  thermalReductionFactor,
  uValueAtInclination,
} from './envelope-transmission.js';
import { resolvedAtticBFactorValue } from '../building/attic-b-factor.js';
import { resolveDeclaredEffectiveOpaqueBoundary } from '../solar/opaque-surface-solar.js';
import { getRawValue } from '../../utils/units.js';
import { CalculationMode } from '../../utils/constants.js';

/**
 * Annexe III §5.17.3.4 `U_k,β` from the component's declared `U_k`.
 *
 * The declared class `Incl_k` follows the component kind — a `Wall` is
 * declared vertical (1), a `Roof` horizontal with upward flux (2), a `Floor`
 * horizontal with downward flux (3) — and β is the authored inclination
 * (`Floor` carries none: it is the 180° face of its class). At the canonical
 * inclination this is the identity, so the declared value enters Eq. 295
 * unchanged. Eq. 297 (opaque cold-sky flux) consumes the same `U_k,β`, so
 * every consumer must take it from here. REQ-038.
 */
export type OpaqueSurfaceKind = 'Wall' | 'Roof' | 'Floor';

/** A `Floor` carries no inclination field: it is the 180° face of `Incl_k = 3`. */
const FLOOR_INCLINATION_DEGREES = 180;

type InWindowBoxTransmission = BayTransmissionComponent & { family: 'vr-box' };

/**
 * Keep the authored family beside each term and actual β for the Eq. 287 recap.
 * Families can share IDs. Distinct bays can also share an ID (AMB-023), so their
 * index is taken before filtering by group, including on hourly buffer projections.
 */
export type AttributedEnvelopeTransmissionComponent =
  | (OpaqueTransmissionComponent & {
      family: 'wall' | 'floor' | 'roof' | 'vr-box';
      inclinationDegrees: number;
    })
  | (BayTransmissionComponent & { family: 'window'; bayIndex: number })
  | InWindowBoxTransmission
  | LinearBridgeTransmissionComponent;

export function opaqueUValueAtRealInclination(
  surface: Wall | Roof | Floor,
  kind: OpaqueSurfaceKind
): number {
  const context = `${kind} ${surface.id}`;
  switch (kind) {
    case 'Wall':
      validateMixedGroundWallBoundary(surface as Wall);
      return uValueAtInclination(
        getRawValue(surface.uValue),
        1,
        getRawValue((surface as Wall).inclination),
        context
      );
    case 'Roof':
      return uValueAtInclination(
        getRawValue(surface.uValue),
        2,
        getRawValue((surface as Roof).inclination),
        context
      );
    case 'Floor':
      return uValueAtInclination(
        getRawValue(surface.uValue),
        3,
        FLOOR_INCLINATION_DEGREES,
        context
      );
  }
}

function resolveSurfaceBTherm(
  id: string,
  componentKind: string,
  isBufferAdjacent: boolean,
  declaredFactor: number | undefined
): ThermalReductionFactor {
  if (isBufferAdjacent) {
    if (declaredFactor === undefined) {
      throw new Error(
        `${componentKind} ${id} is buffer-adjacent but has no explicit bFactor. ` +
          'Annexe III requires the source-defined b_therm; it cannot default to 1.'
      );
    }
    return thermalReductionFactor(declaredFactor, `${componentKind} ${id}`);
  }

  if (declaredFactor !== undefined && declaredFactor !== 1) {
    throw new Error(
      `${componentKind} ${id} is classified as exterior but declares bFactor=${declaredFactor}. ` +
        'Mark the component as buffer-adjacent or use the exterior b_therm=1 path.'
    );
  }
  return thermalReductionFactor(1, `${componentKind} ${id} exterior path`);
}

export function resolveWallBTherm(wall: Wall): ThermalReductionFactor {
  validateMixedGroundWallBoundary(wall);
  const declared = resolveDeclaredEffectiveOpaqueBoundary({
    declaredEffectiveBoundary: wall.declaredEffectiveBoundary,
    opaqueSolar: wall.opaqueSolar,
    bFactor: wall.bFactor,
    context: `Wall ${wall.id}`,
  });
  if (declared !== undefined) {
    return thermalReductionFactor(declared.bTherm, `Wall ${wall.id} declared effective boundary`);
  }
  return resolveSurfaceBTherm(
    wall.id,
    'Wall',
    wall.isInterior === true || wall.bufferSpaceId !== undefined,
    wall.bFactor
  );
}

export function resolveFloorBTherm(floor: Floor): ThermalReductionFactor {
  // REQ-038 / Annexe IV §4.3.1.2.4: this composite Ue already contains
  // the complete ground/void exchange. A second buffer would count it twice.
  if (floor.type === 'MIXED_GROUND_UNHEATED_SPACE') {
    if (floor.bFactor !== 1 || floor.bufferSpaceId !== undefined || floor.declaredEffectiveBoundary !== undefined) {
      throw new Error(`Mixed ground floor ${floor.id} requires bFactor=1 without another buffer or declared-effective boundary.`);
    }
    return thermalReductionFactor(1, `Mixed ground floor ${floor.id}`);
  }
  const declared = resolveDeclaredEffectiveOpaqueBoundary({
    declaredEffectiveBoundary: floor.declaredEffectiveBoundary,
    opaqueSolar: undefined,
    bFactor: floor.bFactor,
    context: `Floor ${floor.id}`,
  });
  if (declared !== undefined) {
    return thermalReductionFactor(declared.bTherm, `Floor ${floor.id} declared effective boundary`);
  }
  return resolveSurfaceBTherm(
    floor.id,
    'Floor',
    floor.type === 'UNHEATED_SPACE' || floor.bufferSpaceId !== undefined,
    floor.bFactor
  );
}

export function resolveRoofBTherm(
  roof: Roof,
  buildingId?: string
): ThermalReductionFactor {
  const declared = resolveDeclaredEffectiveOpaqueBoundary({
    declaredEffectiveBoundary: roof.declaredEffectiveBoundary,
    opaqueSolar: roof.opaqueSolar,
    bFactor: roof.bFactor,
    atticBFactor: roof.atticBFactor,
    context: `Roof ${roof.id}`,
  });
  if (declared !== undefined) {
    return thermalReductionFactor(declared.bTherm, `Roof ${roof.id} declared effective boundary`);
  }
  if (roof.underAttic === true) {
    if (roof.bFactor !== undefined) {
      throw new Error(
        `Roof ${roof.id} is under an attic and declares numeric bFactor=${roof.bFactor}. ` +
          'Use the resolved token returned by selectAtticBFactor or calculateAtticBFactorFromLosses; direct numeric assignment is not accepted.'
      );
    }
    if (buildingId === undefined || buildingId.trim().length === 0) {
      throw new Error(`Roof ${roof.id} is under an attic but its owning building id was not provided.`);
    }
    return thermalReductionFactor(
      resolvedAtticBFactorValue(
        roof.atticBFactor,
        { buildingId, atticId: roof.id },
        `Roof ${roof.id}`
      ),
      `Roof ${roof.id}`
    );
  }
  if (roof.atticBFactor !== undefined) {
    throw new Error(
      `Roof ${roof.id} is not marked underAttic but carries a resolved attic b-factor token.`
    );
  }
  return resolveSurfaceBTherm(
    roof.id,
    'Roof',
    roof.bufferSpaceId !== undefined,
    roof.bFactor
  );
}

export function resolveWindowBTherm(window: Window): ThermalReductionFactor {
  const buffer = resolveNonSolarizedBufferBay(window);
  if (buffer !== undefined) return thermalReductionFactor(buffer.bTherm, `Bay ${window.id} non-solarized buffer`);
  return resolveSurfaceBTherm(window.id, 'Bay', window.buffered === true, window.bFactor);
}

/**
 * REQ-022/024/028: one pure complete static-buffer boundary validation for
 * both ordinary hourly producers and shared-zone admission. It advances no
 * controller or physical state and cannot prove the caller's loss inventory.
 */
export function resolveNonSolarizedBufferBays(
  building: Building,
  mode: CalculationMode,
  ownsSolarizedInterface: (id: string) => boolean
): ReadonlyMap<Window, NonSolarizedBufferBayBoundary> {
  const resolved = new Map<Window, NonSolarizedBufferBayBoundary>();
  const owners = new Map<string, Window>();
  for (const window of building.envelope.windows) {
    if (ownsSolarizedInterface(window.id)) {
      if (window.nonSolarizedBuffer !== undefined) throw new Error(`Bay '${window.id}' cannot own both solarized and non-solarized buffer methods.`);
      continue;
    }
    const boundary = resolveNonSolarizedBufferBay(window);
    if (boundary === undefined) {
      if (window.buffered === true) {
        throw new Error(`Bay '${window.id}': active buffer behavior requires a complete nonSolarizedBuffer declaration, not buffered/bFactor alone.`);
      }
      continue;
    }
    if (mode !== CalculationMode.TH_B) throw new Error(`Bay '${window.id}': non-solarized buffer integration is implemented only for Th-B.`);
    if (building.solarizedBuffers?.some(buffer => buffer.id === boundary.bufferId)) {
      throw new Error(`Buffer '${boundary.bufferId}' cannot own both solarized and non-solarized buffer methods.`);
    }
    const owner = owners.get(boundary.bufferId);
    if (owner !== undefined) {
      for (const field of ['heatedToBufferTransmission', 'bufferToExteriorTransmission', 'airFromHeatedVolume', 'airFromExterior'] as const) {
        if (owner.nonSolarizedBuffer!.losses[field] !== window.nonSolarizedBuffer!.losses[field]) {
          throw new Error(`Buffer '${boundary.bufferId}': bays '${owner.id}' and '${window.id}' must share the same complete ${field}.`);
        }
      }
    }
    owners.set(boundary.bufferId, window);
    resolved.set(window, boundary);
  }
  // Only bays adjoining a buffer require a check of the shared reduction factor b.
  if (owners.size === 0) return resolved;
  // Eq.111 assigns one thermal reduction to the same buffer. Existing
  // opaque carriers retain b/ownership, not their original H/Q operands;
  // check the available consistency without reconstructing a loss balance.
  const checkOpaqueBoundary = (id: string, bufferId: string | undefined, resolve: () => number): void => {
    if (bufferId === undefined) return;
    const bay = owners.get(bufferId);
    if (bay === undefined) return;
    const boundary = resolved.get(bay)!;
    const opaqueB = resolve();
    // Equivalent ratio evaluations may differ by a few binary64 roundings.
    // This relative arithmetic allowance is not a physical b tolerance;
    // it neither changes the supplied values nor admits a positive/zero gap.
    const roundoff = 4 * Number.EPSILON * Math.max(Math.abs(opaqueB), Math.abs(boundary.bTherm));
    if (Math.abs(opaqueB - boundary.bTherm) > roundoff) {
      throw new Error(`Buffer '${bufferId}': opaque boundary '${id}' and bay '${bay.id}' must share the same thermal reduction.`);
    }
  };
  for (const wall of building.envelope.walls) checkOpaqueBoundary(wall.id, wall.bufferSpaceId, () => resolveWallBTherm(wall));
  for (const floor of building.envelope.floors) checkOpaqueBoundary(floor.id, floor.bufferSpaceId, () => resolveFloorBTherm(floor));
  for (const roof of building.envelope.roofs) checkOpaqueBoundary(roof.id, roof.bufferSpaceId, () => resolveRoofBTherm(roof, building.id));
  if (building.envelope.vrBoxes !== undefined) {
    for (const box of building.envelope.vrBoxes) checkOpaqueBoundary(box.id, box.bufferSpaceId, () => resolveVRBoxBTherm(box));
  }
  return resolved;
}

function resolveVRBoxBTherm(vrBox: VRBox): ThermalReductionFactor {
  return resolveSurfaceBTherm(
    vrBox.id,
    'Behind-lintel VR box',
    vrBox.bufferSpaceId !== undefined,
    vrBox.bFactor
  );
}

function validatePositiveVRBoxArea(vrBox: VRBox): void {
  if (!Number.isFinite(vrBox.area) || vrBox.area <= 0) {
    throw new Error(
      `VR box ${vrBox.id} area must be positive and finite; received ${vrBox.area}.`
    );
  }
}

function rejectWindowShapedVRBoxes(envelope: Envelope): void {
  const windowBoxes = envelope.windows.filter((window) => window.type === 'vr-box');
  if (windowBoxes.length > 0) {
    throw new Error(
      `VR boxes declared as windows lack the required IN_WINDOW/BEHIND_LINTEL classification ` +
        `(received: ${windowBoxes.map((window) => window.id).join(', ')}). ` +
        'Declare them in Envelope.vrBoxes with explicit configuration and ownership so that Eq. 210 uses the correct bay terms.'
    );
  }
}

/**
 * Build the IN_WINDOW Uc*Ac terms from Annexe IV §3.2.5.1.
 *
 * The current Window input is the declared window+frame Uw, not a branded
 * block-bay Ubb. Keeping the explicitly authored box area and Uc as a
 * separate bay-path term is algebraically equivalent to Formula 15 and
 * prevents both omission and double counting.
 */
export function buildGroupInWindowVRBoxTransmission(
  envelope: Envelope,
  groupId: string
): InWindowBoxTransmission[] {
  rejectWindowShapedVRBoxes(envelope);
  const components: InWindowBoxTransmission[] = [];

  for (const vrBox of envelope.vrBoxes ?? []) {
    if (vrBox.configuration !== VRBoxConfiguration.IN_WINDOW) continue;
    validatePositiveVRBoxArea(vrBox);
    if (vrBox.windowId === undefined) {
      throw new Error(
        `IN_WINDOW VR box ${vrBox.id} requires windowId so its Uc*Ac term can be attributed.`
      );
    }
    const ownerWindow = envelope.windows.find((window) => window.id === vrBox.windowId);
    if (ownerWindow === undefined) {
      throw new Error(
        `IN_WINDOW VR box ${vrBox.id} references unknown window ${vrBox.windowId}; ` +
          'its Uc*Ac contribution cannot be attributed.'
      );
    }
    if (ownerWindow.groupId !== vrBox.groupId) {
      throw new Error(
        `IN_WINDOW VR box ${vrBox.id} group ${vrBox.groupId} does not match associated ` +
          `window ${ownerWindow.id} group ${ownerWindow.groupId}.`
      );
    }
    if (vrBox.bFactor !== undefined || vrBox.bufferSpaceId !== undefined) {
      throw new Error(
        `IN_WINDOW VR box ${vrBox.id} must inherit the associated bay boundary; ` +
          'do not declare a separate bFactor or bufferSpaceId.'
      );
    }
    if (vrBox.groupId !== groupId) continue;

    const uC = declaredBayUValue(vrBox.uValue, `IN_WINDOW VR box ${vrBox.id} Uc`);
    components.push({
      kind: 'bay',
      family: 'vr-box',
      id: vrBox.id,
      area: vrBox.area,
      uSp: uC,
      uAp: uC,
      uApFraction: 0,
      bTherm: resolveWindowBTherm(ownerWindow),
    });
  }

  return components;
}

/**
 * Build one group's Eq. 210/295/304 inputs.
 *
 * Each linear bridge must have one owning group. Equal distribution across
 * several group IDs is not present in Eqs. 304/307 and is therefore rejected.
 * Point bridges have no attributable term in the audited §5.19 path and are
 * rejected rather than silently included or omitted.
 */
export function buildGroupEnvelopeTransmission(
  envelope: Envelope,
  groupId: string,
  validGroupIds: ReadonlySet<string>,
  buildingId: string
): AttributedEnvelopeTransmissionComponent[] {
  if (!validGroupIds.has(groupId)) {
    throw new Error(
      `Cannot assemble envelope transmission for unknown thermal group ${groupId}. ` +
        'Provide the complete building group-id set.'
    );
  }

  rejectWindowShapedVRBoxes(envelope);

  const ownedSurfaces = [
    ...envelope.walls.map((component) => ({ kind: 'Wall', component })),
    ...envelope.floors.map((component) => ({ kind: 'Floor', component })),
    ...envelope.roofs.map((component) => ({ kind: 'Roof', component })),
    ...envelope.windows.map((component) => ({ kind: 'Bay', component })),
    ...(envelope.vrBoxes ?? []).map((component) => ({ kind: 'VR box', component })),
  ];
  for (const { kind, component } of ownedSurfaces) {
    if (!validGroupIds.has(component.groupId)) {
      throw new Error(
        `${kind} ${component.id} references unknown thermal group ${component.groupId}; ` +
          'it would otherwise disappear from every group transmission sum.'
      );
    }
  }

  if (envelope.pointThermalBridges.length > 0) {
    const ids = envelope.pointThermalBridges.map((bridge) => bridge.id).join(', ');
    throw new Error(
      `Point thermal bridges are not supported by the audited Annexe III §5.19 RC path ` +
        `(received: ${ids}). Eqs. 304/307 define linear L*psi terms only; ` +
        'provide an attributable source equation before mapping chi terms.'
    );
  }

  const components: AttributedEnvelopeTransmissionComponent[] = [];

  for (const wall of envelope.walls.filter((component) => component.groupId === groupId)) {
    components.push({
      kind: 'opaque',
      family: 'wall',
      id: wall.id,
      inclinationDegrees: getRawValue(wall.inclination),
      area: wall.area,
      uKBeta: declaredOpaqueUValue(opaqueUValueAtRealInclination(wall, 'Wall'), `Wall ${wall.id}`),
      bTherm: resolveWallBTherm(wall),
    });
  }

  for (const floor of envelope.floors.filter((component) => component.groupId === groupId)) {
    components.push({
      kind: 'opaque',
      family: 'floor',
      id: floor.id,
      inclinationDegrees: FLOOR_INCLINATION_DEGREES,
      area: floor.area,
      uKBeta: declaredOpaqueUValue(
        opaqueUValueAtRealInclination(floor, 'Floor'),
        `Floor ${floor.id}`
      ),
      bTherm: resolveFloorBTherm(floor),
    });
  }

  for (const roof of envelope.roofs.filter((component) => component.groupId === groupId)) {
    components.push({
      kind: 'opaque',
      family: 'roof',
      id: roof.id,
      inclinationDegrees: getRawValue(roof.inclination),
      area: roof.area,
      uKBeta: declaredOpaqueUValue(opaqueUValueAtRealInclination(roof, 'Roof'), `Roof ${roof.id}`),
      bTherm: resolveRoofBTherm(roof, buildingId),
    });
  }

  components.push(...buildGroupInWindowVRBoxTransmission(envelope, groupId));

  for (const vrBox of envelope.vrBoxes ?? []) {
    if (vrBox.configuration === VRBoxConfiguration.IN_WINDOW) {
      continue;
    }

    if (vrBox.configuration !== VRBoxConfiguration.BEHIND_LINTEL) {
      throw new Error(
        `VR box ${vrBox.id} has unsupported configuration ${String(vrBox.configuration)}.`
      );
    }
    if (vrBox.groupId !== groupId) {
      continue;
    }
    validatePositiveVRBoxArea(vrBox);
    components.push({
      kind: 'opaque',
      family: 'vr-box',
      id: vrBox.id,
      // Annexe IV §3.2.5.1 / §4.3: behind-lintel box is the opaque wall route.
      inclinationDegrees: 90,
      area: vrBox.area,
      uKBeta: declaredOpaqueUValue(vrBox.uValue, `Behind-lintel VR box ${vrBox.id}`),
      bTherm: resolveVRBoxBTherm(vrBox),
    });
  }

  for (const [bayIndex, window] of envelope.windows.entries()) {
    if (window.groupId !== groupId) continue;
    components.push({
      kind: 'bay',
      family: 'window',
      bayIndex,
      id: window.id,
      area: window.area,
      uSp: declaredBayUValue(window.uValue, `Bay ${window.id} Usp`),
      uAp:
        window.uValueWithPM === undefined
          ? undefined
          : declaredBayUValue(window.uValueWithPM, `Bay ${window.id} Uap`),
      uApFraction: 0,
      bTherm: resolveWindowBTherm(window),
    });
  }

  for (const bridge of envelope.linearThermalBridges) {
    if (bridge.groupIds.length !== 1) {
      throw new Error(
        `Linear bridge ${bridge.id} must have exactly one owning thermal group for Eq. 304/307; ` +
          `received groupIds=[${bridge.groupIds.join(', ')}].`
      );
    }
    if (!validGroupIds.has(bridge.groupIds[0])) {
      throw new Error(
        `Linear bridge ${bridge.id} references unknown thermal group ${bridge.groupIds[0]}; ` +
          'it would otherwise disappear from every Eq. 304/307 sum.'
      );
    }

    // Annexe III §5.19.2 permits declared L_l and psi_l on [0, +infinity).
    // Validate the complete public record before deciding whether it belongs
    // to this group or represents the additive identity. This prevents an
    // invalid zero-length record from escaping validation while keeping L=0
    // out of the narrower production component contract (which requires a
    // positive materialized length).
    if (!Number.isFinite(bridge.length) || bridge.length < 0) {
      throw new Error(
        `Linear bridge ${bridge.id} length must be non-negative and finite; received ${bridge.length}.`
      );
    }
    if (!Number.isFinite(bridge.psiValue) || bridge.psiValue < 0) {
      throw new Error(
        `Linear bridge ${bridge.id} psi must be non-negative and finite; received ${bridge.psiValue}.`
      );
    }
    const bTherm = thermalReductionFactor(bridge.bFactor, `Linear bridge ${bridge.id}`);

    if (bridge.length === 0) {
      continue;
    }
    if (bridge.groupIds[0] !== groupId) {
      continue;
    }
    components.push({
      kind: 'linear-bridge',
      id: bridge.id,
      length: bridge.length,
      psi: bridge.psiValue,
      bTherm,
    });
  }

  return components;
}
