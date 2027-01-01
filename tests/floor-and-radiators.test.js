// A heated floor downstairs and radiators upstairs, on two circuits behind one heat pump (AMB-635).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleAttic, exampleFloorCet, exampleFloorCooling, exampleGroundCooling, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { partOfRadiators, resolveDhSingleUnderfloorEmitter } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { calculateSharedHpGroupHydraulicHour, deriveUnderfloorIntergroupMaximum, requireSharedHpHydronicPairing } from '../dist/method/core/thermal-model/underfloor-hydraulic-hour.js'

const byDefault = { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, source = 'test'
const radiators = servedAreaRatio => ({ servedAreaRatio, spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: byDefault })
const emitter = (part, lost = 0.22 * 0.19) => ({ kind: 'SINGLE_HYDRONIC_UNDERFLOOR', integratedFloorId: 'slab', floorInertia: 'BUILDING_INTEGRATED_STRONG', ceilingBand: 'BELOW_4', temporalControl: byDefault,
  servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: 1, equivalentFloorUValueWPerM2K: lost }, radiators: radiators(part) })

describe('the house of the specification with a floor and radiators, in one hour', () => {
  // Written from the official text alone, by another program: spec/buildings/house-with-floor-heating-and-radiators.yaml.
  const { calculations } = JSON.parse(readFileSync(new URL('../spec/year/buildings/house-with-floor-heating-and-radiators.json', import.meta.url), 'utf8'))
  const steps = new Map(calculations['Th-C'].hours.heating.expected.map(({ step, results }) => [step, results]))
  const need = steps.get('heating-and-cooling-need@group'), { theta_e: outdoorAirC, theta_base_ext: baseOutdoorC } = steps.get('outdoor-climate@building')
  const law = designDepartureC => ({ kind: 'OUTDOOR_MODULATED', designDepartureC, minimumDepartureC: 20, baseOutdoorC, limitOutdoorC: 15 })
  const circuit = { groupId: 'g', groupCircuitId: 'c', intergroupId: 'i', generationId: 'p', groupType: 1, intergroupType: 1, function: 'HEATING', flowControl: 'CONSTANT_CONTINUOUS', temperatureControl: law(35),
    nominalEmitterDropK: 5, nominalFlowM3PerHour: 0.4, pumpControl: 'CONSTANT_SPEED', groupPumpPowerW: 45,
    feeder: { heatedLengthM: 8, heatedLinearUWattsPerMK: 0.25, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0 }, intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 },
    radiators: { flowControl: 'VARIABLE', temperatureControl: law(45), nominalEmitterDropK: 7, nominalFlowM3PerHour: 0.3, residualFlowM3PerHour: 0.05, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', groupPumpPowerW: 30,
      network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM: 36, heatedLinearUWattsPerMK: 0.25, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, declarationReference: source } } }
  const floor = emitter(52 / 108)
  const hour = calculateSharedHpGroupHydraulicHour(circuit, { groupId: 'g', emitterWaterRequest: need.Q_sys_ch, ...partOfRadiators(floor), meanIndoorAirC: steps.get('group-heat-balance@group/real-power').theta_i_mean,
    outdoorAirC, unheatedBufferFactor: 1, relaunch: false })

  it('asks each emitter for the heat of its rooms, and the floor for what it loses', () => {
    const { backLossFraction } = resolveDhSingleUnderfloorEmitter(floor)
    expect(need.Q_sys_ch_brut / (1 - backLossFraction)).toBeCloseTo(need.Q_sys_ch, 6)
    expect(hour.circuits.floor.askedWh).toBeCloseTo(need.Q_sys_ch_em[0], 6)
    expect(hour.circuits.radiators.askedWh).toBeCloseTo(need.Q_sys_ch_em[1], 6)
  })

  it('gives each circuit its own water, losses and pump', () => {
    for (const [name, one] of Object.entries(hour.circuits)) {
      const pipes = name === 'floor' ? 'floor-pipes' : 'radiator-pipes', water = steps.get('temperatures-of-the-heating-pipes@' + pipes), lost = steps.get('losses-of-the-heating-pipes@' + pipes)
      expect(one.departureC).toBeCloseTo(water.theta_dep, 8)
      expect(one.returnC).toBeCloseTo(water.theta_ret, 8)
      expect(one.flowM3PerHour).toBeCloseTo(water.q_eff, 8)
      expect(one.pipeLossWh).toBeCloseTo(lost.phi_pertes_vc_ds, 6)
      expect(one.pumpWh).toBeCloseTo(lost.W_aux_ds, 6)
    }
  })

  it('shows the heat pump one network: the warmer departure, and the returns mixed by their flow', () => {
    const both = steps.get('pipes-between-groups@shared-pipes'), recovered = steps.get('recovered-losses@group')
    expect(hour.generationFreshRequest).toBeCloseTo(both.Q_sys_ch, 6)
    expect(hour.departureC).toBeCloseTo(both.theta_dep, 8)
    // Eq. 905 with the lowest departure would give 27.49 °C, too cold for the radiators.
    expect(hour.departureC - hour.circuits.floor.departureC).toBeCloseTo(32.4897959184 - 27.493877551, 8)
    expect(hour.returnC).toBeCloseTo(both.theta_ret, 8)
    expect(hour.generationNetworkMeanC).toBeCloseTo(both.theta_moy, 8)
    expect(deriveUnderfloorIntergroupMaximum(circuit)).toBeCloseTo(both.theta_max_ch, 10)
    expect(hour.recoveredForNextHour.convective + hour.recoveredForNextHour.radiative).toBeCloseTo(recovered.phi_pertes_dgr_recup + recovered.phi_aux_dgr_recup, 6)
  })

  it('takes the class of the emitter that heats most, and the floor when both heat as much', () => {
    expect([0.3, 0.5, 0.6].map(part => requireSharedHpHydronicPairing(emitter(part), circuit))).toEqual([1, 1, 2])
  })
})

const pipes = heatedLengthM => ({ kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, declarationReference: source })
const upstairs = { flowControl: 'CONSTANT_INTERMITTENT', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 45 }, nominalEmitterDropK: 7, nominalFlowM3PerHour: 0.4, pumpControl: 'CONSTANT_SPEED', groupPumpPowerW: 20, network: pipes(30) }
const source1 = exampleFloorCooling()
/** The two-storey example with a heated floor, on outdoor air. */
function house ({ part, circuit = upstairs, edit = () => {} } = {}) {
  const { installation, initial, scenario } = globalThis.structuredClone(source1), base = exampleAttic()
  delete installation.cooling
  delete base.envelope.slab.physicalElection
  scenario.actualEquipment.cooling = 'NONE'
  installation.hp.heating.compressor.emitterTypology = { kind: 'SOURCE_HEATING_EMITTER_TYPOLOGY' }
  if (part === undefined) installation.floorEmitter.storeyPlacement = 'GROUND_SLAB_ONLY'
  else {
    installation.floorEmitter.radiators = radiators(part)
    if (circuit) installation.hydraulic.radiators = circuit
    installation.generationControl.distributionMaximumC = 41.5
  }
  const all = { ...base, scenario, initial, installation }
  edit(all.installation)
  return all
}
const study = options => { const declared = house(options); return compile(declared, teachingClimate(siteOf(declared))) }

describe('the year of a house with a floor downstairs and radiators upstairs', () => {
  let mixed, report
  beforeAll(async () => {
    mixed = study({ part: 0.5 })
    report = await simulate(mixed, { hours: 'all', ledger: true })
  }, 120000)

  it('has the heat pump work for the radiators, and keeps the floor cooler', () => {
    const warm = report.hours.energy.map(({ airWater }) => airWater).filter(hour => hour?.circuits?.floor.askedWh > 0)
    expect(warm.length).toBeGreaterThan(1000)
    for (const { circuits, departureC } of warm) {
      expect([circuits.floor.departureC, circuits.radiators.departureC, departureC]).toEqual([35, 45, 45])
      expect(circuits.floor.askedWh).toBeGreaterThan(circuits.radiators.askedWh)
    }
  })

  it('uses more than a floor with the same rooms, because its water is warmer', async () => {
    const alone = await simulate(study(), { indicators: ['cep'] })
    expect(report.cep.value).toBeGreaterThan(alone.cep.value)
    expect(report.bbio.value).toBeGreaterThan(0)
    expect(report.assumptions.filter(({ source: from }) => from === 'AMB-635')).toHaveLength(1)
  }, 120000)

  it('closes the heat balance of the rooms in every hour', () => {
    const residuals = report.hours.comfortLedger.filter(({ component }) => component === 'balance-residual').map(({ quantity }) => Math.abs(quantity))
    expect(Math.max(...residuals)).toBeLessThan(1e-6)
  })

  it('is refused by name in the fast calculation', async () => {
    const fast = await loadFast()
    for (const indicator of ['dh', 'cep']) expect(fast[indicator](mixed).reason).toContain('a heated floor and radiators on two circuits')
    expect(fast.bbio(mixed).bbio).toBeCloseTo(report.bbio.value, 6)
  })

  it('gives the same once saved and read again', async () => {
    const again = await simulate(compileDeclaration(JSON.parse(JSON.stringify(declaration(mixed))), teachingClimate(siteOf(house()))), { indicators: ['cep'] })
    expect(again.cep.value).toBe(report.cep.value)
  }, 120000)
})

describe('what a declaration can say about them', () => {
  const refusal = options => { try { study(options) } catch (error) { return error.issues?.map(({ path, message }) => path + ' ' + message).join('\n') ?? String(error) } return 'nothing refused' }

  it('needs the radiators and their circuit, and a part for each', () => {
    expect(refusal({ part: 0.5 })).toBe('nothing refused')
    expect(refusal({ part: 0.5, circuit: null })).toContain('hydraulic.radiators')
    expect(refusal({ part: 1 })).toContain('floorEmitter.radiators.servedAreaRatio')
    expect(refusal({ part: 0.5, circuit: { ...upstairs, feeder: {} } })).toContain('hydraulic.radiators.feeder')
    expect(refusal({ part: 0.5, circuit: { ...upstairs, flowControl: 'VARIABLE' } })).toContain('hydraulic.radiators')
    expect(refusal({ part: 0.5, edit: ({ floorEmitter }) => { floorEmitter.storeyPlacement = 'GROUND_SLAB_ONLY' } })).toContain('Leave storeyPlacement out')
  })

  it('takes them with a heat pump that only heats the rooms too', () => {
    const separate = exampleFloorCet(), { installation } = separate
    installation.floorEmitter.radiators = radiators(0.3)
    installation.hydraulic.radiators = upstairs
    installation.generationControl.distributionMaximumC = 41.5
    const { installation: { components } } = declaration(compile(separate, teachingClimate(siteOf(separate))))
    expect(components.some(component => component.installation?.emitter?.radiators?.servedAreaRatio === 0.3)).toBe(true)
  })

  it('does not cool a floor that has radiators beside it', () => {
    const ground = exampleGroundCooling()
    ground.installation.floorEmitter.radiators = radiators(0.3)
    ground.installation.hydraulic.radiators = upstairs
    expect(() => compile(ground, teachingClimate(siteOf(ground)))).toThrow(/radiators beside it is not calculated/)
  })
})
