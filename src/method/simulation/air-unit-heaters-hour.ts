/** AMB-115: one hour of the electric heaters that stand beside an air unit, each with its own generation. */
import { airUnitHeaters, resolveAirUnitWithHeaters, shareAirUnitHeating, type AirUnitHeatedPart,
  type AirUnitWithHeatersEmitterInput, type DhAirGroupEmitterInput } from '../core/thermal-model/air-unit-with-heaters.js';
import { type WattHours, wattHours } from '../utils/units.js';
import { advanceElectricGeneration, electricGenerationStart, type ElectricEmitterPredecessor } from './electric-emitter-hour.js';

/** What each heater still owes, kept from one hour to the next. */
export type AirUnitHeatersState = { readonly [part in AirUnitHeatedPart]?: ElectricEmitterPredecessor };
export interface AirUnitHeaterLedger {
  readonly fresh: WattHours;
  readonly requested: WattHours;
  readonly supplied: WattHours;
  readonly consumed: WattHours;
  readonly remaining: WattHours;
}
export type AirUnitHeatersLedger = { readonly [part in AirUnitHeatedPart]?: AirUnitHeaterLedger };

/** Totals of the heaters over a month or the year, already inside the heating service and its electricity. */
export type AirUnitHeatersPeriod = { [part in AirUnitHeatedPart]?: { fresh: WattHours; supplied: WattHours; consumed: WattHours } };

const partOf = (entries: readonly (readonly [AirUnitHeatedPart, unknown])[]) => Object.fromEntries(entries);
export const isAirUnitWithHeaters = (emitter: { readonly kind: string }): emitter is AirUnitWithHeatersEmitterInput =>
  emitter.kind === 'NON_DUCTED_AIR_UNIT_AND_ELECTRIC_HEATERS';

/** Prepare the heaters once. Undefined for a house without them. */
export function prepareAirUnitHeaters(emitter: { readonly kind: string } | DhAirGroupEmitterInput) {
  if (!isAirUnitWithHeaters(emitter)) return undefined;
  const { shares } = resolveAirUnitWithHeaters(emitter), heaters = airUnitHeaters(emitter);
  return {
    /** The state at hour zero, or the state of a resumed year. Its owner and hour are checked when the hour advances. */
    start(state: AirUnitHeatersState | undefined, endHour: number): AirUnitHeatersState {
      if (state !== undefined) return state;
      if (endHour !== 0) throw new Error('A year with electric heaters beside an air unit resumes with what each of them still owes.');
      return partOf(heaters.map(([part, { generator }]) => [part, electricGenerationStart(generator)]));
    },
    unitRequest: (request: WattHours): WattHours => shareAirUnitHeating(shares, request).unit,
    advance(hour: { readonly endHour: number; readonly freshRequest: WattHours; readonly authorized: boolean }, previous: AirUnitHeatersState) {
      const asked = shareAirUnitHeating(shares, hour.freshRequest);
      const hours = heaters.map(([part, { generator }]) => [part, advanceElectricGeneration(generator,
        { ...hour, freshRequest: asked[part], previous: previous[part] })] as const);
      const sum = (key: keyof AirUnitHeaterLedger) => wattHours(hours.reduce((total, [, ledger]) => total + ledger[key], 0));
      return {
        next: partOf(hours.map(([part, { next }]) => [part, next])) as AirUnitHeatersState,
        ledger: partOf(hours.map(([part, { fresh, requested, supplied, consumed, remaining }]) =>
          [part, { fresh, requested, supplied, consumed, remaining }])) as AirUnitHeatersLedger,
        requested: sum('requested'), supplied: sum('supplied'), consumed: sum('consumed'), remaining: sum('remaining'),
      };
    },
  };
}

/** What the heaters still owe at the opening of a period. */
export const airUnitHeatersOpening = (state: AirUnitHeatersState | undefined): number =>
  Object.values(state ?? {}).reduce((total, { remainingEnergy }) => total + remainingEnergy, 0);

/** Add an hour to a period. The first hour names the heaters. */
export function accumulateAirUnitHeaters(period: { electricHeaters?: AirUnitHeatersPeriod }, row: { readonly electricHeaters?: AirUnitHeatersLedger }): void {
  if (row.electricHeaters === undefined) {
    if (period.electricHeaters !== undefined) throw new Error('Th-C period and hour must agree on the electric heaters beside the air unit.');
    return;
  }
  const heaters = period.electricHeaters ??= {};
  for (const [part, hour] of Object.entries(row.electricHeaters) as [AirUnitHeatedPart, AirUnitHeaterLedger][]) {
    const sum = heaters[part] ??= { fresh: wattHours(0), supplied: wattHours(0), consumed: wattHours(0) };
    for (const key of ['fresh', 'supplied', 'consumed'] as const) sum[key] = wattHours(sum[key] + hour[key]);
  }
}
