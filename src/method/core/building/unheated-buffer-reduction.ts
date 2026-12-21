/**
 * ✅ Annexe IV §1.5.1 Formulas 4–6: prior loss balance of an unheated space.
 * Annexe III §5.4.3.2.2 Eqs.110–113: constant non-solarized Th-B reduction
 * without DHW heat rejection. REQ-022; this does not implement attic geometry.
 */
import type { Roof, Wall } from './types.js';
import type { CubicMetersPerHour, Watts, WattsPerKelvin } from '../../utils/units.js';
import { wattsPerKelvin } from '../../utils/units.js';
import { nonExposedOpaqueSolarProperties } from '../solar/opaque-surface-solar.js';
import { orientationKey } from '../solar/orientation-conventions.js';

export interface UnheatedBufferLossInput {
  /** Complete Hiu, including attributable surfaces and junctions, before b. */
  heatedToBufferTransmission: WattsPerKelvin;
  /** Complete Hue, including attributable surfaces and junctions, before b. */
  bufferToExteriorTransmission: WattsPerKelvin;
  /** Qiu: air entering the buffer FROM the heated volume; explicit even at zero. */
  airFromHeatedVolume: CubicMetersPerHour;
  /** Que: air entering the buffer FROM outside, not its outgoing flow. */
  airFromExterior: CubicMetersPerHour;
}

export interface UnheatedBufferLossReduction {
  /** Diu = Hiu + .33 Qiu, W/K. Not an additional group conductance. */
  heatedToBufferLoss: WattsPerKelvin;
  /** Due = Hue + .33 Que, W/K. Not an additional group conductance. */
  bufferToExteriorLoss: WattsPerKelvin;
  b: number;
}

/** @source ✅ Annexe IV §1.5.1 Formula6: total flow Q in m³/h, Dv in W/K. */
const AIR_LOSS_PER_CUBIC_METER_PER_HOUR = 0.33;

function nonnegative(value: unknown, context: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${context} must be explicit, finite and non-negative; received ${String(value)}.`);
  }
  return value;
}

function declaration(value: unknown, context: string): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${context} requires an explicit declaration.`);
  }
}

function airLoss(flow: number, context: string): number {
  const loss = AIR_LOSS_PER_CUBIC_METER_PER_HOUR * flow;
  if (flow > 0 && loss === 0) {
    throw new Error(`${context}: positive Formula6 air loss is below representable precision.`);
  }
  return loss;
}

/**
 * Complete prior buffer losses, never inferred from one separating wall or
 * current group HTH. Formula6's .33 Q route is distinct from the printed
 * alternate .34 q per-area expression. No rounding is prescribed here.
 */
export function calculateUnheatedBufferLossReduction(
  input: UnheatedBufferLossInput,
  context = 'Unheated buffer loss balance',
): UnheatedBufferLossReduction {
  declaration(input, context);
  const hiu = nonnegative(input.heatedToBufferTransmission, `${context}.Hiu`);
  const hue = nonnegative(input.bufferToExteriorTransmission, `${context}.Hue`);
  const qiu = nonnegative(input.airFromHeatedVolume, `${context}.Qiu`);
  const que = nonnegative(input.airFromExterior, `${context}.Que`);
  const diu = nonnegative(hiu + airLoss(qiu, `${context}.Dv,iu`), `${context}.Diu`);
  const due = nonnegative(hue + airLoss(que, `${context}.Dv,ue`), `${context}.Due`);
  if (due === 0 && diu === 0) {
    throw new Error(`${context}: Formula4 is undefined when both Due and Diu are zero.`);
  }
  // ✅ Formula4, scaled by the larger loss: avoid overflowing Due+Diu.
  const ratio = due < diu ? due / diu : diu / due;
  const b = due < diu ? ratio / (1 + ratio) : 1 / (1 + ratio);
  if (due > 0 && b === 0) {
    throw new Error(`${context}: positive Formula4 b is below representable precision.`);
  }
  return {
    heatedToBufferLoss: wattsPerKelvin(diu),
    bufferToExteriorLoss: wattsPerKelvin(due),
    b,
  };
}

export interface NonSolarizedUnheatedBuffer {
  id: string;
  /** Excludes attics and the ground/crawlspace/basement equivalent-U methods. */
  kind: 'OTHER_UNHEATED_SPACE';
  /** An explicit source classification; not inferred from a failed solarized test. */
  solarized: false;
  /** This constant Th-B boundary supports only explicitly zero phi_rejet. */
  dhwHeatRejection: Watts;
  /** The SAME complete prior loss balance for every boundary of this buffer. */
  losses: UnheatedBufferLossInput;
}

function bufferBoundary(buffer: NonSolarizedUnheatedBuffer, context: string) {
  declaration(buffer, `${context}.buffer`);
  if (typeof buffer.id !== 'string' || buffer.id.trim().length === 0) {
    throw new Error(`${context}.buffer requires a non-empty owning buffer id.`);
  }
  if (buffer.kind !== 'OTHER_UNHEATED_SPACE' || buffer.solarized !== false) {
    throw new Error(`${context}: requires an explicitly non-solarized OTHER_UNHEATED_SPACE; attic and equivalent-U boundaries have separate contracts.`);
  }
  if (buffer.dhwHeatRejection !== 0) {
    throw new Error(`${context}: constant non-solarized b requires explicit zero dhwHeatRejection (Annexe III Eq.110).`);
  }
  const { b } = calculateUnheatedBufferLossReduction(buffer.losses, `${context}.buffer ${buffer.id}`);
  return {
    bufferSpaceId: buffer.id,
    bFactor: b, // ✅ Eqs.110/111: phi_rejet=0, C_corr_therm=1.
    // ✅ Eqs.112/113 and §5.17.3.2: buffer blocks shortwave and sky exchange.
    opaqueSolar: nonExposedOpaqueSolarProperties('BUFFER_SPACE'),
  };
}

type PhysicalWall = Pick<Wall, 'id' | 'name' | 'groupId' | 'area' | 'uValue' | 'orientation' | 'inclination' | 'grossArea'>;
type PhysicalRoof = Pick<Roof, 'id' | 'name' | 'groupId' | 'area' | 'uValue' | 'orientation' | 'inclination'>;

function validatePhysicalSurface(input: PhysicalWall | PhysicalRoof, context: string): void {
  for (const key of ['id', 'groupId'] as const) {
    if (typeof input[key] !== 'string' || input[key].trim().length === 0) {
      throw new Error(`${context}.${key} must be an explicit non-empty identity.`);
    }
  }
  if (typeof input.name !== 'string') throw new Error(`${context}.name must be an explicit string.`);
  if (nonnegative(input.area, `${context}.area`) === 0) {
    throw new Error(`${context}.area must be positive for an opaque transmission component.`);
  }
  nonnegative(input.uValue, `${context}.uValue`); // ✅ Declared U=0 remains valid (REQ-003).
  if (nonnegative(input.inclination, `${context}.inclination`) > 180) {
    throw new Error(`${context}.inclination must be within [0, 180] degrees.`);
  }
}

function rejectAlternativeBoundary(input: object, context: string): void {
  for (const key of ['bFactor', 'bufferSpaceId', 'opaqueSolar', 'declaredEffectiveBoundary', 'atticBFactor', 'underAttic', 'isInterior']) {
    if (key in input) throw new Error(`${context}: ${key} conflicts with the constructed non-solarized buffer boundary.`);
  }
}

/** Preserve physical area and assembled U; Eq.295 consumes the produced b once. */
export function createWallToUnheatedBuffer(
  input: PhysicalWall & { buffer: NonSolarizedUnheatedBuffer },
): Wall {
  declaration(input, 'Wall to unheated buffer');
  const context = `Wall ${input.id}`;
  rejectAlternativeBoundary(input, context);
  validatePhysicalSurface(input, context);
  orientationKey(input.orientation);
  if (input.grossArea !== undefined && nonnegative(input.grossArea, `${context}.grossArea`) < input.area) {
    throw new Error(`${context}.grossArea cannot be smaller than net area.`);
  }
  return {
    id: input.id, name: input.name, groupId: input.groupId, area: input.area,
    grossArea: input.grossArea,
    uValue: input.uValue, orientation: input.orientation, inclination: input.inclination,
    isInterior: true,
    ...bufferBoundary(input.buffer, context),
  };
}

/** Non-attic upper boundary only; protected attic tokens cannot be bypassed. */
export function createRoofToUnheatedBuffer(
  input: PhysicalRoof & { buffer: NonSolarizedUnheatedBuffer },
): Roof {
  declaration(input, 'Roof to unheated buffer');
  const context = `Roof ${input.id}`;
  rejectAlternativeBoundary(input, context);
  validatePhysicalSurface(input, context);
  if (input.orientation !== undefined) orientationKey(input.orientation);
  return {
    id: input.id, name: input.name, groupId: input.groupId, area: input.area,
    uValue: input.uValue, orientation: input.orientation, inclination: input.inclination,
    underAttic: false,
    ...bufferBoundary(input.buffer, context),
  };
}
