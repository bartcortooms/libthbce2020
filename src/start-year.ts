import { weatherFor } from './climate.js'
import { startResidentialBbio } from './method/authoring/residential-evaluation-house.js'
import { peopleOfZone, sharedInZones, total, type ZoneOfGroups } from './groups-together.js'
import { prepareEvaluation, startResidentialYear, type EvaluationPlan } from './method/authoring/residential-composed-evaluation.js'
import { SimulationDiagnostics } from './method/validation/invariants/invariant-violation-log.js'
import { annexEditionOf } from './method/core/regulatory/annex-edition.js'
import { startOfficeDh } from './office-dh.js'
import { startOfficeEnergy } from './office-energy.js'
import { calculateBuildingThermalBridgeRatio } from './method/indicators/bbio/thermal-bridge-ratio.js'
import { AnnualSimulation } from './method/simulation/annual-simulation.js'
import type { BuildingPartsBbioInput } from './method/simulation/building-parts-bbio.js'
import { preflightBuildingPartsBbio } from './method/simulation/building-parts-bbio-preflight.js'
import { spacesBeside, type SpacesBeside } from './shared-spaces.js'
import { withSpaces } from './simulate.js'
import { planOf, type Study } from './study.js'

/**
 * @internal Begins the year of a figure and stops after its first hour. The library checks many declarations only there, so `preflight` does not
 * tell everything. The fast calculation asks this, because it may not answer for a study that the library refuses.
 * @throws what stops the library. `simulate` reports it in place of a result.
 */
export function startYear(study: Study, indicator: 'bbio' | 'dh' | 'cep'): void {
  // The messages of the library go nowhere here, but without a place for them some become errors.
  new SimulationDiagnostics().run(() => start(study, indicator))
}

/** The places of the groups behind each plant and behind the same panels, counted through all zones, and the building of each of them when there are several. */
export interface SharedPlaces { readonly plants: readonly (readonly number[])[], readonly panels: readonly (readonly number[])[], /** Machines for the air serve several groups (AMB-271). */ readonly air?: boolean, readonly buildings?: readonly number[] }
function sharedPlacesIn(zones: readonly ZoneOfGroups[]): SharedPlaces {
  const all = zones.flatMap(zone => zone.studies).map((_, i) => i)
  if (all.length === 1) return { plants: [], panels: [] }
  const { plants, panels, air } = sharedInZones(zones)
  return { plants, air, panels: panels ? [all] : [] }
}
/** For each group, what the surfaces of the others in its building conduct to the sunlit spaces that it shares with them (AMB-371). `buildings`: that of each zone. */
function spacesIn(zones: readonly ZoneOfGroups[], buildings: readonly number[] = zones.map(() => 0)): readonly (SpacesBeside | undefined)[] {
  return [...new Set(buildings)].flatMap(building => {
    const own = zones.filter((_, z) => buildings[z] === building), declared = own.flatMap(zone => zone.declared)
    return spacesBeside(own.flatMap(zone => zone.studies), declared, i => `groups[${i}]`, own.flatMap(zone => zone.homes).map((count, i) => count / (declared[i]!.building.zones[0]!.dwellingInfo?.numberOfDwellings ?? 1)))
  })
}
/**
 * @internal The same for every group of one zone of homes, or of the two zones of a building, with what they know of the others: the people and the flats of
 * their zone, and the common plant and panels. Returns the plan of each, for each zone, which counts them too. `given`: what the zones of several buildings share. `withUses`: their plant serves other uses too (AMB-462).
 */
export function startZones(zones: readonly ZoneOfGroups[], indicator: 'dh' | 'cep', given?: SharedPlaces, withUses = false): EvaluationPlan[][] {
  const homes = zones.flatMap(zone => zone.homes), areas = zones.flatMap(zone => zone.areas), shared = given ?? sharedPlacesIn(zones), sum = (of: readonly number[], places: readonly number[]) => total(places.map(k => of[k]!)), spaces = spacesIn(zones, given?.buildings)
  const inBuilding = (place: number) => shared.buildings && { inBuilding: total(homes.filter((_, k) => shared.buildings![k] === shared.buildings![place])) }
  let next = 0
  return zones.map(zone => {
    const people = peopleOfZone(zone)
    return zone.studies.map((study, i) => {
      const state = planOf(study), place = next++, [onPlant, onPanels] = [withUses ? [homes.map((_, k) => k)] : shared.plants, shared.panels].map(sets => sets.find(own => own.includes(place)))
      if (state.kind !== 'house') throw new Error('Each group needs its installed equipment.')
      const beside = spaces[place], request = beside ? withSpaces(state.request, beside) : state.request
      const plan = (people && indicator === 'cep') || onPanels || onPlant || beside
        ? prepareEvaluation(request, { ...(onPanels && { onPanels: sum(homes, onPanels) }), ...(onPlant && { onPlant: sum(homes, onPlant), withUses, ...inBuilding(place) }) }, people?.flats) : state.plan
      new SimulationDiagnostics().run(() => { startResidentialYear(indicator, request, weatherFor(study.climate), plan, { ...people, ...(shared.air && { airMachines: { homes: zone.homes[i]! } }), ...(beside && { aroundSpaces: [...new Set([...beside.values()].flat().map(({ groupId }) => groupId))] }),
        ...(onPanels && { panels: { homes: zone.homes[i]!, homesTogether: sum(homes, onPanels), areaShare: zone.areas[i]! / sum(areas, onPanels), other: [], own: [] } }) }) })
      return plan
    })
  })
}

function start(study: Study, indicator: 'bbio' | 'dh' | 'cep'): void {
  const state = planOf(study), weather = weatherFor(study.climate)
  if (indicator === 'bbio') {
    const inputs = state.kind === 'house' ? state.plan.bbio.value : state.prepared
    if (inputs === undefined) throw new Error('The library has not prepared the Bbio of this study.')
    return startResidentialBbio(inputs, weather)
  }
  if (state.kind !== 'house') {
    if (state.office === undefined) throw new Error('A study without equipment has no DH and no Cep.')
    const { office, prepared: { building }, input } = state
    if (indicator === 'cep') startOfficeEnergy(office.equipment, building, weather, annexEditionOf(input.dhFiling?.permitDepositDate))
    // The lump sum for cooling in the Cep needs the DH too.
    return startOfficeDh(office, building, weather)
  }
  startResidentialYear(indicator, state.request, weather, state.plan)
}

/** @internal The same for the Bbio of a building in parts, which `prepareBbioParts` gave. */
export function startBbioParts(request: BuildingPartsBbioInput): void {
  for (const { part } of preflightBuildingPartsBbio(request)) {
    new SimulationDiagnostics().run(() => {
      new AnnualSimulation(request, part).start()
      calculateBuildingThermalBridgeRatio(part.building)
    })
  }
}
