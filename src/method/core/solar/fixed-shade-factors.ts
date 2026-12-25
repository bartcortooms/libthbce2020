/**
 * What a fixed shade in front of a window leaves of the sunlight and of the daylight, once for the whole year.
 * ✅ Annexe IV (Th-Bat, 29 April 2026) §3.3.2.3.1 and §3.3.2.3.2 (pp. 203-212) and §3.3.3.2.1 and §3.3.3.2.2 (pp. 219-226).
 * Two kinds: a shade that stands out from the wall above the window (« masque à projection ») and slats that do not move, parallel to
 * the window (« brise-soleil à lames fixes »). Straight lines between the values of a table, and its end value beyond it (p. 203).
 * The factors take in the reveal. The correction for the angle of the sun is 1 with either of them (Tables 39 and 52).
 */
import {
  K_OF_LIGHT, KS_OF_REVEAL, KS_OF_SHADE, SHADE_ANGLES, SHADE_LENGTHS, SHADE_TRANSMISSION_MAX, SLAT_ANGLES, TABLE_28, TABLE_29, TABLE_30,
  TABLE_31, TABLE_33, TABLE_36_GROUND, TABLE_36_SKY, TABLE_38, TABLE_38_DIFFUSE, TABLE_43, TABLE_44, TABLE_45, TABLE_46, TABLE_47,
  TABLE_49_GROUND, TABLE_49_SKY, TABLE_51, TABLE_51_DIFFUSE
} from './fixed-shade-tables.js';

/** Conditions of p. 70: energy with cooled rooms, energy without, and summer comfort. */
export type ShadeConditions = 'C-clim' | 'C-ch' | 'E';

export interface ShadedBay {
  widthM: number;
  heightM: number;
  /** 0 south, 90 west, 180 north, 270 east (p. 66). */
  azimuthDeg: number;
  /** 90 is vertical. */
  inclinationDeg: number;
}

export interface ProjectingShade {
  /** l_pp, along the shade. */
  lengthM: number;
  /** β_pp, between the wall and the shade: 90 stands straight out. */
  angleDeg: number;
  /** τ, all that the material lets through, holes included. */
  transmission: number;
  /** C_o, the share of holes (NF EN 14500). */
  openness: number;
}

/** What slats let through by themselves, as XP P50-777 Annex A calculates it from their form and reflection. */
export interface SlatTransmissions {
  widthM: number;
  thicknessM: number;
  /** With the sun at 0, 15, 30, 45, 60 and 75° across the slats. */
  direct: readonly number[];
  sky: number;
  ground: number;
}

/** One hour of the year at Tours (zone H2b): the sun and its direct radiation or illuminance on a surface that faces it. */
export interface SlatHour { hour: number; azimuthDeg: number; heightDeg: number; directNormal: number }

/** `typical` is for the slats of Figures 115 and 124, whose results the rules print. */
export type FixedSlats = 'typical' | (SlatTransmissions & { year: readonly SlatHour[] });

export interface FixedShadeFactors {
  direct: number;
  diffuse: number;
  /** Both, weighted by the share of direct light on the window (Formulas 173 to 180 and 210 to 213). */
  total: number;
}

const radians = Math.PI / 180;
const between = (a: number, b: number, part: number) => a + part * (b - a);
const demand = (valid: boolean, message: string): void => { if (!valid) throw new RangeError(message); };
const inUnit = (value: number) => value >= 0 && value <= 1;

/** A place between two heads of a table, at its end beyond it. */
interface Place { at: number; part: number }
function placeIn(heads: readonly number[], value: number): Place {
  const held = Math.min(Math.max(value, heads[0]), heads[heads.length - 1]);
  let at = 0;
  while (at < heads.length - 2 && held >= heads[at + 1]) at++;
  return { at, part: (held - heads[at]) / (heads[at + 1] - heads[at]) };
}
const read = ({ at, part }: Place, value: (index: number) => number) => between(value(at), value(at + 1), part);

const south: Record<ShadeConditions, number> = { 'C-clim': 0, 'C-ch': 1, E: 2 };
const column = (conditions: ShadeConditions) => conditions === 'E' ? 1 : 0;
/** Tables with south, east and west, north. */
const sideOf = (azimuthDeg: number) => placeIn([0, 90, 180], Math.min(azimuthDeg, 360 - azimuthDeg));
/** Tables 29, 31, 32 and 38 have three lines to the south, one for each set of conditions. */
const line = (side: number, conditions: ShadeConditions) => side === 0 ? south[conditions] : side + 2;
/** Tables 36 and 49 tell west from east. */
const quarterOf = (azimuthDeg: number) => placeIn([0, 90, 180, 270, 360], azimuthDeg);

const formOf = ({ widthM, heightM }: ShadedBay, depthM: number) => widthM * heightM / (depthM * (widthM + heightM));

function checkBay({ widthM, heightM, azimuthDeg, inclinationDeg }: ShadedBay, lowestDeg: number): void {
  demand(widthM > 0 && heightM > 0 && Number.isFinite(widthM * heightM), 'A window has a width and a height in metres.');
  demand(azimuthDeg >= 0 && azimuthDeg < 360, 'The direction of a window lies from 0 to 360 degrees, without 360.');
  demand(inclinationDeg >= lowestDeg && inclinationDeg < 180, `The slope of the window lies from ${lowestDeg} to 180 degrees.`);
}

function checkProjecting({ lengthM, angleDeg, transmission, openness }: ProjectingShade): void {
  demand(lengthM > 0 && Number.isFinite(lengthM), 'A projecting shade has a length in metres.');
  demand(angleDeg > 0 && angleDeg < 180, 'The angle between the wall and the shade lies between 0 and 180 degrees.');
  demand(openness >= 0 && openness <= transmission && transmission <= 1, 'The transmission lies from 0 to 1, and the openness is no larger.');
}

/** AMB-154. The three materials of a table and the plane through them: opaque, a closed cloth, an open cloth. */
function ofMaterial(value: (column: number) => number, first: number, { transmission, openness }: ProjectingShade): number {
  const share = (part: number) => Math.min(part, SHADE_TRANSMISSION_MAX) / SHADE_TRANSMISSION_MAX;
  const [opaque, closed, open] = [value(first), value(first + 1), value(first + 2)];
  return opaque + share(transmission) * (closed - opaque) + share(openness) * (open - closed);
}

const weighted = (share: number, direct: number, diffuse: number): FixedShadeFactors =>
  ({ direct, diffuse, total: share * direct + (1 - share) * diffuse });

/**
 * ✅ Formulas 201 and 202 and Tables 28 and 31 to 33. `glassDepthM` is d_pext, from the outer face of the wall to the glass. A window
 * that slopes less than 60° has no correction (p. 204).
 */
export function projectingShadeSolarFactors(conditions: ShadeConditions, bay: ShadedBay, glassDepthM: number, shade: ProjectingShade): FixedShadeFactors {
  checkBay(bay, 0);
  checkProjecting(shade);
  demand(glassDepthM >= 0 && Number.isFinite(glassDepthM), 'The glass lies in the wall or flush with it.');
  if (bay.inclinationDeg < 60) return { direct: 1, diffuse: 1, total: 1 };
  const form = placeIn(KS_OF_SHADE, glassDepthM > 0 ? formOf(bay, glassDepthM) : Infinity);
  const length = placeIn(SHADE_LENGTHS, shade.lengthM / bay.heightM), angle = placeIn(SHADE_ANGLES, shade.angleDeg);
  const side = sideOf(bay.azimuthDeg);
  const direct = read(angle, a => ofMaterial(column => read(side, s => read(length, l => read(form, f =>
    TABLE_31[l][f][line(s, conditions)][column]))), 3 * a, shade));
  const diffuse = read(form, f => read(angle, a => TABLE_33[f][a]));
  const lean = placeIn([0, 45], 90 - bay.inclinationDeg);
  const share = read(side, s => read(lean, i => TABLE_28[i][s][column(conditions)]));
  return weighted(share, direct, diffuse);
}

/** ✅ Formulas 216 and 217 and Tables 43, 46 and 47. `wallThicknessM` is e, from the inner to the outer face of the wall. */
export function projectingShadeLightFactors(bay: ShadedBay, wallThicknessM: number, shade: ProjectingShade): FixedShadeFactors {
  checkBay(bay, 60);
  checkProjecting(shade);
  demand(wallThicknessM > 0 && Number.isFinite(wallThicknessM), 'The wall has a thickness in metres.');
  const form = placeIn(K_OF_LIGHT, formOf(bay, wallThicknessM));
  const length = placeIn(SHADE_LENGTHS, shade.lengthM / bay.heightM), angle = placeIn(SHADE_ANGLES, shade.angleDeg);
  const side = sideOf(bay.azimuthDeg);
  const direct = read(angle, a => ofMaterial(column => read(side, s => read(length, l => read(form, f => TABLE_46[l][f][s][column]))), 3 * a, shade));
  const diffuse = read(length, l => read(form, f => read(angle, a => TABLE_47[l][f][a])));
  const lean = placeIn([0, 45], 90 - bay.inclinationDeg);
  return weighted(read(side, s => read(lean, i => TABLE_43[i === 0 ? 90 : 45][s])), direct, diffuse);
}

/** Table 35 (p. 210): the hours that count, from 1 to 8760. */
const counts: Record<ShadeConditions, (hour: number) => boolean> = {
  'C-clim': () => true, 'C-ch': hour => hour <= 2880 || hour >= 7297, E: hour => hour >= 3625 && hour <= 5832
};

function checkSlats(slats: FixedSlats): void {
  if (slats === 'typical') return;
  const { widthM, thicknessM, direct, sky, ground, year } = slats;
  demand(widthM > 0 && thicknessM >= 0 && thicknessM < 0.1 * widthM, 'The method is for slats thinner than a tenth of their width (p. 209).');
  demand(direct.length === 6 && [...direct, sky, ground].every(inUnit), 'The slats need six direct transmissions, one for the sky and one for the ground, from 0 to 1.');
  demand(year.every(({ hour }) => Number.isInteger(hour) && hour >= 1 && hour <= 8760) && new Set(year.map(({ hour }) => hour)).size === year.length,
    'Give each hour of the year once, from 1 to 8760.');
  demand(year.every(({ azimuthDeg, heightDeg, directNormal }) => Math.abs(heightDeg) <= 90 && Math.abs(azimuthDeg) <= 360 && directNormal >= 0),
    'Each hour needs the direction and the height of the sun in degrees, and sunlight of 0 or more.');
}

/** ✅ Formulas 203 to 207 and 218 to 222. The share of the direct sunlight of the year on the wall that passes the slats. */
export function directThroughSlats({ direct, year }: Exclude<FixedSlats, 'typical'>, azimuthDeg: number, counted: (hour: number) => boolean): number {
  let passed = 0, received = 0;
  for (const { hour, azimuthDeg: sunDeg, heightDeg, directNormal } of year) {
    const turned = Math.cos((sunDeg - azimuthDeg) * radians), facing = Math.cos(heightDeg * radians) * turned;
    if (!counted(hour) || facing <= 0) continue;
    const across = Math.atan(Math.tan(heightDeg * radians) / turned) / radians;
    received += directNormal * facing;
    passed += directNormal * facing * read(placeIn(SLAT_ANGLES, across), i => direct[i] ?? 0);
  }
  demand(received > 0, 'No direct sunlight falls on this window in the hours that count, so the slats have no mean transmission.');
  return passed / received;
}

/** ✅ Formulas 208 and 223. */
const diffuseThroughSlats = ({ sky, ground }: SlatTransmissions, skyShare: number, groundShare: number) =>
  (skyShare * sky + groundShare * ground) / (skyShare + groundShare);

/** p. 209 and p. 223: the factors are rounded to 0.05. The small margin keeps a half from falling by the last bit. */
const rounded = (value: number) => Math.floor(value / 0.05 + 0.5 + 1e-9) * 0.05;

/** ✅ Formulas 203 to 209 and Tables 28 to 30 and 34 to 38, for a vertical window. A reveal of less than 5 cm does not count (p. 205). */
export function fixedSlatsSolarFactors(conditions: ShadeConditions, bay: Omit<ShadedBay, 'inclinationDeg'>, glassDepthM: number, slats: FixedSlats): FixedShadeFactors {
  const upright = { ...bay, inclinationDeg: 90 };
  checkBay(upright, 90);
  checkSlats(slats);
  demand(glassDepthM >= 0 && Number.isFinite(glassDepthM), 'The glass lies in the wall or flush with it.');
  const side = sideOf(bay.azimuthDeg), ks = glassDepthM >= 0.05 ? formOf(upright, glassDepthM) : Infinity, set = column(conditions);
  const share = read(side, s => TABLE_28[0][s][set]);
  if (slats === 'typical') {
    const form = placeIn(KS_OF_SHADE, ks);
    return weighted(share, rounded(read(side, s => read(form, f => TABLE_38[line(s, conditions)][f]))), rounded(read(form, f => TABLE_38_DIFFUSE[f])));
  }
  const form = placeIn(KS_OF_REVEAL, ks), quarter = quarterOf(bay.azimuthDeg);
  const direct = read(side, s => read(form, f => TABLE_29[line(s, conditions)][f])) * directThroughSlats(slats, bay.azimuthDeg, counts[conditions]);
  const diffuse = read(form, f => TABLE_30[f]) *
    diffuseThroughSlats(slats, read(quarter, q => TABLE_36_SKY[q % 4][set]), read(quarter, q => TABLE_36_GROUND[q % 4][set]));
  return weighted(share, rounded(direct), rounded(diffuse));
}

/**
 * ✅ Formulas 216 and 218 to 224 and Tables 43 to 45 and 48 to 51, for a vertical window. Formula 219 prints the cosine of θ, the
 * orientation of the window. Its text describes the angle ω of Formula 218, as Formula 204 has it for sunlight (AMB-153).
 */
export function fixedSlatsLightFactors(bay: Omit<ShadedBay, 'inclinationDeg'>, wallThicknessM: number, slats: FixedSlats): FixedShadeFactors {
  const upright = { ...bay, inclinationDeg: 90 };
  checkBay(upright, 90);
  checkSlats(slats);
  demand(wallThicknessM > 0 && Number.isFinite(wallThicknessM), 'The wall has a thickness in metres.');
  const side = sideOf(bay.azimuthDeg), thin = wallThicknessM < 0.05;
  // p. 220 neglects the effect of a wall thinner than 5 cm, and the last form has the least of it (AMB-153).
  const form = placeIn(K_OF_LIGHT, thin ? Infinity : formOf(upright, wallThicknessM)), share = read(side, s => TABLE_43[90][s]);
  if (slats === 'typical') {
    return weighted(share, rounded(read(side, s => read(form, f => TABLE_51[s][f]))), rounded(read(form, f => TABLE_51_DIFFUSE[f])));
  }
  const quarter = quarterOf(bay.azimuthDeg);
  const direct = (thin ? 1 : read(side, s => read(form, f => TABLE_44[90][s][f]))) * directThroughSlats(slats, bay.azimuthDeg, () => true);
  const diffuse = (thin ? 1 : read(form, f => TABLE_45[90][f])) *
    diffuseThroughSlats(slats, read(quarter, q => TABLE_49_SKY[q % 4]), read(quarter, q => TABLE_49_GROUND[q % 4]));
  return weighted(share, rounded(direct), rounded(diffuse));
}
