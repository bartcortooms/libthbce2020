// The energy of a whole building, from the years of its zones or groups. Each of those is the year of an average home, so
// everything is counted once for each home. The hours of the parts are added up here, in the worker, and only the sums go
// to the page: the records behind them take some hundred times as much room.
import { curvesOf } from './curves.ts'
import { computed } from './figures.ts'
import type { Report, StudyDeclaration, ZonesReport } from '../../dist/index.js'
import type { AnnualReport, Computed, Curves, EnergyCurves, EnergyRun, Series } from './types.ts'

/** One zone or group: its year, and how many homes that counts for. */
export interface Member {
  report: Report
  homes: number
}
export const homesIn = ({ building }: Pick<StudyDeclaration, 'building'>) =>
  building.zones[0].dwellingInfo?.numberOfDwellings ?? 1

/** What makes the heat of a building, as far as its picture names it. */
export interface Machines {
  /** One boiler, heat pump or substation serves all of its homes. */
  common: boolean
  heating: readonly string[]
  water: readonly string[]
  /** Electric heaters stand beside it. */
  heaters: boolean
  /** The hot water waits in a tank. */
  stored: boolean
}
export type Amounts = Pick<AnnualReport, 'cep' | 'cepNr' | 'finalEnergy'>

type Primary = Computed<'cep'>['detail']
type Annual = Computed<'finalEnergy'>['detail']['annual']
type Values = Readonly<Record<string, number>>
/** The records of all members as one: each value times the weight of its member. */
function added(list: readonly (readonly [values: Values | undefined, weight: number])[]) {
  const total: Record<string, number> = {}
  for (const [values = {}, weight] of list)
    for (const [key, value] of Object.entries(values))
      if (typeof value === 'number') total[key] = (total[key] ?? 0) + weight * value
  return total
}
type ByCarrier = Readonly<Record<string, { factor?: number; byPost?: Values; importedByPost?: Values } | undefined>>
/** Amounts for each m² of the building. `shares` are the parts of its area. */
function carriersOf(list: readonly ByCarrier[], shares: readonly number[], posts: 'byPost' | 'importedByPost') {
  const names = [...new Set(list.flatMap(item => Object.keys(item)))]
  return Object.fromEntries(
    names.map(name => [
      name,
      {
        factor: list.find(item => item[name])![name]!.factor,
        [posts]: added(list.map((item, i) => [item[name]?.[posts], shares[i]]))
      }
    ])
  )
}
/** The summer allowance of each part has its own DH behind it: of several only the sum can be said. */
function allowanceOf(details: readonly Primary[], shares: readonly number[]) {
  if (details.length === 1) return details[0].coolingForfait
  const own = details.find(({ coolingForfait }) => !('status' in coolingForfait))
  if (!own) return details[0].coolingForfait
  return {
    lowerThreshold: (own.coolingForfait as { lowerThreshold: number }).lowerThreshold,
    finalKwhPerM2: details.reduce((sum, { coolingForfait }, i) => sum + shares[i] * coolingForfait.finalKwhPerM2, 0)
  }
}
function primaryOf(details: readonly Primary[], areas: readonly number[]) {
  const all = areas.reduce((sum, area) => sum + area, 0),
    shares = areas.map(area => area / all),
    [first] = details
  return {
    edition: first.edition,
    referenceSurface: { ...first.referenceSurface, value: all },
    byCarrier: carriersOf(
      details.map(({ byCarrier }) => byCarrier as ByCarrier),
      shares,
      'byPost'
    ),
    physicalFinal: {
      byCarrier: carriersOf(
        details.map(({ physicalFinal }) => physicalFinal.byCarrier as ByCarrier),
        shares,
        'importedByPost'
      )
    },
    coolingForfait: allowanceOf(details, shares)
  }
}
function machinesOf(years: readonly Computed<'finalEnergy'>['detail'][], common: boolean): Machines {
  const each = (read: (year: (typeof years)[number]) => string) => [...new Set(years.map(read))]
  return {
    common,
    heating: each(({ executedEquipment }) => String(executedEquipment.heating)),
    water: each(({ executedEquipment }) => String(executedEquipment.domesticHotWater)),
    heaters: years.some(({ annual }) => Boolean(annual.electricHeaters)),
    stored: years.some(({ annual }) => Boolean(annual.tankCharge))
  }
}
const isWhole = <Item extends { readonly status: string }>(
  list: readonly (Item | undefined)[]
): list is Extract<Item, { status: 'computed' }>[] => list.every(item => computed(item))

/** The figures of a building with what they are made of, in the words of the report of one home. */
export function amountsOf(
  { cep, cepNr, finalEnergy }: Pick<ZonesReport, 'cep' | 'cepNr' | 'finalEnergy'>,
  members: readonly Member[],
  /** Whether one plant serves all members, or their machines where these are already named. */
  made: boolean | Machines
): Amounts {
  const measures = {
    cep: members.map(({ report }) => report.cep),
    cepNr: members.map(({ report }) => report.cepNr),
    final: members.map(({ report }) => report.finalEnergy)
  }
  if (!isWhole(measures.cep) || !isWhole(measures.cepNr) || !isWhole(measures.final))
    return { cep, cepNr, finalEnergy } as unknown as Amounts
  const areas = measures.cep.map(({ detail }, i) => members[i].homes * detail.referenceSurface.value),
    years = measures.final.map(({ detail }) => detail),
    sum = (read: (annual: Annual) => object | undefined) =>
      added(years.map(({ annual }, i) => [read(annual) as Values | undefined, members[i].homes])),
    annual = {
      heatingNeed: sum(year => year.heatingNeed),
      ...(years.some(({ annual: { photovoltaic } }) => photovoltaic)
        ? { photovoltaic: sum(year => year.photovoltaic) }
        : {})
    }
  return {
    cep: {
      ...cep,
      detail: primaryOf(
        measures.cep.map(({ detail }) => detail),
        areas
      )
    },
    cepNr: {
      ...cepNr,
      detail: primaryOf(
        measures.cepNr.map(({ detail }) => detail),
        areas
      )
    },
    finalEnergy: {
      ...finalEnergy,
      detail: { annual, machines: typeof made === 'object' ? made : machinesOf(years, made) }
    }
  } as unknown as Amounts
}
/** What makes the heat, when the energy of a year is that of a whole building. Nothing for a home, or an average one. */
export const machinesIn = ({ report }: Pick<EnergyRun, 'report'>) =>
  (report.finalEnergy.detail as { machines?: Machines }).machines

// ---- Hour by hour
/** A temperature has no sum. What a ground or a cooled floor does is told of one home alone. */
const unsummed = /^(out|inside|tank|ground.+|floor.+)$/
/** The curves of a building: those of its members, added up. */
export const energyOf = (members: readonly Member[]): EnergyCurves =>
  curvesTogether(
    members.map(({ report, homes }) => [
      curvesOf({ bbio: [], comfort: [], energy: report.hours.energy }).energy!,
      homes
    ])
  )
/** The curves of each part, as many times as it counts. */
export function curvesTogether(list: readonly (readonly [energy: EnergyCurves, homes: number])[]): EnergyCurves {
  const total: Record<string, Series> = {}
  for (const [energy, homes] of list) {
    total.out ??= energy.out
    for (const [name, values] of Object.entries(energy) as [string, Series][]) {
      if (unsummed.test(name)) continue
      const series = (total[name] ??= new Float32Array(values.length))
      for (let hour = 0; hour < values.length; hour++) series[hour] += homes * values[hour]
    }
  }
  return total as unknown as EnergyCurves
}
/** What a common plant uses for other buildings and gives them. Their light and their fans are not on it. */
export function othersOf(members: readonly Member[]): NonNullable<Curves['others']> {
  const energy = energyOf(members)
  return Object.fromEntries(
    Object.entries(energy).filter(([name]) => /^(given|waterGiven|ground)$|\.(heating|water)$/.test(name))
  ) as NonNullable<Curves['others']>
}
