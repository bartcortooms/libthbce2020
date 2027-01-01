// Where the energy of a house comes from and where it goes, for a year or for one hour, whatever its equipment.
// Everything is in Wh. What is taken from the air or the ground and what is lost are differences between calculated quantities.
import { hasLift } from './home-words.ts'
import { tookHouseAir } from './extract-water.ts'
import { L } from './i18n.ts'
import { uses, waterHeatersOf } from './curves.ts'
import { machinesIn } from './building-energy.ts'
import { makerOfOffices } from './office-energy.ts'
import type { OfficeMachines } from './office-energy.ts'
import { rowsIn, sum, sumOfMonths } from './tools.ts'
import type { Machines } from './building-energy.ts'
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
  /** What electric coils in the ventilation give to the fresh air. It is part of `given`. */
  freshAir: number
  drawn: number
  hourly: boolean
  sources: Record<Carrier, number>
  air: number
  /** The part of `air` that comes from the air that ventilation takes out of the house, for the hot water. */
  houseAir: number
  /** The same from the ground. A house has one or the other. */
  ground: number
  /** A boiler adds the heat of the vapour in its flue gas to `air`: the two cannot be told apart. */
  airAndFumes: boolean
  /** The heat of the vapour in the flue gas, where nothing takes heat from the air. The energy of gas and wood is counted without it. */
  fumes: number
  /** Heat of computers whose electricity counts nowhere. */
  computers: number
  /** What the collectors of a solar water heater bring into its tank. */
  sunHeat: number
  spent: number
  bought: number
  pipes: number
  /** What the buffer tank of the heating loses. It is no part of `pipes`. */
  buffer: number
  tank: number
  pv?: Panels
  /** What a common plant uses for the other buildings that it serves, and gives them. It is no part of this Cep. */
  others?: Flows
}
/** Where heat can come from that nobody buys. */
interface Surroundings {
  onGround: boolean
  /** What takes its heat from the air that leaves the house. */
  onHouseAir: 'water' | 'both' | undefined
  /** Whether a heat pump makes the heat of the rooms, and that of the water. */
  pumps: Record<'heating' | 'water', boolean>
  computers: boolean
}
/** Whether a heat pump is among the machines. A machine without a name could be one. */
function pumpsOf(run: EnergyRun): Surroundings['pumps'] {
  const { heating, domesticHotWater } = run.report.finalEnergy.detail.executedEquipment ?? {},
    machines = machinesIn(run),
    any = (names: readonly unknown[]) => names.some(name => /HEAT_PUMP|AIR_WATER|OTHER|undefined/.test(String(name)))
  return { heating: any(machines?.heating ?? [heating]), water: any(machines?.water ?? [domesticHotWater]) }
}
function assemble(read: Read, hourly: boolean, { onGround, onHouseAir, pumps, computers }: Surroundings): Flows {
  const from = {} as Flows['from'],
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
    freshAir = read('freshAir'),
    drawn = read('drawn'),
    sunHeat = read('sunHeat')
  // Heat pumps give more heat than the energy they use: the rest comes from outside. A condensing boiler can do so too, by
  // the vapour in its flue gas: the method counts gas and wood by their lower heating value (Annexe III Eq. 1098, Tableau 116).
  const forWater = Math.max(0, water - sunHeat - used.water),
    forRooms = Math.max(0, given - used.heating),
    burnt = (use: 'heating' | 'water') => from.gas[use] + from.wood[use] > 0,
    byComputers = computers && !pumps.heating ? forRooms : 0,
    fumes =
      (!byComputers && !pumps.heating && burnt('heating') ? forRooms : 0) +
      (!pumps.water && burnt('water') ? forWater : 0),
    free = forRooms + forWater - byComputers - fumes
  const out = {
    from,
    used,
    given,
    water,
    useful,
    freshAir,
    drawn,
    sunHeat,
    hourly,
    sources: Object.fromEntries(carriers.map(carrier => [carrier, total(carrier)])) as Flows['sources'],
    air: onGround ? 0 : free,
    houseAir: onHouseAir === 'both' ? free : onHouseAir ? forWater : 0,
    airAndFumes: (pumps.heating && burnt('heating')) || (pumps.water && burnt('water')),
    fumes,
    computers: byComputers,
    ground: onGround ? free : 0,
    spent: Math.max(0, used.heating - given) + Math.max(0, used.water + sunHeat - water)
  } as Flows
  out.bought = out.sources.grid + out.sources.gas + out.sources.wood + out.sources.network
  // Over a year, the heat made and not used is lost. Within an hour the tank and the pipes may keep it for later.
  out.buffer = hourly ? 0 : Math.max(0, read('buffer'))
  out.pipes = hourly ? 0 : Math.max(0, given - out.buffer - useful - freshAir)
  out.tank = hourly ? 0 : Math.max(0, water - drawn)
  return out
}

/** The flows of the house, with those of its plant for other buildings beside them where it has some. */
function flowsIn(run: EnergyRun, read: (series: Series | undefined) => number, hourly = false) {
  const { energy, others } = run.curves,
    pumps = pumpsOf(run),
    own = assemble(name => read(energy[name]), hourly, {
      onGround: Boolean(energy.ground),
      onHouseAir: energy.extractedAir ? 'both' : tookHouseAir(run) ? 'water' : undefined,
      pumps,
      computers: Boolean(energy.computers)
    })
  if (others)
    own.others = assemble(name => read(others[name]), hourly, {
      onGround: Boolean(others.ground),
      onHouseAir: undefined,
      pumps,
      computers: false
    })
  return own
}

const kept = new WeakMap<Run, Flows>()
/** The flows of a whole year, from the same hourly curves as the pictures. */
export function annual(run: EnergyRun): Flows {
  if (!kept.has(run)) {
    const out = flowsIn(run, sum),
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
    out = flowsIn(run, within)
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
    out = flowsIn(run, series => series?.[hour] ?? 0, true)
  if (s.produced) out.pv = { produced: s.produced[hour], exported: s.exported![hour] }
  return Object.assign(out, {
    owed: s.owed[hour],
    carried: s.carried[hour],
    coldOwed: s.coldOwed?.[hour] ?? 0,
    coldCarried: s.coldCarried?.[hour] ?? 0
  })
}

/** The same of a whole building. A plant that all homes share is one machine. Otherwise each part has its own. */
function makerOf(machines: Machines, gas: boolean) {
  if ('offices' in machines) return makerOfOffices(machines as OfficeMachines)
  const { common, heating, water, heaters } = machines
  const all = (kind: RegExp) => [...heating, ...water].every(name => kind.test(name))
  if (common) {
    if (all(/NETWORK/)) return L('Échangeur commun', 'Shared heat exchanger')
    if (all(/HEAT_PUMP|AIR_WATER/))
      return gas
        ? L('Pompe et chaudière', 'Pump and boiler')
        : heaters
          ? L('Production commune', 'Shared plant')
          : L('Pompe à chaleur commune', 'Shared heat pump')
    if (all(/GAS|BOILER/) && !heaters) return L('Chaudière commune', 'Shared boiler')
    return L('Production commune', 'Shared plant')
  }
  if (all(/HEAT_PUMP|AIR_WATER/) && !gas && !heaters) return L('Pompes à chaleur', 'Heat pumps')
  if (all(/GAS|BOILER/) && !heaters) return L('Chaudières gaz', 'Gas boilers')
  return L('Chauffage et eau chaude', 'Heating and hot water')
}
/** Gas boilers of the homes. Those of one group may have different equipment (AMB-372). */
function boilersOf(run: EnergyRun, waterToo: boolean) {
  const sorts = run.report.finalEnergy.detail.annual.sortsOfHomes
  if (sorts?.every(sort => sort.gas > 0)) return L('Chaudières gaz', 'Gas boilers')
  if (sorts) return L('Chauffage et eau chaude', 'Heating and hot water')
  return waterToo ? L('Chaudière gaz', 'Gas boiler') : L('Chaudière et ballon', 'Boiler and tank')
}
/** The equipment that makes the heat, named from what the calculation ran. */
export function maker(run: EnergyRun) {
  const machines = machinesIn(run)
  if (machines) return makerOf(machines, annual(run).sources.gas > 0)
  const kit: { heating?: string; domesticHotWater?: string } =
      (run as { report: Partial<HeatRun['report']> }).report.dh?.detail?.executedEquipment ?? {},
    { heating, domesticHotWater: water } = kit
  const pump = /HEAT_PUMP|AIR_WATER/.test(heating!),
    waterPump = /HEAT_PUMP/.test(water!)
  if (run.report.finalEnergy.detail.annual.electricHeaters)
    return waterPump
      ? L('Pompes et radiateurs', 'Heat pumps and heaters')
      : L('Pompe, radiateurs, ballon', 'Heat pump, heaters, tank')
  if (heating === 'HEAT_PUMP_DOUBLE_SERVICE')
    return run.report.finalEnergy.detail.annual.sortsOfHomes
      ? L('Pompes à chaleur', 'Heat pumps')
      : L('Pompe à chaleur', 'Heat pump')
  if (pump)
    return waterPump ? L('Pompes à chaleur', 'Heat pumps') : L('Pompe à chaleur et ballon', 'Heat pump and tank')
  if (/GAS/.test(heating!)) return boilersOf(run, /BOILER/.test(water!))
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
