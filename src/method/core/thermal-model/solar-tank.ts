/**
 * A tank that the sun warms from below, with an electric element for its upper part.
 * Page numbers are those of the PDF of Annexe III: the tank §9.9 (pp. 1087–1097), the thermostat of a backup
 * §9.10 (pp. 1100–1110) and the order of the hour §9.14 (pp. 1153–1163). AMB-124 to AMB-127.
 */
import { scenarioTime } from '../calendar/conventional-calendar.js';
import { celsius, celsiusToKelvin, type Kelvin } from '../../utils/units.js';
import type { DhStorageTemperatures } from './dh-joule-storage.js';
import { programmingAllows } from './dh-indirect-hp-storage.js';

/** Table 281 (p. 1090): heat of one litre of water, in Wh/(L·K). */
const HEAT_WH_PER_LITRE_K = 1.163;
/** Eq. 1948 (p. 1156): set temperature of a tank for hot water only. */
export const SOLAR_TANK_SETPOINT_C = 55;
/** P. 1092: every zone before the first hour. */
export const SOLAR_TANK_FIRST_WATER_C = 50;
/** Table 281 (p. 1087) and p. 1091: f_aux is the share of the two upper zones, with the element in the third (AMB-125). */
const ELEMENT_ZONE = 3;
/** A limit of the arithmetic only, in Wh and in K. */
const ROUNDING = 1e-9;

export interface SolarTank {
  readonly volumeLitres: number;
  /** Certified UA of the tank, in W/K. */
  readonly lossWPerK: number;
  readonly maximum: Kelvin;
  /** Share of the volume that the element heats, f_aux. */
  readonly backupShare: number;
  /** Height of the top of the solar exchanger, as a share of the height of the tank. 0 counts only the lowest zone. */
  readonly exchangerHeightShare: number;
  readonly elementPowerW: number;
  readonly programming: 'PERMANENT' | 'NIGHT_ONLY' | 'DAY_ONLY';
  readonly hysteresisK: number;
}

export interface SolarTankState {
  /** Ends of the hour before, from the lowest zone up. */
  readonly temperatures: DhStorageTemperatures;
  /** The sensor of the element one hour earlier still, θréf(h−2). */
  readonly olderSensor: Kelvin;
  /** Hot water asked but not yet drawn. */
  readonly owedWh: number;
}

export interface SolarTankInput {
  /** The hour that ends then, from 1. */
  readonly endHour: number;
  readonly ambient: Kelvin;
  readonly coldWater: Kelvin;
  /** Temperature that the pipes to the taps need. A cooler tank gives nothing. */
  readonly departure: Kelvin;
  readonly askedWh: number;
  /** Heat of the sun for the temperature of the water along the exchanger. */
  readonly sun: (alongTheExchanger: Kelvin) => number;
}

type Four = readonly [number, number, number, number];
const four = (value: (zone: number) => number): Four => [value(0), value(1), value(2), value(3)];
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

export function prepareSolarTank(tank: SolarTank) {
  const { volumeLitres, backupShare: share, maximum } = tank;
  // P. 1091: V3 = V4 = f_aux·Vtot/2, and V1 = V2 share the rest.
  const shares = four(zone => (zone < 2 ? 1 - share : share) / 2);
  const litres = four(zone => shares[zone] * volumeLitres);
  const capacity = four(zone => litres[zone] * HEAT_WH_PER_LITRE_K);
  const smallest = Math.min(...litres);
  const setpoint = celsiusToKelvin(celsius(SOLAR_TANK_SETPOINT_C));
  const passes = Math.floor(2 / Math.min(share, 1 - share)); // Eq. 1950 (p. 1157)

  /** Eqs. 1778 and 1779 (pp. 1094–1095): warmer water does not stay below cooler water, and no zone passes the maximum. */
  const settle = (before: Four): { readonly after: Four; readonly shedWh: number } => {
    const layers: { mean: number; capacity: number; zones: number }[] = [];
    before.forEach((mean, zone) => {
      let layer = { mean, capacity: capacity[zone], zones: 1 };
      for (let below = layers.at(-1); below !== undefined && below.mean > layer.mean; below = layers.at(-1)) {
        layers.pop();
        const together = below.capacity + layer.capacity;
        layer = { mean: layer.mean + (below.mean - layer.mean) * below.capacity / together, capacity: together, zones: below.zones + layer.zones };
      }
      layers.push(layer);
    });
    const after = layers.flatMap(({ mean, zones }) => Array.from({ length: zones }, () => Math.min(mean, maximum)));
    return { after: four(zone => after[zone]), shedWh: sum(layers.map(({ mean, capacity: heat }) => Math.max(0, mean - maximum) * heat)) };
  };

  /** Eqs. 1773 and 1776 (pp. 1093–1094) with 1793 to 1799 (pp. 1105–1106): the water moves up while hot water leaves at the top. */
  const draw = (start: Four, wantedWh: number, input: SolarTankInput) => {
    let water = start, owedWh = wantedWh, litresDrawn = 0, shedWh = 0;
    for (let pass = 0; pass < passes && owedWh > 0 && water[3] > input.departure && water[3] > input.coldWater; pass++) {
      const perLitre = HEAT_WH_PER_LITRE_K * (water[3] - input.coldWater);
      const drawn = Math.min(owedWh / perLitre, smallest);
      const from = water;
      const settled = settle(four(zone => from[zone] + ((zone === 0 ? input.coldWater : from[zone - 1]) - from[zone]) * drawn / litres[zone]));
      const left = owedWh - drawn * perLitre;
      owedWh = Math.abs(left) < ROUNDING ? 0 : left;
      litresDrawn += drawn;
      shedWh += settled.shedWh;
      water = settled.after;
    }
    return { water, owedWh, litresDrawn, shedWh };
  };

  /** Pp. 1096–1097: the zones along the exchanger, each as the mean of before and after the draws. */
  const alongTheExchanger = (before: Four, after: Four): Kelvin => {
    const mean = four(zone => (before[zone] + after[zone]) / 2);
    const reached = four(zone => Math.max(0, Math.min(shares[zone], tank.exchangerHeightShare - sum(shares.slice(0, zone)))));
    const height = sum(reached);
    return (height === 0 ? mean[0] : sum(mean.map((value, zone) => value * reached[zone])) / height) as Kelvin;
  };

  /** Eqs. 1810 to 1813 (pp. 1109–1110). The sensor is read at the start of the hour, against the hour before it (AMB-126). */
  const elementMayRun = (state: SolarTankState, input: SolarTankInput, drawn: boolean): boolean => {
    const sensor = state.temperatures[ELEMENT_ZONE - 1];
    const cold = sensor < setpoint - tank.hysteresisK;
    const warming = sensor < setpoint && state.olderSensor < sensor;
    return programmingAllows(tank.programming, scenarioTime(input.endHour - 1).hourOfDay) && (drawn || cold || warming);
  };

  const hour = (state: SolarTankState, input: SolarTankInput) => {
    const start: Four = state.temperatures;
    const drawn = draw(start, input.askedWh + state.owedWh, input);
    const exchanger = alongTheExchanger(start, drawn.water);
    const sunWh = input.sun(exchanger);
    // Eqs. 1769 and 1770 (p. 1092): losses of the temperatures at the start of the hour, once, in the step of the sun (AMB-127).
    const lossWh = four(zone => tank.lossWPerK * shares[zone] * (start[zone] - input.ambient));
    const warmed = settle(four(zone => drawn.water[zone] + ((zone === 0 ? sunWh : 0) - lossWh[zone]) / capacity[zone]));
    const active = elementMayRun(state, input, drawn.litresDrawn > 0);
    // Eq. 1815 (p. 1110) for the zones from the element up. The losses are already taken.
    const requestedWh = active ? Math.max(0, sum(warmed.after.map((value, zone) =>
      zone < ELEMENT_ZONE - 1 ? 0 : capacity[zone] * (setpoint - value)))) : 0;
    const elementWh = Math.min(requestedWh, tank.elementPowerW);
    const heated = settle(four(zone => warmed.after[zone] + (zone === ELEMENT_ZONE - 1 ? elementWh / capacity[zone] : 0)));
    // In exact arithmetic a full charge ends at the set temperature, where the thermostat decides.
    const end = four(zone => Math.abs(heated.after[zone] - setpoint) < ROUNDING ? setpoint : heated.after[zone]);
    const next: SolarTankState = { temperatures: end as unknown as DhStorageTemperatures,
      olderSensor: start[ELEMENT_ZONE - 1] as Kelvin, owedWh: drawn.owedWh };
    const shedWh = drawn.shedWh + warmed.shedWh + heated.shedWh;
    const standingLossWh = sum(lossWh), deliveredWh = input.askedWh + state.owedWh - drawn.owedWh;
    const storedWh = sum(end.map((value, zone) => (value - start[zone]) * capacity[zone]));
    return { next, exchanger, litresDrawn: drawn.litresDrawn, deliveredWh, standingLossWh, sunWh,
      element: { active, requestedWh, suppliedWh: elementWh }, shedWh, storedWh,
      /** 0 but for rounding: what the tank gained less what came in, plus what went out. */
      residualWh: storedWh - sunWh - elementWh + deliveredWh + standingLossWh + shedWh };
  };

  const first = celsiusToKelvin(celsius(SOLAR_TANK_FIRST_WATER_C));
  const start: SolarTankState = { temperatures: [first, first, first, first], olderSensor: first, owedWh: 0 };
  return Object.freeze({ start, hour, passes, litres });
}
