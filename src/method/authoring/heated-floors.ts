/** AMB-630. Heated floors in the ground slab and on the floor above it, on one circuit. */
import type { DhSingleUnderfloorEmitterInput, OtherHeatedFloor, RadiatorsBesideFloor } from '../core/thermal-model/dh-heating-emission.js';

/** A floor between two heated storeys. It loses nothing behind it (Annexe III §8.1.3.1.5, p. 517). */
export interface FloorOverHeatedRooms {
  /** The rooms that it heats, as a part of the floor area that all heated floors of the house serve. Above 0 and, together, below 1. */
  servedAreaRatio: number;
  backLoss: { boundary: 'HEATED_ADJACENT' };
}
/** What a house declares about the heated floor in its ground slab, and about those upstairs. */
export type FloorEmitterTechnical = Pick<DhSingleUnderfloorEmitterInput, 'floorInertia' | 'ceilingBand' | 'temporalControl'> & {
  /** Between the pipes in the ground slab and the room, with the surface: Ri of Eq. 795. */
  internalResistanceM2KPerW: number;
  /** On two storeys, if only the ground slab heats. It then gives the heat of the whole house. */
  storeyPlacement?: 'GROUND_SLAB_ONLY';
  /** On two storeys, the heated floors upstairs. The ground slab serves the rest. They share its circuit, control and kind of floor. */
  otherFloors?: readonly FloorOverHeatedRooms[];
  /** AMB-635: radiators in the other rooms, such as those upstairs. Their circuit is `installation.hydraulic.radiators`. */
  radiators?: RadiatorsBesideFloor;
};
export const FLOOR_EMITTER_KEYS = ['floorInertia', 'ceilingBand', 'temporalControl', 'internalResistanceM2KPerW'];
export const FLOOR_EMITTER_OPTIONAL_KEYS = ['storeyPlacement', 'otherFloors', 'radiators'];

type Need = (ok: boolean, path: string, message: string) => unknown;
type Fields = Record<string, unknown>;
const PATH = 'installation.floorEmitter';
const isFields = (value: unknown): value is Fields => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The parts of the floor area, of floors with any back. */
export function checkFloorParts(floors: unknown, need: Need): void {
  const path = PATH + '.otherFloors';
  need(Array.isArray(floors) && floors.length > 0, path, 'List each heated floor upstairs, or leave the list out.');
  if (!Array.isArray(floors)) return;
  let sum = 0;
  floors.forEach((floor: unknown, i) => {
    const at = `${path}[${i}]`;
    need(isFields(floor) && Object.keys(floor).every(key => key === 'servedAreaRatio' || key === 'backLoss'), at, 'A heated floor upstairs has servedAreaRatio and backLoss.');
    const ratio = isFields(floor) ? floor.servedAreaRatio : undefined;
    need(typeof ratio === 'number' && ratio > 0 && ratio < 1, at + '.servedAreaRatio', 'Give the part of the floor area that this floor heats, above 0 and below 1.');
    sum += typeof ratio === 'number' ? ratio : 0;
  });
  need(sum < 1, path, 'The ground slab heats a part too: together these floors serve less than the whole area.');
}

/** Where the heated floors of a house with the ground slab are. `twoStoreys` is undefined for equipment without a heated floor. */
export function checkFloorPlacement(floorEmitter: Fields | undefined, storeys: 1 | 2, need: Need): void {
  const { storeyPlacement, otherFloors, radiators } = floorEmitter ?? {};
  if (storeys === 1) {
    need(storeyPlacement === undefined, PATH + '.storeyPlacement', 'The underfloor storey placement applies to a two-storey house only.');
    need(otherFloors === undefined, PATH + '.otherFloors', 'Only a house with two storeys has a heated floor upstairs.');
    return;
  }
  if (radiators !== undefined) need(storeyPlacement === undefined, PATH + '.storeyPlacement', 'With radiators beside it the ground slab does not heat alone. Leave storeyPlacement out.');
  if (otherFloors === undefined) {
    if (radiators !== undefined) return;
    need(storeyPlacement === 'GROUND_SLAB_ONLY', PATH + '.storeyPlacement', "Say where the heated floors are: storeyPlacement: 'GROUND_SLAB_ONLY' if only the ground slab heats, otherFloors for those upstairs, or radiators.");
    return;
  }
  need(storeyPlacement === undefined, PATH + '.storeyPlacement', 'With otherFloors the ground slab does not heat alone. Leave storeyPlacement out.');
  checkFloorParts(otherFloors, need);
  if (Array.isArray(otherFloors)) otherFloors.forEach((floor: unknown, i) => {
    const backLoss = isFields(floor) ? floor.backLoss : undefined;
    need(isFields(backLoss) && backLoss.boundary === 'HEATED_ADJACENT' && Object.keys(backLoss).length === 1, `${PATH}.otherFloors[${i}].backLoss`,
      "Declare { boundary: 'HEATED_ADJACENT' }: a floor over heated rooms. A heated floor over a garage needs a house with a shape, whose garage has rooms above it.");
  });
}

/** What the report says about heated floors on two storeys: how the heat is shared, because nobody declares the flow of each branch. */
export const heatedFloorStatements = (components: readonly object[]): { inputPath: string; source: string; description: string }[] => components.flatMap((component, i) =>
  (component as { emitter?: Partial<DhSingleUnderfloorEmitterInput> }).emitter?.otherFloors === undefined ? []
    : [{ inputPath: `installation.components[${i}].emitter.otherFloors`, source: 'AMB-630',
      description: 'The heated floors share one circuit with water of one temperature. Each gives heat in proportion to the area that it serves. The flow of each branch is not asked.' }]);

/** The heated floors of the house as one emitter on the slab `floor`. */
export function floorEmitterOf(declared: FloorEmitterTechnical, floor: { readonly id: string; readonly uValue: number }): DhSingleUnderfloorEmitterInput {
  const otherFloors: readonly OtherHeatedFloor[] | undefined = declared.otherFloors && globalThis.structuredClone(declared.otherFloors);
  return { kind: 'SINGLE_HYDRONIC_UNDERFLOOR', integratedFloorId: floor.id, floorInertia: declared.floorInertia, ceilingBand: declared.ceilingBand,
    temporalControl: globalThis.structuredClone(declared.temporalControl), servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE',
    backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: declared.internalResistanceM2KPerW, equivalentFloorUValueWPerM2K: floor.uValue },
    ...(otherFloors === undefined ? {} : { otherFloors }), ...(declared.radiators === undefined ? {} : { radiators: globalThis.structuredClone(declared.radiators) }) };
}
