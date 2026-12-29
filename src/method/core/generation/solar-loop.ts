/**
 * The loop of solar collectors that warms a tank through an exchanger, and the values of a solar water heater
 * that was tested as a whole. Page numbers are those of the PDF of Annexe III.
 * Annexe III §9.15 (pp. 1163–1170) and §9.23 (pp. 1290–1293), AMB-120 to AMB-123.
 */

/** What §9.15 asks of one loop, for all its collectors together. */
export interface SolarLoop {
  /** Aperture area A, in m². */
  readonly areaM2: number;
  /** Optical efficiency η0. */
  readonly opticalEfficiency: number;
  /** First-order loss a1, in W/(m²·K). */
  readonly linearLossWPerM2K: number;
  /** Second-order loss a2, in W/(m²·K²). */
  readonly quadraticLossWPerM2K2: number;
  /** Factor Kθ for the angle of the sunlight. */
  readonly angleFactor: number;
  /** Loss of the pipes to the outdoor air and inside the building, UAte and UAti, in W/K. */
  readonly outdoorPipeLossWPerK: number;
  readonly indoorPipeLossWPerK: number;
  /** Exchanger between the loop and the tank, UAhx, in W/K. */
  readonly exchangerWPerK: number;
  readonly pumpPowerW: number;
  /** Difference in temperature from which the pump runs, Δθreg, in K. */
  readonly startDifferenceK: number;
}

export interface SolarLoopConditions {
  /** Sunlight on the plane of the collectors after shading, Isr*, in W/m². */
  readonly irradianceWPerM2: number;
  readonly outdoorC: number;
  /** Air around the pipes in the building. */
  readonly indoorC: number;
  /** Water of the tank along the exchanger, θb_moy_ech. */
  readonly tankC: number;
  readonly tankMaximumC: number;
}

export interface SolarLoopHour {
  /** Why the pump runs or stands still in this hour. */
  readonly state: 'RUNNING' | 'TOO_LITTLE_SUN' | 'TANK_AT_ITS_MAXIMUM';
  /** Heat into the tank. With long pipes it can be below 0 while the pump runs, as printed (p. 1169). Not for a kit. */
  readonly heatWh: number;
  readonly pumpWh: number;
  /** Mean temperature the loop has if the pump runs, θm. */
  readonly loopC: number;
  /** Rise over the collectors if the pump runs, Δθce. */
  readonly riseK: number;
}

/** Table 292 (pp. 1165–1166): share of the power of the pump that warms the liquid, αp. */
export const PUMP_HEAT_SHARE = 0.5;
/** Table 292 (p. 1166): heat carried by the flow for each m² of collector, ṁ·Cp / A, in W/(K·m²). */
export const LOOP_FLOW_W_PER_K_M2 = 58;
/** AMB-121. Table 292 (p. 1165): conventional exchanger for each m² of collector, in W/(K·m²). */
export const EXCHANGER_W_PER_K_M2 = 100;
/** Eq. 2273 (p. 1293): Δθreg of a kit, in K. */
export const KIT_START_DIFFERENCE_K = 2;
/** The 0.8 of Eq. 2266 (p. 1293). */
const KIT_AREA_FACTOR = 0.8;

/** Eq. 1966 (p. 1168). The larger root: the smaller one lies below every temperature around the loop. */
function meanLoopTemperature(loop: SolarLoop, at: SolarLoopConditions): number {
  const { areaM2: area, linearLossWPerM2K: a1, quadraticLossWPerM2K2: a2, outdoorPipeLossWPerK: out,
    indoorPipeLossWPerK: indoor, exchangerWPerK: exchanger } = loop;
  // Written for x = θm − θe, which gives the same equation without the terms in θe².
  const linear = a1 + (out + indoor + exchanger) / area;
  const gain = loop.opticalEfficiency * at.irradianceWPerM2 * loop.angleFactor +
    (PUMP_HEAT_SHARE * loop.pumpPowerW + indoor * (at.indoorC - at.outdoorC) + exchanger * (at.tankC - at.outdoorC)) / area;
  if (a2 === 0) return at.outdoorC + gain / linear;
  const discriminant = linear ** 2 + 4 * a2 * gain;
  if (!(discriminant >= 0)) throw new Error('Solar loop Eq. 1966 has no temperature: the tank is far colder than the outdoor air.');
  // The form without a difference of nearly equal numbers.
  return at.outdoorC + 2 * gain / (linear + Math.sqrt(discriminant));
}

/** K. The mean along the exchanger of a tank at its maximum can lie a rounding below that maximum. */
const ROUNDING_K = 1e-9;

/** AMB-122. One hour of the loop. The pump runs for the whole hour or not at all (pp. 1168–1170). */
export function solarLoopHour(loop: SolarLoop, at: SolarLoopConditions): SolarLoopHour {
  for (const [name, value] of Object.entries(at)) {
    if (!Number.isFinite(value)) throw new Error(`Solar loop ${name} must be finite.`);
  }
  if (at.irradianceWPerM2 < 0) throw new Error('Solar loop irradianceWPerM2 cannot be negative.');
  const loopC = meanLoopTemperature(loop, at);
  const heatWh = loop.exchangerWPerK * (loopC - at.tankC); // Eq. 1965, over one hour
  const riseK = (2 * heatWh + loop.outdoorPipeLossWPerK * (loopC - at.outdoorC) +
    loop.indoorPipeLossWPerK * (loopC - at.indoorC) - PUMP_HEAT_SHARE * loop.pumpPowerW) /
    (2 * LOOP_FLOW_W_PER_K_M2 * loop.areaM2); // Eq. 1969
  const state = at.tankC >= at.tankMaximumC - ROUNDING_K ? 'TANK_AT_ITS_MAXIMUM' // AMB-123
    : riseK < loop.startDifferenceK ? 'TOO_LITTLE_SUN' : 'RUNNING'; // Eq. 1970
  const running = state === 'RUNNING';
  return { state, heatWh: running ? heatWh : 0, pumpWh: running ? loop.pumpPowerW : 0, loopC, riseK };
}

/** Results of the test of the whole kit, NF EN 12976-2 with ISO 9459-5 (p. 1292). */
export interface SolarKit {
  /** Aperture area of the collectors, A. */
  readonly collectorAreaM2: number;
  /** AC*, the equivalent collector area found by the test. */
  readonly equivalentAreaM2: number;
  /** UC*, the loss of the collectors for each m² of the equivalent area. */
  readonly equivalentLossWPerM2K: number;
  /** Pnp, the nominal power of the pump. */
  readonly pumpPowerW: number;
  /** Vtot, the volume of the tank. */
  readonly tankVolumeLitres: number;
  /** US, the loss of the tank. */
  readonly tankLossWPerK: number;
  /** faux, the share of the volume that the backup heats. */
  readonly backupShare: number;
}

/** A value of the kit that §9.23 cannot take, with the field it stands in. */
export class SolarKitError extends Error {
  constructor(readonly field: keyof SolarKit, message: string) {
    super(message);
    this.name = 'SolarKitError';
  }
}

function requireKit(kit: SolarKit): void {
  const refuse = (field: keyof SolarKit, message: string): never => { throw new SolarKitError(field, message); };
  for (const field of ['collectorAreaM2', 'equivalentAreaM2', 'equivalentLossWPerM2K', 'pumpPowerW', 'tankLossWPerK'] as const) {
    if (!Number.isFinite(kit[field]) || kit[field] < 0) refuse(field, 'Give a number of at least 0 from the report of the test.');
  }
  if (!Number.isFinite(kit.tankVolumeLitres) || kit.tankVolumeLitres <= 0) refuse('tankVolumeLitres', 'Give the volume of the tank in litres.');
  if (!(kit.backupShare > 0 && kit.backupShare < 1)) {
    refuse('backupShare', 'Give the share of the tank that the electric element heats, between 0 and 1 and neither of them. ' +
      'The test calls it f_aux. A tank without an element inside is not offered.');
  }
  if (kit.collectorAreaM2 === 0) {
    if (kit.equivalentAreaM2 !== 0) refuse('equivalentAreaM2', 'Without collectors the equivalent area is 0 too.');
    return;
  }
  if (kit.pumpPowerW === 0) {
    refuse('pumpPowerW', 'Give the power of the pump. §9.23 covers forced circulation only (p. 1290), so a kit without a pump cannot be calculated.');
  }
  if (kit.equivalentAreaM2 > KIT_AREA_FACTOR * kit.collectorAreaM2) {
    refuse('equivalentAreaM2', 'The equivalent area is more than 0.8 times the area of the collectors. ' +
      'That is an optical efficiency above 1 (Eq. 2266, Table 308), so one of the two values is wrong.');
  }
}

/** Eqs. 2263 to 2273 (pp. 1292–1293): the loop of a tested kit. Undefined without collectors. */
export function solarKitLoop(kit: SolarKit): SolarLoop | undefined {
  requireKit(kit);
  const { collectorAreaM2: areaM2, pumpPowerW } = kit;
  if (areaM2 === 0) return undefined;
  const opticalEfficiency = kit.equivalentAreaM2 / (KIT_AREA_FACTOR * areaM2);
  return Object.freeze({ areaM2, opticalEfficiency, linearLossWPerM2K: kit.equivalentLossWPerM2K * opticalEfficiency,
    quadraticLossWPerM2K2: 0, angleFactor: 1, outdoorPipeLossWPerK: 0, indoorPipeLossWPerK: 0,
    exchangerWPerK: EXCHANGER_W_PER_K_M2 * areaM2, pumpPowerW, startDifferenceK: KIT_START_DIFFERENCE_K });
}
