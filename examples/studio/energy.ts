// Where the energy of a house comes from and where it goes, for a year or for one hour, whatever its equipment.
// Everything is in Wh. What is taken from the air or the ground and what is lost are differences between calculated quantities.
import { hasLift } from './home-words.ts'
import { tookHouseAir } from './extract-water.ts'
import { L } from './i18n.ts'
import { uses, waterHeatersOf } from './curves.ts'
import { rowsIn, sum, sumOfMonths } from './tools.ts'
import type { Part } from './budget.ts'
import type { Carrier, EnergyCurves, EnergyRun, HeatRun, Run, Series, Use } from './types.ts'

/** The energy behind a carrier in the report of the library. */
export const sourceOf = (carrier: string): Exclude<Carrier, 'sun'> =>
  /gas/i.test(carrier) ? 'gas' : /wood/i.test(carrier) ? 'wood' : /network/i.test(carrier) ? 'network' : 'grid'

export const carriers: Carrier[] = ['grid', 'sun', 'gas', 'wood', 'network']
/** The uses of the energy of this house. */
export const useNames = (house?: unknown): Record<Use, string> => ({
  heating: L('Chauffage', 'Heating'),
  water: L('Eau chaude', 'Hot water'),
  cooling: L('Froid', 'Cooling'),
  light: L('Éclairage', 'Lighting'),
  fans: hasLift(house)
    ? L('Ventilation, pompes et ascenseur', 'Fans, pumps and lift')
    : L('Ventilation et pompes', 'Fans and pumps')
})

/** The curves that the flows are read from. */
type Read = (name: keyof EnergyCurves) => number
/** What the panels make. An hour does not tell apart what the uses of Cep and the other appliances take. */
export interface Panels {
  produced: number
  exported: number
  counted?: number
  others?: number
}
/** All in Wh. `from` is what each carrier gives each use, `given` and `water` the heat made for the rooms and the taps. */
export interface Flows {
  from: Record<Carrier, Record<Use, number>>
  used: Record<Use, number>
  given: number
  water: number
  useful: number
  drawn: number
  hourly: boolean
  sources: Record<Carrier, number>
  air: number
  /** The part of `air` that comes from the air that ventilation takes out of the house, for the hot water. */
  houseAir: number
  /** The same from the ground. A house has one or the other. */
  ground: number
  /** What the collectors of a solar water heater bring into its tank. */
  sunHeat: number
  spent: number
  bought: number
  pipes: number
  tank: number
  pv?: Panels
}
function assemble(read: Read, hourly: boolean, run: EnergyRun): Flows {
  const onGround = Boolean(run.curves.energy.ground),
    from = {} as Flows['from'],
    used = Object.fromEntries(uses.map(use => [use, 0])) as Flows['used']
  for (const carrier of carriers) {
    from[carrier] = {} as Record<Use, number>
    for (const use of uses) {
      const x = Math.max(0, read((carrier + '.' + use) as `${Carrier}.${Use}`))
      from[carrier][use] = x
      used[use] += x
    }
  }
  const total = (carrier: Carrier) => uses.reduce((acc, use) => acc + from[carrier][use], 0)
  const given = read('given'),
    water = read('waterGiven'),
    useful = read('useful'),
    drawn = read('drawn'),
    sunHeat = read('sunHeat')
  // Heat pumps give more heat than the energy they use: the rest comes from outside. Boilers and stoves give less.
  const forWater = Math.max(0, water - sunHeat - used.water),
    free = Math.max(0, given - used.heating) + forWater
  const out = {
    from,
    used,
    given,
    water,
    useful,
    drawn,
    sunHeat,
    hourly,
    sources: Object.fromEntries(carriers.map(carrier => [carrier, total(carrier)])) as Flows['sources'],
    air: onGround ? 0 : free,
    houseAir: tookHouseAir(run) ? forWater : 0,
    ground: onGround ? free : 0,
    spent: Math.max(0, used.heating - given) + Math.max(0, used.water + sunHeat - water)
  } as Flows
  out.bought = out.sources.grid + out.sources.gas + out.sources.wood + out.sources.network
  // Over a year, the heat made and not used is lost. Within an hour the tank and the pipes may keep it for later.
  out.pipes = hourly ? 0 : Math.max(0, given - useful)
  out.tank = hourly ? 0 : Math.max(0, water - drawn)
  return out
}

const kept = new WeakMap<Run, Flows>()
/** The flows of a whole year, from the same hourly curves as the pictures. */
export function annual(run: EnergyRun): Flows {
  if (!kept.has(run)) {
    const s = run.curves.energy,
      out = assemble(name => sum(s[name]), false, run),
      { photovoltaic: pv } = run.report.finalEnergy.detail.annual
    if (pv)
      out.pv = {
        produced: pv.production,
        exported: pv.exported,
        counted: pv.selfConsumedByRegulatoryPosts,
        others: pv.selfConsumedByHouseholdAppliances
      }
    kept.set(run, out)
  }
  return kept.get(run)!
}
const parts = new WeakMap<Run, Map<string, Flows>>()
/** The flows of a part of the year. The months are kept: their scale is asked for at every drawing. */
export function flowsOf(run: EnergyRun, part: Part): Flows {
  if (!Array.isArray(part)) {
    const { from, to } = rowsIn(part)
    return partial(run, series => sum(series, from, to))
  }
  if (!parts.has(run)) parts.set(run, new Map())
  const kept = parts.get(run)!,
    key = part.join()
  if (!kept.has(key))
    kept.set(
      key,
      partial(run, series => sumOfMonths(series, part))
    )
  return kept.get(key)!
}
function partial(run: EnergyRun, within: (series: Series | undefined) => number) {
  const s = run.curves.energy,
    out = assemble(name => within(s[name]), false, run)
  if (s.produced) {
    const produced = within(s.produced),
      exported = within(s.exported)
    out.pv = {
      produced,
      exported,
      counted: out.sources.sun,
      others: Math.max(0, produced - exported - out.sources.sun)
    }
  }
  return out
}
export function hourly(run: EnergyRun, hour: number) {
  const s = run.curves.energy,
    out = assemble(name => s[name]?.[hour] ?? 0, true, run)
  if (s.produced) out.pv = { produced: s.produced[hour], exported: s.exported![hour] }
  return Object.assign(out, {
    owed: s.owed[hour],
    carried: s.carried[hour],
    coldOwed: s.coldOwed?.[hour] ?? 0,
    coldCarried: s.coldCarried?.[hour] ?? 0
  })
}

/** The equipment that makes the heat, named from what the calculation ran. */
export function maker(run: EnergyRun) {
  const kit: { heating?: string; domesticHotWater?: string } =
      (run as { report: Partial<HeatRun['report']> }).report.dh?.detail?.executedEquipment ?? {},
    { heating, domesticHotWater: water } = kit
  const pump = /HEAT_PUMP|AIR_WATER/.test(heating!),
    waterPump = /HEAT_PUMP/.test(water!)
  if (run.report.finalEnergy.detail.annual.electricHeaters)
    return waterPump
      ? L('Pompes et radiateurs', 'Heat pumps and heaters')
      : L('Pompe, radiateurs, ballon', 'Heat pump, heaters, tank')
  if (heating === 'HEAT_PUMP_DOUBLE_SERVICE') return L('Pompe à chaleur', 'Heat pump')
  if (pump)
    return waterPump ? L('Pompes à chaleur', 'Heat pumps') : L('Pompe à chaleur et ballon', 'Heat pump and tank')
  if (/GAS/.test(heating!))
    return /BOILER/.test(water!) ? L('Chaudière gaz', 'Gas boiler') : L('Chaudière et ballon', 'Boiler and tank')
  if (/PELLET|LOG/.test(heating!)) return L('Poêle, panneaux et ballon', 'Stove, panels and tank')
  if (heating === 'DIRECT_JOULE' && /SOLAR/.test(water!))
    return L('Radiateurs et chauffe-eau', 'Heaters and water heater')
  if (heating === 'DIRECT_JOULE')
    return /GAS/.test(water!)
      ? L('Panneaux et chauffe-eau', 'Panels and water heater')
      : waterPump
        ? L('Panneaux et chauffe-eau', waterHeatersOf(run) ? 'Panels and water heaters' : 'Panels and water heater')
        : L('Panneaux et ballon', 'Panels and tank')
  return L('Chauffage et eau chaude', 'Heating and hot water')
}
