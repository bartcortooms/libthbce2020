// What several uses of a building share in the Cep: lifts and solar panels (AMB-652). The engine has one set of rules and one kind of lift zones for a building,
// so it calculates each use without them, hour by hour. The lifts are those of the library, and the panels are divided here by what all uses take in the hour.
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
  const prepare = (study, plan) => {
    const prepared = preparedCep(study, plan), { thc, equipment, edition, building: { zones: [{ id }] } } = prepared, rules = rulesHere(prepared)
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
    /** From the answer of the engine with its hours: the answer without them, and what the use takes in each hour. */
    partOf(answer, groups) {
      const end = answer.length - HOURS * (WIDTH + groups * hourColumnsCepGroup.length), liftsWh = ofLifts(), usedWh = new Float64Array(HOURS), appliancesWh = new Float64Array(HOURS)
      for (let i = 0; i < HOURS; i++) {
        const row = end + i * WIDTH
        appliancesWh[i] = answer[row + APPLIANCES]
        usedWh[i] = answer.subarray(row, row + APPLIANCES).reduce((sum, wh) => sum + wh, liftsWh[i])
      }
      return { answer: answer.slice(0, end), electricity: { liftsWh, usedWh, appliancesWh, panels } }
    } }
}

/** The electricity of every use, or nothing for one that shares none: kWh that each use buys beyond what the engine counted: its part of the common lifts, less what the panels cover (Eqs. 2519, 2527 and 2535). */
export function beyondEngine(all, climate) {
  const made = all.find(own => own?.panels)?.panels(climate), beyond = all.map(() => 0)
  if (!all.some(Boolean)) return beyond
  for (let i = 0; i < HOURS; i++) {
    const used = all.reduce((sum, own) => own ? sum + own.usedWh[i] + own.appliancesWh[i] : sum, 0), covered = made && used > 0 ? Math.min(made[i], used) / used : 0
    all.forEach((own, u) => { if (own) beyond[u] += (own.liftsWh[i] - covered * own.usedWh[i]) / 1000 })
  }
  return beyond
}
