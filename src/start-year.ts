import { weatherFor } from './climate.js'
import { startResidentialBbio } from './method/authoring/residential-evaluation-house.js'
import { peopleOfZone, sharedInZone, total, type ZoneOfGroups } from './groups-together.js'
import { prepareEvaluation, startResidentialYear, type EvaluationPlan } from './method/authoring/residential-composed-evaluation.js'
import { SimulationDiagnostics } from './method/validation/invariants/invariant-violation-log.js'
import { annexEditionOf } from './method/core/regulatory/annex-edition.js'
import { startOfficeDh } from './office-dh.js'
import { startOfficeEnergy } from './office-energy.js'
import { calculateBuildingThermalBridgeRatio } from './method/indicators/bbio/thermal-bridge-ratio.js'
import { AnnualSimulation } from './method/simulation/annual-simulation.js'
import type { BuildingPartsBbioInput } from './method/simulation/building-parts-bbio.js'
import { preflightBuildingPartsBbio } from './method/simulation/building-parts-bbio-preflight.js'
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

/**
 * @internal The same for every group of a zone of homes, with what they know of the others: the people and the flats of the zone, and the common panels.
 * Returns the plan of each, which counts them too.
 */
export function startGroups(zone: ZoneOfGroups, indicator: 'dh' | 'cep'): EvaluationPlan[] {
  const people = peopleOfZone(zone), homesTogether = total(zone.homes), shared = zone.studies.length > 1 ? sharedInZone(zone) : undefined, together = shared && (shared.panels || shared.plants.length > 0)
  return zone.studies.map((study, i) => {
    const state = planOf(study)
    if (state.kind !== 'house') throw new Error('Each group needs its installed equipment.')
    const plan = people && (indicator === 'cep' || together) ? prepareEvaluation(state.request, { ...(shared?.panels && { onPanels: homesTogether }), ...(shared?.plants.length && { onPlant: homesTogether }) }, people.flats) : state.plan
    new SimulationDiagnostics().run(() => { startResidentialYear(indicator, state.request, weatherFor(study.climate), plan, { ...people,
      ...(shared?.panels && { panels: { homes: zone.homes[i]!, homesTogether, areaShare: zone.areas[i]! / total(zone.areas), other: [], own: [] } }) }) })
    return plan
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
