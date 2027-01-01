// The air that the ventilation draws out of the rooms, as a source of heat for the heat pumps of the building: the list of sources of `engine/src/source.rs`.
import * as lib from './library.js'
import { refuse } from './refusal.js'
import { systemsOfFlats } from './systems.js'

/** The kind of a source, and the lowest temperature that the text gives to a machine without a limit (p. 1708), °C. */
const STALE_AIR = 5, MIXED_AIR = 6, NO_LIMIT = -99
const near = (one, other) => Math.abs(one - other) <= 1e-6 * Math.max(1, Math.abs(other))
/** Units are equal parts of a whole where these are. */
const PATH = ['roomsM3PerHour', 'fanM3PerHour', 'outsideDuctAreaM2', 'fanW']

/** A part of an extraction system: of its flows, of its ducts and of the power of its fan. */
function partOf(whole, systemId, flow, area, watts) {
  const system = { ...whole, otherSystems: undefined }
  const { extract, fans } = system, { assessment, ducts } = extract
  return { ...system, systemId, fans: { ...fans, extractBaseW: watts * fans.extractBaseW, extractPeakW: watts * fans.extractPeakW },
    extract: { ...extract, systemId, mouthId: `${systemId}-mouth`, ducts: ducts.area === undefined ? ducts : { ...ducts, area: area * ducts.area },
      ...(assessment ? { assessment: { ...assessment, equivalentFlow: flow * assessment.equivalentFlow, peakFlow: flow * assessment.peakFlow } } : { baseFlow: flow * extract.baseFlow, peakFlow: flow * extract.peakFlow }) } }
}
/**
 * The ventilation of a mean home with the units apart that feed heat pumps (AMB-213). The library knows the sum of all units and the path of one, and the engine only whole systems.
 * `units`: those of the heat pumps. The rest of the air is a system of its own. All systems together are the ventilation.
 */
function withUnitsApart(system, units) {
  const { besideExtraction: beside } = system, extraction = beside ?? system
  if (units.length === 0) return [system]
  refuse(units.some(({ ofOtherHomes }) => ofOtherHomes), 'EQUIPMENT', 'a heat pump on the air of other homes')
  refuse(extraction.extract === undefined || extraction.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' || extraction.otherSystems?.length > 0, 'EQUIPMENT', 'a heat pump on one unit of this ventilation')
  // The leaks of the ducts in the heated volume are air of the rooms too, and follow the area of the ducts.
  const whole = lib.extractionPathOf(extraction), vents = lib.extractionPathOf(partOf(extraction, extraction.systemId, 1, 0, 1)).roomsM3PerHour
  const shares = units.map(({ unitId, ...path }) => {
    const area = path.outsideDuctAreaM2 / (whole.outsideDuctAreaM2 || 1)
    return [unitId, (path.roomsM3PerHour - area * (whole.roomsM3PerHour - vents)) / vents, area, path.fanW / (whole.fanW || 1)]
  })
  const left = [1, 2, 3].map(k => 1 - shares.reduce((sum, share) => sum + share[k], 0))
  refuse(left.some(part => part < -1e-6), 'EQUIPMENT', 'heat pumps on units that together have more air than the ventilation')
  const parts = [...shares, ...(left[0] > 1e-6 ? [['the rest of the units', ...left.map(part => Math.max(0, part))]] : [])].map(share => partOf(extraction, ...share))
  for (const [k, unit] of units.entries()) {
    const path = lib.extractionPathOf(parts[k])
    refuse(PATH.some(key => !near(path[key], unit[key])), 'EQUIPMENT', 'a heat pump on a unit whose ducts are not like those of the others')
  }
  return beside ? [{ ...system, besideExtraction: parts[0] }, ...parts.slice(1)] : parts
}
/** The units that feed the heat pumps of a group, each once. Those of its water heaters give the engine their air themselves. */
function unitsOf({ sharedHp, sharedSystem, sharedGasHeatingInstallation: boiler }) {
  const pumps = [...[sharedHp ?? sharedSystem].flatMap(own => own ? [own, ...own.unlikeHomes?.heatPumps.map(({ system }) => system) ?? []] : []).map(({ heatPump }) => heatPump), boiler?.tank?.heatPump?.generator]
  return [...new Map(pumps.flatMap(pump => pump?.extractedAir?.ownUnit ? [[pump.extractedAir.ownUnit.unitId, pump.extractedAir.ownUnit]] : [])).values()]
}
/** The ventilation of a group as the engine gets it: one or more systems. */
export const ventilationOf = declared => withUnitsApart(declared.system, unitsOf(declared))

/** Every extraction of a group with its place among the systems of the engine. A unit that also blows air in stands before the extraction beside it. */
function extractionsOf(systems, first) {
  let next = first
  const found = systems.flatMap(system => {
    const { besideExtraction: beside } = system, extraction = beside ?? system, at = next + (beside ? 1 : 0)
    next += systemsOfFlats(system).length
    return extraction.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' ? [] : [extraction, ...extraction.otherSystems ?? []].map(({ systemId }, k) => ({ extraction, systemId, place: at + k }))
  })
  return { found, next }
}
/** The sources of a building. `groups`: the ventilation of each group, `systems`, and its homes, in the order of the engine. */
export function sourcesOf(groups) {
  const list = []
  let next = 0
  const extractions = groups.map(({ systems }) => { const own = extractionsOf(systems, next); next = own.next; return own.found })
  return { list,
    /** The number of the source for the machines of the group at `place`. `sets`: how often the library gives the machines all the air, as where each home has its own. `limited`: how much they can take depends on the air. */
    numberOf({ extractedAir: air, limited, sets }, place) {
      refuse(place === undefined, 'EQUIPMENT', 'a heat pump on extracted air for several groups')
      const all = extractions[place], { homes } = groups[place], name = air.ownUnit?.unitId ?? air.systemId, unit = name === undefined && all.length === 1 ? all[0] : all.find(({ systemId }) => systemId === name)
      refuse(unit === undefined, 'EQUIPMENT', 'a heat pump on the air of this ventilation')
      const lowest = limited && air.lowestOutletC !== 'NONE' ? air.lowestOutletC : NO_LIMIT
      // The engine has the air of the system once. Without a limit its amount has no effect.
      refuse(lowest !== NO_LIMIT && !near(sets * (air.timesMeanHome ?? 1), homes), 'EQUIPMENT', 'heat pumps with a limit on the extracted air that each have all of it')
      const fanW = homes * lib.extractionPathOf(unit.extraction, unit).fanW
      return list.push([air.addsOutdoorAir ? MIXED_AIR : STALE_AIR, 1, unit.place, air.outsideDuctResistanceM2KPerW, air.ductAmbientReductionFactor, fanW, fanW, fanW, 1, lowest]) - 1
    } }
}
