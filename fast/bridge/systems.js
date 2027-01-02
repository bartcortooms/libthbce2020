// The ventilation of the project, for each system the numbers that `system` in `engine/src/flat_building_dh.rs` reads. A unit can serve several groups of its zone, each with its own outlets and ducts.
import * as lib from './library.js'
import { list } from './layout.js'
import { refuse } from './refusal.js'

const DUCTS = ['A', 'B', 'C', 'DEFAULT'], PROVEN = ['DECLARED', 'JUSTIFIED', 'CERTIFIED']
/** Hours a week at the high flow for one switch without a timer. */
const HOURS_OF_A_SWITCH = 14
/** Table 58. */
const EXCESS = { UNCERTIFIED: 1.3, CERTIFIED_AUTOREGULATING: 1.15, DEFAULT: 1.3, SELF_REGULATING: 1.15 }, factorOf = (table, choice) => typeof choice === 'object' ? choice.evaluated : typeof choice === 'number' ? choice : table[choice]

/** The part of the ducts inside the heated volume and their surface. Those of a house without a surface have 5 % of its living area, and a quarter inside (Table 60). */
function ductsOf(ducts) {
  if (ducts.kind === 'DECLARED') return [ducts.heatedVolumeLeakageFraction, ducts.area]
  refuse(ducts.kind !== 'CONVENTIONAL_SINGLE_MOUTH', 'VENTILATION', ducts.kind)
  const { source, value } = ducts.heatedVolumeLeakageRatio
  return [source === 'DECLARED' ? value : 0.25, 0.05 * ducts.dwellingShab]
}
/** The outlets or inlets of homes, as one. `hours` at its high flow in a week. */
function mouthOf({ ducts, leakageClass, assessment, baseFlow, peakFlow, overrun }, hours, homes) {
  const byFlow = ducts.kind === 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW', [inside, area] = byFlow ? [0, 0] : ductsOf(ducts)
  const [peak, assessed, flow, excess] = assessment ? [assessment.peakFlow, 1, assessment.equivalentFlow, assessment.overrunFactor] : [peakFlow, 0, baseFlow, factorOf(EXCESS, overrun)]
  return [DUCTS.indexOf(leakageClass), byFlow ? 0 : 1, inside, 1, homes * peak, assessed, homes * flow, (assessment?.peakHoursPerWeek ?? hours) / HOURS_OF_A_SWITCH, 0, excess, 0, homes * area]
}
const extractionOf = ({ extract, hours }, { place, homes }) => [0, 0, 0, 1, place, ...mouthOf(extract, hours, homes)]
const UNIT = new Set(['kind', 'systemId', 'groupId', 'usage', 'supply', 'extract', 'ductAmbientReductionFactor', 'fans', 'exchanger', 'extras', 'besideExtraction'])
/** A unit that also blows air in, with an exchanger. */
function balancedOf({ supply, extract, fans, exchanger, extras, ductAmbientReductionFactor: around, ...rest }, { place, homes }) {
  for (const name of Object.keys(rest)) refuse(!UNIT.has(name), 'UNKNOWN_FIELD', 'ventilation: ' + name)
  const { bypass } = exchanger, { preheating: warm } = extras, hours = fans.peakHoursPerWeek
  return [1, 0, 0, 1, place, ...mouthOf(extract, hours, homes), ...mouthOf(supply, hours, homes), extract.outsideDuctResistanceM2KPerW, supply.outsideDuctResistanceM2KPerW,
    ...[fans.extractBaseW, fans.supplyBaseW, fans.extractPeakW, fans.supplyPeakW].map(watts => homes * watts), 0, 0, around, exchanger.efficiency, PROVEN.indexOf(exchanger.efficiencyStatus), exchanger.exhaustFrostLimit, exchanger.frostProtection === 'NONE' ? 0 : 1,
    ...(bypass.kind === 'NONE' ? [0] : [1, bypass.heatingOutdoorThreshold, bypass.heatingIndoorThreshold, bypass.otherOutdoorThreshold, bypass.otherIndoorThreshold]), 
    // Behind the exchanger: an electric coil that warms the fresh air, and none that cools it.
    ...(warm === 'NONE' ? [0] : [1, warm.outdoorBelowC, warm.supplyC]), 0]
}
/** The systems of a mean home, or of all `homes` that it stands for, in the group with this `place` in its zone. */
export function systemsOfFlats(system, group = { place: 0, homes: 1 }) {
  if (['FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION'].includes(system?.kind)) {
    refuse(system.otherSystems?.length > 0 && system.extract.ducts.kind === 'CONVENTIONAL_SINGLE_MOUTH', 'VENTILATION', 'several units that share the ducts of a house')
    const units = lib.calculateExtractionUnits(system)
    return [system, ...system.otherSystems ?? []].map(({ extract }, k) => extractionOf({ extract, hours: units[k].peakHoursPerWeek }, group))
  }
  refuse(system?.kind !== 'FIXED_RESIDENTIAL_DOUBLE_FLOW', 'VENTILATION', system?.kind)
  return [balancedOf(system, group), ...(system.besideExtraction ? systemsOfFlats(system.besideExtraction, group) : [])]
}

/** Table 57. */
const REDUCTION = { NONE: 1, PRESENCE: 0.9, COUNT_OR_CO2: 0.8 }
/** The project gives the area of all ducts of a set together, so each terminal gets its part by flow. */
function sideOf({ terminals, ducts }, recirculates = false) {
  const byFlow = ducts.areaM2 === 'DEFAULT', share = ducts.shareInHeatedVolume === 'DEFAULT' ? 0.75 : ducts.shareInHeatedVolume
  const all = terminals.reduce((sum, { flowInUse }) => sum + flowInUse, 0)
  // The engine gives those with more air against heat than in use the area of Eqs. 760 and 761 by itself.
  const area = ({ flowInUse, extraFlow = 0 }) => byFlow ? 0.05 * Math.max(extraFlow, flowInUse) : all === 0 ? ducts.areaM2 / terminals.length : ducts.areaM2 * flowInUse / all
  return [DUCTS.indexOf(ducts.leakageClass), 1, share, ...list(terminals.map(terminal => [terminal.flowInUse, ...(recirculates ? [terminal.freshFlowInUse ?? terminal.flowInUse] : []), terminal.flowWhenEmpty, recirculates ? 1 : factorOf(REDUCTION, terminal.control), factorOf(EXCESS, terminal.excess), terminal.extraFlow ?? 0, area(terminal)]))]
}
/** A group stands in a system once for each set of ducts, and the engine wants those behind each other. The sets of the two sides have nothing to do with one another, so the first of one goes with the first of the other, and a side without more has an empty list. */
function setsOf({ extract, supply }, place, recirculates) {
  const [out, into] = [extract, supply].map(lib.setsOfDucts), nothing = { ...extract, terminals: [] }
  return Array.from({ length: Math.max(out.length, into.length) }, (_, k) => [place, ...sideOf(out[k] ?? nothing, recirculates), ...sideOf(into[k] ?? nothing, recirculates), extract.ducts.resistanceM2KPerW, supply.ducts.resistanceM2KPerW])
}
const WHEN = ['SUMMER_NIGHTS', 'NIGHTS', 'SUMMER', 'ALWAYS']
const settingsOf = ({ startHour, endHour, startsAboveC, stopsBelowC, smallestDifferenceK, outdoorAboveC }) => [startHour, endHour, startsAboveC, stopsBelowC, smallestDifferenceK, outdoorAboveC]
const extraOf = extra => extra === 'NONE' ? [0] : [1 + WHEN.indexOf(extra.when), ...settingsOf(extra.summer), ...settingsOf(extra.when === 'SUMMER_NIGHTS' || extra.when === 'SUMMER' ? extra.summer : extra.restOfYear)]
const OFFICE_UNIT = new Set(['sharedAs', 'supply', 'extract', 'ductAmbientReductionFactor', 'fans', 'exchanger', 'evaporativeCooling', 'extraVentilation', 'preheating', 'frostProtection', 'humidifier', 'precooling', 'recirculation'])
/** `Type_ventilation_mecaniq` of a unit that blows air of the rooms in again. */
const kindOf = ({ follows }) => follows === undefined ? 2 : follows === 'TEMPERATURE' ? 3 : 4
/** The coils of a unit that heats or cools the rooms by their need, each with the temperature at the outlets, which counts only where the flow follows the need. */
const coilsForRooms = ({ heating: warm, cooling: cold } = {}, inCep) => [...(warm === undefined ? [0] : [1, warm.supplyC ?? 0]), ...(cold === undefined || !inCep ? [0] : [1, cold.supplyC ?? 0, cold.coilWaterC])]
/** What takes heat in a unit, each with what the engine adds to the number of the unit for pipes that serve it alone: the coil against frost, that for the supplied air or the rooms, and the steam of a humidifier (AMB-661). */
const servicesOf = ({ frostProtection, preheating, humidifier, recirculation }) => [[frostProtection, 100_000], [preheating ?? recirculation?.coils?.heating, 200_000], [humidifier?.by === 'STEAM' ? humidifier : undefined, 400_000]].filter(([takes]) => takes !== undefined)
/** The unit at `place` as the pipes of one source name it, electricity or the water of the heating (pp. 610 and 615, AMB-660). Its number alone where that source serves all, and nothing where it serves none. */
function servedBy(electric, unit, place) {
  const all = servicesOf(unit), own = all.filter(([{ heatedBy }]) => (heatedBy === 'ELECTRICITY') === electric)
  return own.length === 0 ? undefined : own.length === all.length ? place : own.reduce((number, [, service]) => number + service, place)
}
/** `served`: the place of each group of the unit, with the unit as that group declares it. The library has seen that they declare the same machine. */
function unitOf(served, { inCep }) {
  const [[, unit]] = served
  for (const name of Object.keys(unit)) refuse(!OFFICE_UNIT.has(name), 'UNKNOWN_FIELD', 'ventilation: ' + name)
  const { fans, exchanger, extraVentilation, frostProtection: frost } = unit, bypass = exchanger.bypass ?? 'NONE', pair = name => [fans.extract[name] ?? 0, fans.supply[name] ?? 0]
  refuse(unit.sharedAs !== undefined && served.length === 1, 'VENTILATION', 'a unit for several groups, in a study of one')
  const { recirculation: again, preheating: warm, precooling: cold } = unit, recirculates = again !== undefined, atFresh = ['extract', 'supply'].map(side => fans[side].freshInUseW ?? fans[side].inUseW)
  return [recirculates ? kindOf(again) : 1, 0, ...extraOf(extraVentilation), ...list(served.flatMap(([place, sides]) => setsOf(sides, place, recirculates))),
    ...(recirculates ? [...pair('inUseW'), ...atFresh, ...pair('whenEmptyW')] : [...pair('whenEmptyW'), ...pair('inUseW')]), ...pair('extraW'), unit.ductAmbientReductionFactor, ...(exchanger === 'NONE' ? [0, 2] : [exchanger.efficiency, PROVEN.indexOf(exchanger.efficiencyStatus)]),
    frost?.staleAirAboveC ?? (exchanger === 'NONE' ? 0 : exchanger.frostLimitC ?? lib.usualFrostLimitC(exchanger)), frost === undefined ? 0 : 1,
    ...(bypass === 'NONE' ? [0] : [1, bypass.heatingSeason.outdoorAboveC, bypass.heatingSeason.indoorAboveC, bypass.restOfYear.outdoorAboveC, bypass.restOfYear.indoorAboveC]),
    ...(recirculates ? [1, again.control === 'OPTIMISED' ? 1 : 0, again.leastFreshAirUpToC, again.allFreshAirAtC] : []), ...(again?.follows === undefined ? [...(warm === undefined ? [0] : [1, warm.outdoorBelowC, warm.supplyC]), ...(cold === undefined || !inCep ? [0] : [1, cold.outdoorAboveC, cold.supplyC, cold.coilWaterC])] : coilsForRooms(again.coils, inCep))]
}
/** The water in the air of a unit: a humidifier for winter with its kind and humidity, and water that evaporates in the stale air in summer. The library has no humidifier in the supply air for summer. */
function waterIn({ humidifier, evaporativeCooling: water }, place) {
  if (humidifier === undefined && water === 'NONE') return []
  const winter = humidifier === undefined ? [0, 0] : [humidifier.by === 'STEAM' ? 1 : 2, humidifier.humidity]
  return [[place, ...winter, ...(water === 'NONE' ? [0, 0, 0, 0] : [2, water.roomsAboveC, water.flow?.startsAfterK ?? 0, water.flow?.overK ?? 0])]]
}
/** W of an exchanger while the air does not go past it, or the three powers of a fan that only draws air out. Those of a unit are in the unit. */
const electricityOf = ({ served, side }) => served ? [served[0][1].exchanger === 'NONE' ? 0 : served[0][1].exchanger.electricalPowerW] : [side.fan.whenEmptyW, side.fan.inUseW, side.fan.extraW ?? 0]
/**
 * The units and extractions of one zone of offices or teaching, from the ventilation of each of its groups. A unit that several of them name (`sharedAs`) is there once. A cold coil works in the Cep alone (`inCep`).
 * `units`: for each group the places of its units among `systems`. `wet`: the units with water in their air. `onWater`: for each group its units as the pipes with warm water name them, and `electric` those with an electric coil as its wires do (`servedBy`). `electricity`: what follows each system in the Cep. `before`: the systems of the zones before this one, because pipes count them through the building.
 */
export function systemsOfOffices(ventilations, { inCep = false, before = 0 } = {}) {
  const found = [], named = new Map()
  const units = ventilations.map((ventilation, place) => {
    const own = lib.unitsOf(ventilation).map(unit => {
      const known = named.get(unit.sharedAs)
      if (known !== undefined) { found[known].served.push([place, unit]); return known }
      if (unit.sharedAs !== undefined) named.set(unit.sharedAs, found.length)
      return found.push({ served: [[place, unit]] }) - 1
    })
    found.push(...ventilation.extractOnly.map(side => ({ side, place })))
    return own
  })
  return { units: units.map(own => own.map(k => before + k)), systems: found.map(({ served, side, place }) => served ? unitOf(served, { inCep }) : [0, 0, 0, ...list(lib.setsOfDucts(side).map(set => [place, ...sideOf(set)]))]), electricity: found.map(electricityOf),
    onWater: units.map(own => own.map(k => servedBy(false, found[k].served[0][1], before + k))), electric: found.flatMap(({ served }, k) => served ? servedBy(true, served[0][1], before + k) ?? [] : []),
    wet: found.flatMap(({ served }, k) => served ? waterIn(served[0][1], before + k) : []) }
}
