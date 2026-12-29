// Ventilation at random for a random house: extraction that follows the humidity, or air blown in as well through a heat exchanger.
import { dice } from './random-house.js'

/** The flow of a year from an assessment, with the peak flow in some hours of the week. */
function byHumidity({ between, one }, air) {
  const { system } = air, { baseFlow, overrun, leakageClass, ducts, groupId, systemId, mouthId } = system.extract, words = 'A random house'
  const assessment = { id: 'random-assessment', certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT', equivalentFlow: baseFlow, peakFlow: baseFlow * between(1.2, 2), peakHoursPerWeek: one([7, 14]),
    overrunFactor: overrun === 'UNCERTIFIED' ? 1.3 : 1.15, installedCompositionReference: words, durationReference: words, inletCharacteristicReference: words }
  Object.assign(air, {
    kind: 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION',
    system: { ...system, kind: 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', fans: { ...system.fans, peakHoursPerWeek: assessment.peakHoursPerWeek },
      extract: { groupId, systemId, mouthId, usage: 'INDIVIDUAL_HOUSE', systemKind: 'SINGLE_FLOW', direction: 'EXTRACT', leakageClass, ducts, assessment } },
    assessedVentilationYear: { assessmentId: assessment.id, applicability: 'FULL_EVALUATED_YEAR', applicabilityReference: words, fanPowerReference: words, inletCharacteristicReference: words,
      inletTopology: air.airInlets === 'NONE' ? 'NONE' : air.airInlets.kind }
  })
}

function balanced({ chance, between, one }, declaration, air, { system }, groupId) {
  const mouth = (each, flow) => ({ ...each, groupId, baseFlow: flow, peakFlow: flow, overrun: one(['UNCERTIFIED', 'CERTIFIED_AUTOREGULATING']), leakageClass: one(['A', 'B', 'C']),
    ducts: { ...each.ducts, area: between(0, 25), heatedVolumeLeakageFraction: between(0, 1) }, outsideDuctResistanceM2KPerW: between(0, 2) })
  const flow = between(80, 200)
  Object.assign(air, { kind: 'FIXED_DOUBLE_FLOW_VENTILATION', airInlets: 'NONE', system: { ...structuredClone(system), groupId,
    supply: mouth(system.supply, flow * between(0.8, 1.2)), extract: mouth(system.extract, flow), ductAmbientReductionFactor: between(0, 1),
    fans: { supplyBaseW: between(5, 25), supplyPeakW: between(25, 60), extractBaseW: between(5, 25), extractPeakW: between(25, 60), peakHoursPerWeek: one([7, 14]) },
    exchanger: { ...system.exchanger, efficiencyStatus: one(['CERTIFIED', 'JUSTIFIED', 'DECLARED']), efficiency: between(0.5, 0.95), electricalPowerW: one([0, 10]), bypass: chance(0.5) ? { kind: 'NONE' }
      : { kind: 'TEMPERATURE_CONTROLLED', heatingOutdoorThreshold: between(8, 14), heatingIndoorThreshold: between(21, 24), otherOutdoorThreshold: between(8, 14), otherIndoorThreshold: between(20, 23) } } } })
  delete air.assessedVentilationYear
  const { dh, thc } = declaration.installation.house, density = 1.2
  for (const seed of dh.numericalStartupSeeds) seed.previousSupplyDensity = density
  thc.initialCheckpoint.state.previousSupply = { endHour: 0, densityConvention: 'annex-iii-6.3-dry-20c', density }
}

/** @param declaration what `withEquipment` made. @param doubleFlow the declaration of the example of that name. @param kind to choose one. */
export function withAir(seed, declaration, doubleFlow, kind) {
  const random = dice(seed + 300_000), chosen = kind ?? random.one(['extract', 'extract', 'humidity', 'balanced'])
  const { installation } = declaration, air = installation.components.find(({ id }) => id === installation.services.VENTILATION)
  if (chosen === 'humidity') byHumidity(random, air)
  if (chosen === 'balanced') balanced(random, declaration, air, doubleFlow.installation.components.find(({ id }) => id === doubleFlow.installation.services.VENTILATION), air.system.groupId)
  const name = { humidity: 'HYGRO_SINGLE_FLOW', balanced: doubleFlow.actualEquipment.ventilation }[chosen]
  if (name) for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.ventilation = name
  return declaration
}
