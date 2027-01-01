// What several uses of a building share in the Cep: lifts and solar panels (AMB-652). The engine has one set of rules and one kind of lift zones for a building,
// so it calculates each use without them, hour by hour. The lifts are those of the library, and the panels are divided here by what all uses take in the hour. Uses on one plant are one answer of the engine (`uses-on-plant.js`).
import * as lib from './library.js'
import { panelsOf, preparedCep, rulesHere } from './cep.js'
import { hourColumnsCepBuilding, hourColumnsCepGroup } from './cep-building.js'

const WIDTH = hourColumnsCepBuilding.length, HOURS = 8760
/** The electricity of an hour stands first, and the appliances, which the Cep leaves out, come last of it. */
const APPLIANCES = hourColumnsCepBuilding.indexOf('appliances')

/** The lifts of a study when they serve other uses too. For homes a zone of theirs then has a use. The lifts of one other use are a plain list. */
const commonLifts = ({ thc, equipment }) => {
  const lifts = thc ? thc.installedUses.lifts : equipment.lifts
  return lifts && (thc ? lifts.zones.some(({ usage }) => usage !== undefined) : !Array.isArray(lifts)) ? lifts : undefined
}

/** One use: `prepare` gives its groups to the engine without what it shares, which `partOf` needs afterwards. */
export function besideUses() {
  const lifts = new Map()
  let panels
  const prepare = (study, plan, withUses) => {
    const prepared = preparedCep(study, plan, withUses), { thc, equipment, edition, building: { zones: [{ id }] } } = prepared, rules = rulesHere(prepared)
    const shared = commonLifts(prepared), photovoltaic = (thc ?? equipment).photovoltaic
    if (shared) lifts.set(id, { shared, edition, byRule: rules.has('LIFT_TRIPS') })
    if (photovoltaic) panels ??= climate => panelsOf({ ...photovoltaic, homes: 1 }, climate, rules).slice(1)
    if (!thc) return { ...prepared, equipment: { ...equipment, photovoltaic: undefined, ...(shared && { lifts: undefined }) } }
    return { ...prepared, thc: { ...thc, photovoltaic: undefined, installedUses: { ...thc.installedUses, localElectricityProduction: 'NONE', ...(shared && { lifts: undefined }) } } }
  }
  /** Wh of the common lifts for all zones of this use in each hour. The library gives the part of one flat. */
  const ofLifts = () => {
    const all = [...lifts].map(([id, { shared, edition, byRule }]) => ({ homes: shared.zones.find(zone => zone.id === id).numberOfDwellings ?? 1, ...lib.prepareLifts(shared, id, edition, byRule ? 'OWN_HYPOTHESIS:LIFT_TRIPS' : undefined) }))
    return Float64Array.from({ length: HOURS }, (_, i) => all.reduce((sum, { homes, hour }) => sum + homes * hour(i).liftsWh, 0))
  }
  return { prepare,
    /** Whether it shares anything, once `prepare` has seen its groups. Only then its hours are needed. */
    sharesAny: () => lifts.size > 0 || panels !== undefined,
    ofLifts,
    panels: () => panels }
}

/** From the answer of the engine with its hours: the answer without them, and what one use, or several on one plant, takes in each hour. `all`: what `besideUses` gave for each of them. */
export function partOf(all, answer, groups) {
  const end = answer.length - HOURS * (WIDTH + groups * hourColumnsCepGroup.length), lifts = all.map(use => use.ofLifts()), ownWh = new Float64Array(HOURS), appliancesWh = new Float64Array(HOURS)
  for (let i = 0; i < HOURS; i++) {
    const row = end + i * WIDTH
    appliancesWh[i] = answer[row + APPLIANCES]
    ownWh[i] = answer.subarray(row, row + APPLIANCES).reduce((sum, wh) => sum + wh, 0)
  }
  return { answer: answer.slice(0, end), electricity: { lifts, ownWh, appliancesWh, panels: all.map(use => use.panels()).find(Boolean) } }
}

/** The part of the electricity of each hour that the common panels cover, the same for every use (Eqs. 2519, 2527 and 2535), or nothing without panels. `all`: the electricity of every answer. */
export function coveredBy(all, climate) {
  const made = all.find(own => own?.panels)?.panels(climate)
  return made && Float64Array.from({ length: HOURS }, (_, i) => {
    const used = all.reduce((sum, own) => own ? own.lifts.reduce((of, lift) => of + lift[i], sum + own.ownWh[i] + own.appliancesWh[i]) : sum, 0)
    return used > 0 ? Math.min(made[i], used) / used : 0
  })
}
/** kWh that an answer does not have: for each use of `lifts` its part of the common lifts, less what the panels cover of it, and with `ownWh` of what the engine counted. */
export const beyondEngine = ({ lifts, ownWh }, covered) => lifts.map(lift => lift.reduce((sum, wh, i) => sum + wh - (covered?.[i] ?? 0) * (wh + (ownWh?.[i] ?? 0)), 0) / 1000)
/** Wh of the panels for an answer with several uses, so that the engine covers the same part of each. */
export const panelsFor = ({ ownWh, appliancesWh }, covered) => covered && covered.map((part, i) => part * (ownWh[i] + appliancesWh[i]))
