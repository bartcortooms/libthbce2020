// AMB-372: homes of one group with different equipment: gas boilers of several sorts, and electric heaters with an electric tank.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, siteOf, simulate, teachingClimate } from 'libthbce2020'
import { expectSameInFast } from './fast-beside-library.js'
import { codes, component, electricTank, heatedByGas, replaced, run, study, unlikeFlats } from './rsee-homes.js'
import { clone } from './water-heater-groups.js'

const { declaration } = importRseeEnergy(heatedByGas(2, { usage: 2 })), climate = teachingClimate(siteOf(declaration))
/** The two flats with the taps of each apart, and with `change` made to the boiler. */
function flats(change = () => {}) {
  const own = clone(declaration), boiler = component(own, 'boiler'), { mixingShares, applianceClass, ...emitter } = boiler.hotWater.emitter
  const taps = { homes: 1, areaShare: 0.5, mixingShares, applianceClass }
  boiler.hotWater.emitter = { ...emitter, kind: 'MEAN_HOME_ECS_EMITTER', outlets: [taps, clone(taps)] }
  change(boiler)
  return own
}
/** The circuit of some homes: their part of the pipes, the flow and the pump of the mean home. */
function circuitOf(hydraulic, part, name = '') {
  const { network } = hydraulic
  return { ...clone(hydraulic), nominalFlowM3PerHour: part * hydraulic.nominalFlowM3PerHour, groupPumpPowerW: part * hydraulic.groupPumpPowerW,
    network: { ...network, heatedLengthM: part * network.heatedLengthM, unheatedLengthM: part * network.unheatedLengthM },
    ...(name ? { generationId: name + '-generation', groupCircuitId: name + '-circuit', intergroupId: name + '-branch' } : {}) }
}
function otherBoilers({ installation: { ecsOperatingWaterC, ecsOperatingWaterSource, unheatedBufferFactor, source, basis, generator, emitter, hydraulic, generationControl }, hotWater: { declaration: pipes } }, part, name = 'other') {
  const ofTaps = Object.fromEntries(Object.entries(pipes).filter(([key]) => key !== 'kind' && key !== 'groupId'))
  return clone({ boilersPerHome: part, servedAreaRatio: part, servesOutlets: [1], ecsOperatingWaterC, ecsOperatingWaterSource, unheatedBufferFactor, source, basis, emitter, generationControl,
    generator: { ...generator, generatorId: name + '-boiler', generationId: name + '-generation' }, hydraulic: circuitOf(hydraulic, part, name), pipes: { ...ofTaps, heatedPipeLength: part * pipes.heatedPipeLength } })
}
/** The second flat has a boiler of its own sort. */
const divided = (part = 0.5, change = () => {}) => boiler => {
  const other = otherBoilers(boiler, part), { installation, hotWater } = boiler
  installation.hydraulic = circuitOf(installation.hydraulic, 1 - part)
  hotWater.declaration.heatedPipeLength *= 1 - part
  installation.unlikeHomes = { boilersPerHome: 1 - part, servedAreaRatio: 1 - part, servesOutlets: [0], boilers: [other] }
  change(installation.unlikeHomes, boiler)
}

describe('boilers of two sorts in one group', () => {
  it('are one boiler for each home when both sorts are equal', async () => {
    const one = await run(flats()), two = await run(flats(divided()))
    // The search for the flow through open windows stops at a tolerance, which rounding can move.
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(one[figure].status, figure).toBe('computed')
      expect(two[figure].value / one[figure].value, figure).toBeCloseTo(1, 7)
    }
    const [single, parts] = [one, two].map(report => report.finalEnergy.detail.annual)
    for (const use of ['heating', 'ecs']) expect(parts.sharedGas.consumed[use] / single.sharedGas.consumed[use], use).toBeCloseTo(1, 10)
    for (const use of ['heating', 'ecs', 'distributionAuxiliary']) expect(parts.electricity.consumed[use] / single.electricity.consumed[use], use).toBeCloseTo(1, 10)
    const [first, second] = parts.sortsOfHomes
    expect(second.gas / first.gas).toBeCloseTo(1, 10)
    expect(first.gas + second.gas).toBeCloseTo(parts.sharedGas.totalConsumed, 4)
  }, 120000)
})

const imported = xml => { const found = importRseeEnergy(xml); expect(found.blockers).toEqual([]); return found }

describe('a study file with different equipment in the homes of one group', () => {
  it('keeps each boiler with its circuit and taps, and the heaters and the tank of the others', () => {
    const { declaration, mapped, approximated } = imported(unlikeFlats({ boiler: { Pn_gen: 30 } })), { installation, hotWater } = component(declaration, 'boiler')
    expect(codes(approximated)).toContain('UNLIKE_HOMES')
    expect(codes(mapped)).toEqual(expect.arrayContaining(['GAS_BOILER', 'RADIATORS', 'ELECTRIC_HEATERS', 'ELECTRIC_TANK']))
    expect(hotWater.emitter.outlets).toHaveLength(4)
    const { boilersPerHome, servedAreaRatio, servesOutlets, boilers: [other], heaters, tanks: [tank] } = installation.unlikeHomes
    expect([boilersPerHome, servedAreaRatio, servesOutlets]).toEqual([0.5, 0.5, [0, 1]])
    // Two of four equal circuits of 40 m, 0.3 m³/h and 30 W, and one of them.
    expect(installation.hydraulic).toMatchObject({ nominalFlowM3PerHour: 0.15, groupPumpPowerW: 15, network: { heatedLengthM: 20 } })
    expect(other).toMatchObject({ boilersPerHome: 0.25, servedAreaRatio: 0.25, servesOutlets: [2], generator: { nominalPower: 30000 }, hydraulic: { nominalFlowM3PerHour: 0.075, groupPumpPowerW: 7.5, network: { heatedLengthM: 10 } }, pipes: { heatedPipeLength: 2 } })
    // One heater of 4 kW in one of four flats.
    expect(heaters).toMatchObject({ servedAreaRatio: 0.25, generator: { nominalPower: 1000 } })
    expect(tank).toMatchObject({ tanksPerHome: 0.25, servesOutlets: [3], generator: { kind: 'DIRECT_JOULE', nominalPower: 2000 }, tank: { volume: 180, standingLossCoefficient: 1.9 }, secondary: { heatedPipeLength: 2 } })
  })

  it('gives the DH and Cep of equal boilers when both sorts are equal', async () => {
    const [one, two] = [await run(imported(heatedByGas(4, { usage: 2 })).declaration), await run(imported(unlikeFlats({ electric: false })).declaration)]
    for (const figure of ['dh', 'cep', 'cepNr']) expect(two[figure].value / one[figure].value, figure).toBeCloseTo(1, 7)
  }, 120000)

  it('adds up all homes, each with its part', async () => {
    const { declaration } = imported(unlikeFlats({ pipes: 0 })), report = await run(declaration), { annual } = report.finalEnergy.detail
    expect([report.dh.status, report.cep.status]).toEqual(['computed', 'computed'])
    const sorts = annual.sortsOfHomes, total = pick => sorts.reduce((sum, item) => sum + pick(item), 0)
    expect(sorts).toHaveLength(4)
    expect(total(item => item.gas)).toBeCloseTo(annual.sharedGas.totalConsumed, 4)
    expect(total(item => item.heating)).toBeCloseTo(annual.services.heating.suppliedEnergy, 4)
    expect(total(item => item.ecs)).toBeCloseTo(annual.services.ecs.suppliedEnergy, 4)
    const { heating, ecs, distributionAuxiliary } = annual.electricity.consumed
    expect(total(item => item.electricity)).toBeCloseTo(heating + ecs + distributionAuxiliary, 4)
    // Eq. 797: the electric heater gives a quarter of what the emitters of the group are asked for, and uses as much electricity (§8.17).
    const [first, second, heater, tank] = sorts
    expect(heater.electricity).toBeCloseTo(0.25 * report.hours.energy.filter(hour => hour.heatingAuthorized).reduce((sum, hour) => sum + hour.heatingNeed.emitterRequestWh, 0), 3)
    // Equal boilers with a half and a quarter of the homes.
    expect(first.gas / second.gas).toBeCloseTo(2, 9)
    // Without pipes the tank does not depend on the rooms, so it uses what each of four equal ones uses (Eqs. 1952 and 1960).
    const all = await run(imported(replaced(electricTank(study(4, { usage: 2 })), /<l_vc_2nd_e>8</g, '<l_vc_2nd_e>0<')).declaration)
    expect(tank.electricity / all.finalEnergy.detail.annual.electricity.consumed.ecs).toBeCloseTo(0.25, 9)
    await expectSameInFast(report, declaration)
  }, 120000)

  it('warms the rooms with the tanks of some homes', async () => {
    // Water of 50 °C in a room of 23 °C before the first hour: 1.9 · 27 W, of which 0.3 to the air (§9.14.3.2.6). One flat of four has the tank.
    const report = await run(imported(unlikeFlats({ pipes: 0 })).declaration)
    expect(report.hours.comfort[0].hotWaterRecovery.convectiveW).toBeCloseTo(0.25 * 0.3 * 1.9 * 27, 9)
  }, 60000)

  it('is refused when the records do not fit', () => {
    const refused = (xml, code) => { const { declaration, blockers } = importRseeEnergy(xml); expect(declaration).toBeUndefined(); expect(codes(blockers)).toContain(code) }
    refused(unlikeFlats({ boiler: { Rdim: 2 } }), 'HOT_WATER_SYSTEM')
    refused(unlikeFlats({ boiler: { R_pn: 120 } }), 'BOILER_VALUES')
    refused(unlikeFlats({ boiler: { Generateur: 2 } }), 'HOT_WATER_SYSTEM')
    // Taps on no generation, a heater on the circuit of a boiler, and generations with different connections.
    refused(replaced(unlikeFlats(), '<Id_Dist_Primaire>5<', '<Id_Dist_Primaire>9<'), 'HOT_WATER_SYSTEM')
    refused(replaced(unlikeFlats(), '<Id_Dist_1re>3<', '<Id_Dist_1re>2<'), 'HEATING_SYSTEM')
    refused(replaced(unlikeFlats(), /(<Index>8<.*?)<Idraccord_Reseau_Gen>0</s, '$1<Idraccord_Reseau_Gen>1<'), 'HEATING_PROGRAMME')
  })
})

describe('the declaration', () => {
  it('names what does not divide the group', async () => {
    const issue = async change => {
      const own = clone(imported(unlikeFlats()).declaration)
      change(component(own, 'boiler').installation.unlikeHomes, component(own, 'boiler').installation)
      const { dh } = await simulate(compileDeclaration(own, climate), { indicators: ['dh'] })
      expect(dh.status).toBe('unsupported')
      return JSON.stringify(dh.reasons)
    }
    expect(await issue(unlike => { unlike.boilersPerHome = 0.6 })).toContain('unlikeHomes.boilersPerHome')
    expect(await issue(unlike => { unlike.boilers[0].servesOutlets = [1] })).toContain('unlikeHomes.servesOutlets')
    expect(await issue(unlike => { unlike.tanks[0].secondary.primaryNetwork = 'LOOP' })).toContain('unlikeHomes.tanks[0]')
    expect(await issue(unlike => { unlike.heaters.servedAreaRatio = 0.5 })).toContain('unlikeHomes.servedAreaRatio')
    expect(await issue(unlike => { unlike.boilers[0].generator.generatorId = unlike.tanks[0].generator.generatorId })).toContain('generator')
    expect(await issue((_, installation) => { installation.homes = 4 })).toContain('unlikeHomes')
  })
})
