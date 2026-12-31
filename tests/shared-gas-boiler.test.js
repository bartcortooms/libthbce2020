// AMB-218: one gas boiler for all homes of a building, with shared heating pipes (Annexe III §§8.9 and 8.10) and a hot water loop (§9.8.3.2).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { sharedHeatingPipesHour, sharedHeatingPipesIssue } from '../dist/method/core/thermal-model/shared-heating-pipes.js'
import { flatsOf } from './flats-fixture.js'

const vectors = JSON.parse(readFileSync(new URL('../spec/vectors/losses-of-the-shared-heating-pipes.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(wanted)))
const pumps = { none: 'NO_PUMP', 'constant-speed': 'CONSTANT_SPEED', 'constant-pressure': 'VARIABLE_CONSTANT_PRESSURE', 'reduced-pressure': 'VARIABLE_REDUCED_PRESSURE' }

const climate = teachingClimate(siteOf(exampleCombi()))
const homes = 4
/** 100 m in the rooms and 30 m through a cellar with b = 0.8, for four flats. */
const pipes = { kind: 'SHARED_PIPES', homes, heatedLengthM: 100, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 30, unheatedLinearUWattsPerMK: 0.25,
  bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 80 }
const loop = { kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
/** A machine of which every value is declared, so that nothing follows from its size. */
const known = { nominalEfficiency: { status: 'CERTIFIED', valuePercentPCS: 87, source: 'test' }, intermediateEfficiency: { status: 'CERTIFIED', valuePercentPCS: 95, source: 'test' } }
const watts = value => ({ status: 'MEASURED', value, source: 'test' })
const boilerOf = study => study.installation.components.find(({ kind }) => kind === 'NATURAL_GAS_CONDENSING_COMBI_BOILER')
/** Four flats with a boiler each, or with one of four times the size for all. */
function flats(shared, change = () => {}) {
  const study = flatsOf(declaration(compile(exampleCombi(), climate)), homes), boiler = boilerOf(study), { generator } = boiler.installation, times = shared ? homes : 1
  Object.assign(generator, known, { nominalPower: 20000 * times, intermediatePower: 6000 * times, standbyLoss: watts(100 * times),
    standbyAuxiliary: watts(5 * times), intermediateAuxiliary: watts(20 * times), nominalAuxiliary: watts(40 * times) })
  if (shared) boiler.installation.homes = homes
  change(boiler)
  return compileDeclaration(study, climate)
}
const run = (study, options) => simulate(study, options)

describe('heating pipes that homes share', () => {
  const cases = vectors.cases.filter(({ given, expect: wanted, readings }) => wanted !== 'refused' && !readings && given.b_therm >= 0 && given.b_therm <= 1 && given.q_nom_ch_ds.some(flow => flow > 0))
  it.each(cases)('follow the specification: $id', ({ given, expect: wanted }) => {
    const sum = values => values.reduce((total, value) => total + value, 0)
    const network = { kind: 'SHARED_PIPES', homes: 1, heatedLengthM: given.L_vc, unheatedLengthM: given.L_hvc, heatedLinearUWattsPerMK: given.U_moyen_vc_ch, unheatedLinearUWattsPerMK: given.U_moyen_hvc_ch,
      bufferThermalCoefficient: given.b_therm, pumpControl: pumps[given.id_circ_ch], pumpPowerW: given.id_circ_ch === 'none' ? 0 : given.P_aux_ch }
    expect(sharedHeatingPipesIssue(network)).toBeUndefined()
    const found = sharedHeatingPipesHour(network, { lossModulation: given.delta_fonct ? Math.max(...given.Mod_pertes_ds) : 0, effectiveFlowM3PerHour: given.q_eff,
      nominalFlowM3PerHour: sum(given.q_nom_ch_ds), meanWaterC: given.theta_moy, outdoorAirC: given.theta_ext })
    near(found.insideLossWh, wanted.phi_pertes_vc_dp, 'loss in the rooms')
    near(found.outsideLossWh, wanted.phi_pertes_hvc_dp, 'loss outside')
    near(found.pumpWh, wanted.W_aux, 'pump')
    near(sum(given.Q_sys_ch_ds) + found.insideLossWh + found.outsideLossWh, wanted.Q_sys_ch, 'demand on the plant')
  })
  it('are compared in enough cases', () => expect(cases.length).toBeGreaterThan(60))

  it.each([
    ['.homes', { homes: 0 }], ['.heatedLengthM', { heatedLengthM: undefined }], ['.unheatedLinearUWattsPerMK', { unheatedLinearUWattsPerMK: -1 }],
    ['.bufferThermalCoefficient', { bufferThermalCoefficient: 1.1 }], ['.pumpControl', { pumpControl: 'FAST' }], ['.pumpPowerW', { pumpControl: 'NO_PUMP' }],
    ['.colour', { colour: 'red' }], ['.kind', { kind: 'PIPES' }], ['', { kind: 'NO_PHYSICAL_BRANCH' }]
  ])('name what is wrong at "%s"', (at, change) => {
    expect(sharedHeatingPipesIssue({ ...pipes, ...change }).at).toBe(at)
  })
})

describe('one boiler for four flats', () => {
  it('gives the same as a boiler in each flat of a quarter of its size', async () => {
    const [own, one] = [await run(flats(false)), await run(flats(true))]
    for (const key of ['dh', 'cep']) {
      expect(own[key].status).toBe('computed')
      expect(one[key].value).toBeCloseTo(own[key].value, 8)
    }
    expect(one.finalEnergy.value).toBeCloseTo(own.finalEnergy.value, 6)
  }, 60000)

  it('has the default efficiency of its whole power', async () => {
    // Eqs. 1072 and 1073 add the logarithm of the power in kW: a boiler of 80 kW is better than four of 20 kW, by log10(4) = 0.6 points of the lower heating value.
    const byDefault = ({ installation: { generator } }) => Object.assign(generator, { nominalEfficiency: { status: 'SOURCE_DEFAULT', source: 'test' }, intermediateEfficiency: { status: 'SOURCE_DEFAULT', source: 'test' } })
    const gas = async shared => (await run(flats(shared, byDefault), { indicators: ['finalEnergy'] })).finalEnergy.detail.annual.sharedGas.totalConsumed
    const ratio = await gas(true) / await gas(false)
    // At part load that is 103 + log10(80) against 103 + log10(20), before the effect of the water.
    expect(ratio).toBeLessThan(1)
    expect(ratio).toBeGreaterThan(1 - 1.2 * Math.log10(4) / 100)
  }, 60000)

  it('also makes up for what the shared pipes and the loop lose', async () => {
    const plain = await run(flats(true), { hours: 'all' })
    const piped = await run(flats(true, boiler => {
      boiler.installation.hydraulic.intergroup = pipes
      boiler.hotWater.declaration.primaryNetwork = loop
    }), { hours: 'all' })
    expect([piped.dh.status, piped.cep.status]).toEqual(['computed', 'computed'])
    const { temperatureControl: { designReturnC }, nominalEmitterDropK, nominalFlowM3PerHour } = boilerOf(declaration(flats(true))).installation.hydraulic
    const meanC = designReturnC + nominalEmitterDropK / 2, waterHeat = 998 * 1.163
    const running = piped.hours.energy.filter(hour => hour.heatingNeed.emitterRequestWh > 0)
    expect(running.length).toBeGreaterThan(1000)
    for (const hour of piped.hours.energy) {
      // Eq. 856: the pipes are warm for the part of the hour in which the circuits of the homes run.
      const part = Math.min(1, hour.heatingNeed.emitterRequestWh / (waterHeat * nominalFlowM3PerHour * nominalEmitterDropK))
      // Eq. 924: the cellar is between outdoors and 20 °C.
      const cellarC = 0.8 * hour.outdoorC + 0.2 * 20
      near(hour.sharedHeatingPipes.insideLossWh, part * 0.2 * 100 * (meanC - 20) / 4, 'inside')
      near(hour.sharedHeatingPipes.outsideLossWh, part * 0.25 * 30 * (meanC - cellarC) / 4, 'cellar')
      near(hour.sharedHeatingPipes.pumpWh, part * 80 / 4, 'pump')
      // 0.2 · 60 · (50.5 − 20) = 366 W, for four homes (AMB-195).
      near(hour.hotWaterLoop.insideLossWh, 91.5, 'loop')
    }
    const { annual } = piped.finalEnergy.detail, before = plain.finalEnergy.detail.annual
    expect(before).not.toHaveProperty('sharedHeatingPipes')
    expect(before).not.toHaveProperty('hotWaterLoop')
    // The pumps of the circuits run a little less, because the pipes warm the rooms. The others are those of the pipes and of the loop.
    const added = annual.electricity.consumed.distributionAuxiliary - before.electricity.consumed.distributionAuxiliary
    expect(annual.hotWaterLoop.pumpWh).toBeCloseTo(87600, 6)
    expect(added).toBeLessThan(annual.sharedHeatingPipes.pumpWh + 87600)
    expect(added).toBeGreaterThan(0.9 * (annual.sharedHeatingPipes.pumpWh + 87600))
    expect(annual.sharedGas.consumed.heating).toBeGreaterThan(0)
    expect(annual.sharedGas.consumed.ecs - before.sharedGas.consumed.ecs).toBeGreaterThan(8760 * 91.5 / 1.11)
    // The loop is warm in summer too, and the rooms get 60 % of it.
    expect(piped.dh.value).toBeGreaterThan(plain.dh.value)
  }, 120000)

  it('warms no room from outside the heated volume', async () => {
    const outdoors = flats(true, ({ installation }) => { installation.generator.location = 'UNHEATED'; installation.unheatedBufferFactor = 1 }), outside = await run(outdoors), fast = await loadFast()
    const inside = await run(flats(true))
    expect(outside.dh.status).toBe('computed')
    expect(outside.dh.value).toBeLessThan(inside.dh.value)
    expect(outside.cep.value).toBeGreaterThan(inside.cep.value)
    // The calculation in Rust has the four homes together, and not their mean.
    expect(fast.dh(outdoors).dh).toBeCloseTo(outside.dh.value, 3)
    expect(fast.cep(outdoors).cep).toBeCloseTo(outside.cep.value, 4)
  }, 60000)

  it('has the same pipes when heat pumps feed them', async () => {
    const study = flatsOf(declaration(compile(exampleHouse('air-water'), climate)), homes)
    study.installation.components.find(({ hydraulic }) => hydraulic).hydraulic.intergroup = pipes
    const { finalEnergy } = await run(compileDeclaration(study, climate), { indicators: ['finalEnergy'] })
    expect(finalEnergy.status).toBe('computed')
    const { sharedHeatingPipes, electricity } = finalEnergy.detail.annual
    // The pump of the shared pipes has 20 W for each flat and that of its circuit 24 W. Both run as long as the circuit does (Eqs. 862 and 908).
    expect(electricity.consumed.distributionAuxiliary / sharedHeatingPipes.pumpWh).toBeCloseTo(44 / 20, 9)
  }, 60000)

  it('is refused when it serves other homes than those of the building', async () => {
    const paths = async change => {
      const { dh, cep } = await run(flats(true, change))
      expect(dh.status).not.toBe('computed')
      expect(cep.status).not.toBe('computed')
      return JSON.stringify(dh)
    }
    expect(await paths(({ installation }) => { installation.homes = 5 })).toContain('installation.homes')
    expect(await paths(({ installation }) => { installation.hydraulic.intergroup = { ...pipes, homes: 8 } })).toContain('intergroup.homes')
    expect(await paths(({ hotWater }) => { hotWater.declaration.primaryNetwork = { ...loop, homes: 3 } })).toContain('primaryNetwork.homes')
    expect(await paths(({ hotWater }) => { hotWater.declaration.primaryNetwork = { ...loop, pumpPowerW: -1 } })).toContain('primaryNetwork.pumpPowerW')
  })
})
