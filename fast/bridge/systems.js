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
/** The project gives the area of all ducts of a side together, so each terminal gets its part by flow. */
function sideOf({ terminals, ducts }, recirculates = false) {
  const byFlow = ducts.areaM2 === 'DEFAULT', share = ducts.shareInHeatedVolume === 'DEFAULT' ? 0.75 : ducts.shareInHeatedVolume
  const all = terminals.reduce((sum, { flowInUse }) => sum + flowInUse, 0)
  // The engine gives those with more air against heat than in use the area of Eqs. 760 and 761 by itself.
  const area = ({ flowInUse, extraFlow = 0 }) => byFlow ? 0.05 * Math.max(extraFlow, flowInUse) : all === 0 ? ducts.areaM2 / terminals.length : ducts.areaM2 * flowInUse / all
  return [DUCTS.indexOf(ducts.leakageClass), 1, share, ...list(terminals.map(terminal => [terminal.flowInUse, ...(recirculates ? [terminal.freshFlowInUse ?? terminal.flowInUse] : []), terminal.flowWhenEmpty, recirculates ? 1 : factorOf(REDUCTION, terminal.control), factorOf(EXCESS, terminal.excess), terminal.extraFlow ?? 0, area(terminal)]))]
}
const WHEN = ['SUMMER_NIGHTS', 'NIGHTS', 'SUMMER', 'ALWAYS']
const settingsOf = ({ startHour, endHour, startsAboveC, stopsBelowC, smallestDifferenceK, outdoorAboveC }) => [startHour, endHour, startsAboveC, stopsBelowC, smallestDifferenceK, outdoorAboveC]
const extraOf = extra => extra === 'NONE' ? [0] : [1 + WHEN.indexOf(extra.when), ...settingsOf(extra.summer), ...settingsOf(extra.when === 'SUMMER_NIGHTS' || extra.when === 'SUMMER' ? extra.summer : extra.restOfYear)]
const OFFICE_UNIT = new Set(['sharedAs', 'supply', 'extract', 'ductAmbientReductionFactor', 'fans', 'exchanger', 'evaporativeCooling', 'extraVentilation', 'preheating', 'frostProtection', 'precooling', 'recirculation'])
/** `Type_ventilation_mecaniq` of a unit that blows air of the rooms in again. */
const kindOf = ({ follows }) => follows === undefined ? 2 : follows === 'TEMPERATURE' ? 3 : 4
/** `served`: the place of each group of the unit, with the unit as that group declares it. The library has seen that they declare the same machine. */
function unitOf(served, { inCep }) {
  const [[, unit]] = served
  for (const name of Object.keys(unit)) refuse(!OFFICE_UNIT.has(name), 'UNKNOWN_FIELD', 'ventilation: ' + name)
  const { fans, exchanger, extraVentilation, frostProtection: frost } = unit, bypass = exchanger.bypass ?? 'NONE', pair = name => [fans.extract[name] ?? 0, fans.supply[name] ?? 0]
  refuse(unit.sharedAs !== undefined && served.length === 1, 'VENTILATION', 'a unit for several groups, in a study of one')
  const { recirculation: again, preheating: warm, precooling: cold } = unit, recirculates = again !== undefined, atFresh = ['extract', 'supply'].map(side => fans[side].freshInUseW ?? fans[side].inUseW)
  return [recirculates ? kindOf(again) : 1, 0, ...extraOf(extraVentilation), ...list(served.map(([place, { supply, extract }]) => [place, ...sideOf(extract, recirculates), ...sideOf(supply, recirculates), extract.ducts.resistanceM2KPerW, supply.ducts.resistanceM2KPerW])),
    ...(recirculates ? [...pair('inUseW'), ...atFresh, ...pair('whenEmptyW')] : [...pair('whenEmptyW'), ...pair('inUseW')]), ...pair('extraW'), unit.ductAmbientReductionFactor, ...(exchanger === 'NONE' ? [0, 2] : [exchanger.efficiency, PROVEN.indexOf(exchanger.efficiencyStatus)]),
    frost?.staleAirAboveC ?? (exchanger === 'NONE' ? 0 : exchanger.frostLimitC ?? lib.usualFrostLimitC(exchanger)), frost === undefined ? 0 : 1,
    ...(bypass === 'NONE' ? [0] : [1, bypass.heatingSeason.outdoorAboveC, bypass.heatingSeason.indoorAboveC, bypass.restOfYear.outdoorAboveC, bypass.restOfYear.indoorAboveC]),
    ...(recirculates ? [1, again.control === 'OPTIMISED' ? 1 : 0, again.leastFreshAirUpToC, again.allFreshAirAtC] : []), ...(warm === undefined ? [0] : [1, warm.outdoorBelowC, warm.supplyC]), ...(cold === undefined || !inCep ? [0] : [1, cold.outdoorAboveC, cold.supplyC, cold.coilWaterC])]
}
/** The rules closest to official results that the engine does not have yet: EVAPORATION_AS_PRINTED, EXCHANGER_WITHOUT_BYPASS_STAYS_ON and DUCTS_LEAK_IN_EXTRA_VENTILATION (AMB-653 to AMB-655). */
function refuseSummerAir({ evaporativeCooling, extraVentilation, exchanger, supply, extract }, rules) {
  refuse(evaporativeCooling !== 'NONE' && rules.has('EVAPORATION_AS_PRINTED'), 'VENTILATION', 'water that evaporates in the stale air, closest to official results')
  if (extraVentilation === 'NONE') return
  refuse(rules.has('EXCHANGER_WITHOUT_BYPASS_STAYS_ON') && exchanger !== 'NONE' && exchanger.bypass === 'NONE', 'VENTILATION', 'extra ventilation through an exchanger without a bypass')
  refuse(rules.has('DUCTS_LEAK_IN_EXTRA_VENTILATION') && [supply, extract].some(({ terminals }) => terminals.some(({ extraFlow = 0 }) => extraFlow > 0) && ['flowInUse', 'flowWhenEmpty'].some(name => terminals.every(one => one[name] === 0))),
    'VENTILATION', 'extra ventilation in hours in which the unit stands still otherwise')
}
/** In whose stale air water evaporates in summer. The library has no humidifier for winter, and no water in the supply air. */
const waterIn = ({ evaporativeCooling: water }, place) => water === 'NONE' ? [] : [[place, 0, 0, 2, water.roomsAboveC, water.flow?.startsAfterK ?? 0, water.flow?.overK ?? 0]]
/** W of an exchanger while the air does not go past it, or the three powers of a fan that only draws air out. Those of a unit are in the unit. */
const electricityOf = ({ served, side }) => served ? [served[0][1].exchanger === 'NONE' ? 0 : served[0][1].exchanger.electricalPowerW] : [side.fan.whenEmptyW, side.fan.inUseW, side.fan.extraW ?? 0]
/**
 * The units and extractions of one zone of offices or teaching, from the ventilation of each of its groups. A unit that several of them name (`sharedAs`) is there once. A cold coil works in the Cep alone (`inCep`).
 * `units`: for each group the places of its units among `systems`. `wet`: the units with water in their air. `warmed`: those with a coil that warms the fresh air. `electricity`: what follows each system in the Cep.
 */
export function systemsOfOffices(ventilations, { inCep = false, rules = new Set() } = {}) {
  const found = [], named = new Map()
  const units = ventilations.map((ventilation, place) => {
    const own = lib.unitsOf(ventilation).map(unit => {
      refuseSummerAir(unit, rules)
      const known = named.get(unit.sharedAs)
      if (known !== undefined) { found[known].served.push([place, unit]); return known }
      if (unit.sharedAs !== undefined) named.set(unit.sharedAs, found.length)
      return found.push({ served: [[place, unit]] }) - 1
    })
    found.push(...ventilation.extractOnly.map(side => ({ side, place })))
    return own
  })
  return { units, systems: found.map(({ served, side, place }) => served ? unitOf(served, { inCep }) : [0, 0, 0, 1, place, ...sideOf(side)]), electricity: found.map(electricityOf),
    warmed: found.flatMap(({ served }, k) => served && (served[0][1].preheating ?? served[0][1].frostProtection) ? [k] : []),
    wet: found.flatMap(({ served }, k) => served ? waterIn(served[0][1], k) : []) }
}
