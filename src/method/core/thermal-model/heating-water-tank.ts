/**
 * AMB-499: a tank of heating water, with a plate exchanger beside it in which the hot water is made (Annexe III §9.12, pp. 1124–1141).
 * The readings are those of the specification: `exchanger-for-hot-water`, `flow-of-hot-water-draws`, `tank-draw-through-an-exchanger` and `tank-that-keeps-a-loop-warm`.
 */

/** The exchanger beside the tank and the pump between them (Table 286, p. 1126). */
export interface HotWaterPlateExchanger {
  readonly kind: 'PLATE_EXCHANGER_BESIDE_TANK';
  /** `PechECS`: the power in the test of p. 1133, in watts. */
  readonly nominalPowerW: number;
  /** `qv_prim_nom`: the nominal flow on the side of the tank. */
  readonly nominalFlowM3PerHour: number;
  /** `Type_Circulateur_Prep_ECS`. `minimumFlow` is `Mod_min`, a part of the nominal flow, 0.3 by default. */
  readonly pump: { readonly speed: 'CONSTANT' } | { readonly speed: 'VARIABLE'; readonly minimumFlow: number };
  /** `Pw_circ_prim_nom`: the pump at its nominal flow. */
  readonly pumpPowerW: number;
  /** `Pw_circ_prim_RB`: the same pump while the tank warms the hot water loop. */
  readonly loopPumpPowerW: number;
}

/** Table 286, p. 1128. The tank itself counts 1 kg/L (Table 281). */
const WATER_WH_PER_M3_K = 998 * 1.163;
/** Table 288, p. 1133: the temperature at which such a tank is kept. */
const SETPOINT_C = { ONE_HOME: 55, SEVERAL_HOMES: 60 } as const;
/** P. 1133: a smaller tank counts as one for a single home. */
const LITRES_OF_SEVERAL_HOMES = 500;
/** The test of the exchanger (Eq. 1876, p. 1134). */
const TEST_COLD_C = 15, TEST_DROP_K = 5;
/** AMB-645: what the tank owes counts as draws, and the loop takes what the top zone can give. */
export type TankExchangerByWhatIsOwed = 'OWN_HYPOTHESIS:TANK_EXCHANGER_BY_WHAT_IS_OWED';
/** One draw is 6 L/min of water at 40 °C for 8 minutes (p. 1130), or 0.13 h (p. 1131). */
const TAP_C = 40, LITRES_PER_DRAW = 48, FLOW_OF_DRAW_M3H = 0.36, HOURS_OF_DRAW = 0.13;
/** A whole number of draws may not become one more by the rounding of a division. */
const ROUNDING = 1e-9;
/** Pp. 1140 and 1145: the calculation stops when heat is owed for more hours than this on end. */
export const LONGEST_OWED_HOURS = 12;

const KEYS = ['kind', 'nominalPowerW', 'nominalFlowM3PerHour', 'pump', 'pumpPowerW', 'loopPumpPowerW'];
const amount = (value: unknown, lowest: 'ZERO' | 'ABOVE_ZERO') => typeof value === 'number' && Number.isFinite(value) && (lowest === 'ZERO' ? value >= 0 : value > 0);

function pumpIssue(pump: HotWaterPlateExchanger['pump'] | undefined): string | undefined {
  if (pump?.speed === 'CONSTANT') return Object.keys(pump).length === 1 ? undefined : 'a pump of constant speed has nothing but its speed.';
  if (pump?.speed !== 'VARIABLE') return 'choose a CONSTANT or a VARIABLE speed.';
  return amount(pump.minimumFlow, 'ZERO') && pump.minimumFlow <= 1 ? undefined : 'give minimumFlow as a part of the nominal flow, from 0 to 1. The text takes 0.3.';
}
function requireExchanger(raw: HotWaterPlateExchanger): void {
  const fail = (key: string, message: string) => { throw new Error(`exchangerForHotWater.${key}: ${message}`); };
  const unknown = Object.keys(raw).find(key => !KEYS.includes(key));
  if (unknown !== undefined) fail(unknown, 'unknown field of an exchanger beside a tank.');
  if (raw.kind !== 'PLATE_EXCHANGER_BESIDE_TANK') fail('kind', 'only a plate exchanger beside the tank is calculated, not a coil inside it.');
  for (const key of ['nominalPowerW', 'nominalFlowM3PerHour'] as const) if (!amount(raw[key], 'ABOVE_ZERO')) fail(key, 'give a number above 0.');
  for (const key of ['pumpPowerW', 'loopPumpPowerW'] as const) if (!amount(raw[key], 'ZERO')) fail(key, 'give a number from 0 up.');
  const issue = pumpIssue(raw.pump);
  if (issue !== undefined) fail('pump', issue);
}

/** Eqs. 1890 and 1891: two flows in opposite directions. */
const effectiveness = (units: number, ratio: number) => {
  if (ratio === 1) return units / (units + 1);
  const left = Math.exp(-units * (1 - ratio));
  return (1 - left) / (1 - ratio * left);
};

/** Who draws from the tank, by the words under Table 288 (p. 1133). */
export const drawersOf = (homes: number, litres: number): keyof typeof SETPOINT_C => homes > 1 && litres >= LITRES_OF_SEVERAL_HOMES ? 'SEVERAL_HOMES' : 'ONE_HOME';
/** Table 288. */
export const setpointOf = (drawers: keyof typeof SETPOINT_C): 55 | 60 => SETPOINT_C[drawers];

/** Eqs. 1876 to 1882, solved for the heat that the exchanger passes for each degree, in W/K. */
export function preparePlateExchanger(raw: HotWaterPlateExchanger, drawers: keyof typeof SETPOINT_C) {
  requireExchanger(raw);
  const setpointC = SETPOINT_C[drawers], warming = setpointC - TEST_DROP_K - TEST_COLD_C, tankFlow = raw.nominalFlowM3PerHour;
  const waterFlow = raw.nominalPowerW / (WATER_WH_PER_M3_K * warming), smallest = Math.min(waterFlow, tankFlow), ratio = smallest / Math.max(waterFlow, tankFlow);
  const reached = warming / (setpointC - TEST_COLD_C) * waterFlow / smallest; // Eq. 1877, by the smaller flow as in Eq. 1892.
  if (reached >= 1) throw new Error('exchangerForHotWater.nominalFlowM3PerHour: with so little water of the tank no exchanger can give its nominal power.');
  const units = ratio === 1 ? reached / (1 - reached) : Math.log((1 - reached * ratio) / (1 - reached)) / (1 - ratio);
  return Object.freeze({ ...raw, setpointC, waterFlowM3PerHour: waterFlow, transferWPerK: units * WATER_WH_PER_M3_K * smallest });
}
export type PreparedPlateExchanger = ReturnType<typeof preparePlateExchanger>;

/** The last draw. Heat that is still owed in an hour without one is made at its flow (p. 1108). */
export interface LastDraw { readonly litres: number; readonly coldC: number; readonly departureC: number }
export const NO_DRAW_YET: LastDraw = Object.freeze({ litres: 0, coldC: 15, departureC: 55 });

/** §9.12.3.1: how fast the hot water runs, and for how long. `tapLitres` is the water at 40 °C of the hour. */
export function flowOfDraws(tapLitres: number, coldC: number, departureC: number, before: LastDraw) {
  const last: LastDraw = tapLitres > 0 ? { litres: tapLitres * (TAP_C - coldC) / (departureC - coldC), coldC, departureC } : before;
  const hotPart = (TAP_C - last.coldC) / (last.departureC - last.coldC); // Eq. 1866
  const draws = Math.max(1, Math.ceil(last.litres / (LITRES_PER_DRAW * hotPart) - ROUNDING)); // Eqs. 1867 and 1868, rounded up as the sentence above them says
  const together = draws === 1 ? 1 : 0.8 / Math.sqrt(draws - 1); // Eq. 1871
  return { last, flowM3PerHour: draws * FLOW_OF_DRAW_M3H * hotPart * together, hours: draws === 1 ? 2 * HOURS_OF_DRAW : Math.min(1, draws * together * HOURS_OF_DRAW) };
}

/** AMB-645: the same for the hot water and the heat owed from before, here as `litres` of hot water. To the nearest number of draws, each of 8 minutes. */
export function flowOfOwedDraws(litres: number, coldC: number, departureC: number) {
  const last: LastDraw = { litres, coldC, departureC };
  if (litres <= 0) return { last, flowM3PerHour: 0, hours: 0 };
  const hotPart = (TAP_C - coldC) / (departureC - coldC), draws = Math.max(1, Math.round(litres / (LITRES_PER_DRAW * hotPart))), together = draws === 1 ? 1 : 0.8 / Math.sqrt(draws - 1);
  return { last, flowM3PerHour: draws * FLOW_OF_DRAW_M3H * hotPart * together, hours: Math.min(1, draws * together * LITRES_PER_DRAW / 1000 / FLOW_OF_DRAW_M3H) };
}
/** Eqs. 1886 to 1892 and 1907 to 1908: how warm the tank must be, and what the pump uses. */
export function plateExchangerHour({ pump, nominalFlowM3PerHour, waterFlowM3PerHour, transferWPerK, pumpPowerW }: Pick<PreparedPlateExchanger, 'pump' | 'nominalFlowM3PerHour' | 'waterFlowM3PerHour' | 'transferWPerK' | 'pumpPowerW'>,
  { last: { coldC, departureC }, flowM3PerHour: waterFlow, hours }: ReturnType<typeof flowOfDraws>, askedWh: number) {
  const part = pump.speed === 'CONSTANT' ? 1 : Math.max(waterFlow / waterFlowM3PerHour, pump.minimumFlow), tankFlow = part * nominalFlowM3PerHour;
  const smallest = Math.min(waterFlow, tankFlow), reached = effectiveness(transferWPerK / (WATER_WH_PER_M3_K * smallest), smallest / Math.max(waterFlow, tankFlow));
  return { coldC, tankFlow, givesPerK: reached * smallest, neededC: coldC + waterFlow / (reached * smallest) * (departureC - coldC), constantSpeed: pump.speed === 'CONSTANT',
    pumpWh: askedWh > 0 ? Math.min(1, part ** (2 / 3)) * pumpPowerW * hours : 0 };
}

/** Eqs. 1893 to 1903: one pass, in which at most one zone leaves the top of the tank. It comes back cooler, at the bottom. */
export function passThroughExchanger({ coldC, tankFlow, givesPerK, neededC, constantSpeed }: Omit<ReturnType<typeof plateExchangerHour>, 'pumpWh'>, topC: number, missingWh: number, zoneLitres: number) {
  if (topC < neededC) return { litres: 0, returnC: topC, missingWh };
  const entersC = constantSpeed ? neededC : topC, returnC = entersC - givesPerK / tankFlow * (entersC - coldC); // By the flow of the tank side, as in Eqs. 1831 and 1915.
  const perLitre = WATER_WH_PER_M3_K / 1000 * (topC - returnC), litres = Math.min(missingWh / perLitre, zoneLitres);
  return { litres, returnC, missingWh: litres < zoneLitres ? 0 : Math.max(0, missingWh - litres * perLitre) };
}

/** Eqs. 1909 to 1913: the heat for the loop, all of it out of the top zone or none, and the pump for the rest of the hour. */
export function passForLoop({ loopWh, returnC, topC, zoneLitres, drawHours, loopPumpPowerW }:
  { readonly loopWh: number; readonly returnC: number; readonly topC: number; readonly zoneLitres: number; readonly drawHours: number; readonly loopPumpPowerW: number }) {
  if (loopWh <= 0) return { litres: 0, missingWh: 0, pumpWh: 0 };
  const perLitre = WATER_WH_PER_M3_K / 1000 * (topC - returnC), enough = perLitre * zoneLitres >= loopWh;
  return { litres: enough ? Math.min(loopWh / perLitre, zoneLitres) : 0, missingWh: enough ? 0 : loopWh, pumpWh: loopPumpPowerW * (1 - drawHours) };
}
/** AMB-645: as much of the heat for the loop as one zone gives, while the top of the tank is as warm as the water that leaves for the taps. */
export function partForLoop({ loopWh, returnC, topC, zoneLitres, departureC }: { readonly loopWh: number; readonly returnC: number; readonly topC: number; readonly zoneLitres: number; readonly departureC: number }) {
  if (loopWh <= 0 || topC < departureC) return { litres: 0, missingWh: Math.max(0, loopWh) };
  const perLitre = WATER_WH_PER_M3_K / 1000 * (topC - returnC), litres = Math.min(loopWh / perLitre, zoneLitres);
  return { litres, missingWh: litres < zoneLitres ? 0 : Math.max(0, loopWh - litres * perLitre) };
}

/** The hot water that one hour asks of the tank. `requestWh` is all heat with what is owed, `newLoopWh` the heat for the loop of this hour. */
interface AskedOfHeatingWater { readonly requestWh: number; readonly newLoopWh: number; readonly tapLitres: number; readonly coldC: number; readonly departureC: number; readonly before: { readonly lastDraw: LastDraw; readonly owedToLoopWh?: number } | undefined }
/** The draws of the hour and the heat for the loop, by the text or by AMB-645. */
export function askedOfHeatingWater(rule: TankExchangerByWhatIsOwed | undefined, { requestWh, newLoopWh, tapLitres, coldC, departureC, before }: AskedOfHeatingWater) {
  if (rule === undefined) return { flow: flowOfDraws(tapLitres, coldC, departureC, before?.lastDraw ?? NO_DRAW_YET), loopWh: newLoopWh };
  const litres = Math.max(0, requestWh - newLoopWh) / (1.163 * (departureC - coldC));
  return { flow: flowOfOwedDraws(litres, coldC, departureC), loopWh: newLoopWh + (before?.owedToLoopWh ?? 0) };
}
/** The last pass, for the loop, with the pump of the whole hour. By AMB-645 the pump works for the loop alone in an hour in which no water left for the taps. */
export function loopAfterDraws(rule: TankExchangerByWhatIsOwed | undefined, { drawn, drawHours, drawPumpWh, ...asked }:
  Parameters<typeof passForLoop>[0] & { readonly departureC: number; readonly drawn: boolean; readonly drawPumpWh: number }) {
  if (rule === undefined) { const loop = passForLoop({ ...asked, drawHours }); return { ...loop, pumpWh: drawPumpWh + loop.pumpWh }; }
  const loop = partForLoop(asked), { pumpWh } = passForLoop({ ...asked, drawHours: drawn ? drawHours : 0 });
  return { ...loop, pumpWh: (drawn ? drawPumpWh : 0) + pumpWh, owedToLoopWh: loop.missingWh };
}
