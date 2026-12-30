/**
 * The lamps of an office building as they are installed. The Bbio takes conventional lamps instead (§7.1.3.1).
 * @source ✅ Annexe III §7.1.3.2.3 (pp. 481–482), §7.1.3.6.1–.6 with Tables 78 and 79, Eqs. 782, 786–788.
 */
import { c2Generic, computeC2AePae, ctrlEclEinat, type GradEcl } from './einat.js';
import { BUREAUX_LIGHTING_PARAMETERS, type OfficeRoomType, type RoomLightingInput, type RoomLightingLocal } from './room-lighting.js';

/** Codes of the control by presence, Gest_ecl of Table 78. */
export type PresenceControl = 0 | 1 | 2 | 3 | 4;
/** Codes of the control by daylight, Grad_ecl of Table 79: 0 none, 1 by hand, 2 dimmed, 3 off above a threshold, 4 off and on again. */
export type DaylightControl = 0 | 1 | 2 | 3 | 4;

export interface OfficeLamps {
  /** Pecl_tot, W per m² of these rooms. */
  readonly powerWPerM2: number;
  /** Pecl_aux, W per m² that the control uses even when the lamps are off. */
  readonly controlPowerWPerM2: number;
  /** Gest_ecl: 0 none, 1 a switch, 2 a clock, 3 and 4 a detector. */
  readonly presenceControl: PresenceControl;
  readonly daylightControl: DaylightControl;
  /** Fr_Grad_ecl = 2: the part that daylight reaches has a control of its own. */
  readonly separateDaylightControl: boolean;
  /** Rooms of the type OFFICE only: the light that the project asks for, and what the fixed lamps use for it. */
  readonly desk?: { readonly illuminanceLux: number; readonly wattsPerM2PerLux: number };
}

/** ✅ Table 78 (pp. 488–491), rows of use 3, column C1 by Gest_ecl. */
export const OFFICE_LAMP_PRESENCE_FACTORS: Record<OfficeRoomType, readonly [number, number, number, number, number]> = {
  OFFICE: [1, 0.9, 0.85, 0.8, 0.7],
  MEETING_ROOM: [1, 0.7, 0.65, 0.6, 0.5],
  CIRCULATION: [1, 0.8, 0.75, 0.7, 0.6],
  SANITARY: [1, 0.7, 0.65, 0.6, 0.5],
};

/** ✅ §7.1.3.2.3 (p. 481): an office with less than this may need lamps on the desks. W/m². */
const DESK_LAMP_LIMIT = 10;
/** ✅ §7.1.3.2.3 (p. 482): Eff_ecl_mob, W/m² of a desk lamp for each lux. */
const DESK_LAMP_WATTS_PER_LUX = 0.01;

const isCode = (value: unknown): boolean => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 4;
const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isOfficeRoom = (type: string): type is OfficeRoomType => Object.hasOwn(OFFICE_LAMP_PRESENCE_FACTORS, type);

export function requireOfficeLamps(local: RoomLightingLocal, context: string): OfficeLamps {
  const where = `${context}, local '${local.id}'`, lamps = local.lamps;
  if (!isOfficeRoom(local.type)) throw new Error(`${where}: the installed lamps are calculated for the rooms of offices only.`);
  if (lamps === undefined || lamps === null) throw new Error(`${where}: summer comfort and consumption need the installed lamps (Annexe III §7.1.3.2).`);
  if (!isAmount(lamps.powerWPerM2) || !isAmount(lamps.controlPowerWPerM2)) throw new Error(`${where}: lamps need a finite nonnegative power and control power in W/m².`);
  if (!isCode(lamps.presenceControl) || !isCode(lamps.daylightControl) || typeof lamps.separateDaylightControl !== 'boolean') {
    throw new Error(`${where}: lamps need presenceControl and daylightControl from 0 to 4, and separateDaylightControl.`);
  }
  if ((local.type === 'OFFICE') !== (lamps.desk !== undefined)) throw new Error(`${where}: rooms of the type OFFICE, and only these, declare lamps.desk.`);
  if (lamps.desk !== undefined && (!isAmount(lamps.desk.illuminanceLux) || !isAmount(lamps.desk.wattsPerM2PerLux))) {
    throw new Error(`${where}: lamps.desk needs a finite nonnegative illuminanceLux and wattsPerM2PerLux.`);
  }
  return lamps;
}

/** Pecl_tot with the desk lamps that people add where the fixed lamps give too little light (p. 482). W/m². */
export function installedLampPower(lamps: OfficeLamps): number {
  const { powerWPerM2: power, desk } = lamps;
  if (desk === undefined || power >= DESK_LAMP_LIMIT || (power > 0 && power >= desk.illuminanceLux * desk.wattsPerM2PerLux)) return power;
  const given = power === 0 ? 0 : power / desk.wattsPerM2PerLux;
  return power + (desk.illuminanceLux - given) * DESK_LAMP_WATTS_PER_LUX;
}

/** ✅ §7.1.3.2: a control without a detector or a light sensor uses no power of its own. */
const controlPower = (lamps: OfficeLamps): number => lamps.presenceControl <= 2 && lamps.daylightControl <= 1 ? 0 : lamps.controlPowerWPerM2;

/**
 * W per m² of the group in this hour, with the control included. Eq. 787 takes the larger of lamps and control.
 * The printed division by 1000 is left out: the result is in Wh for one hour, so in W (AMB-385).
 */
export function installedOfficeLampsWPerM2(input: RoomLightingInput, einat: number, lightingIndicator: number, context: string): number {
  if (!isAmount(einat)) throw new Error(`${context}: Einat(2) must be finite and nonnegative; received ${einat}.`);
  return input.locals.reduce((sum, local) => {
    const lamps = requireOfficeLamps(local, context), grad: GradEcl = lamps.daylightControl;
    const daylight = ctrlEclEinat(local.daylightAccessRatio, computeC2AePae({ einat, ratioEclNat: local.daylightAccessRatio,
      frGradEcl: lamps.separateDaylightControl ? 2 : 1, c2: light => c2Generic(light, grad, BUREAUX_LIGHTING_PARAMETERS[local.type as OfficeRoomType].eiRefLux) }));
    const present = lightingIndicator === 0 ? 0 : OFFICE_LAMP_PRESENCE_FACTORS[local.type as OfficeRoomType][lamps.presenceControl];
    return sum + Math.max(installedLampPower(lamps) * present * daylight, controlPower(lamps)) * local.areaRatio;
  }, 0);
}
