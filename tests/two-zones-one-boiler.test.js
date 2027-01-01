// AMB-220: two zones of flats on one gas boiler (Annexe III §§8.9, 8.10, 8.17 and 9.8.3.2).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { demandShare, besideOnPipes, pipesOfTwoZonesHour } from '../dist/method/core/thermal-model/zones-on-one-plant.js'
import { boilerIn, flatsOf, zonesOnOneBoiler } from './flats-fixture.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const casesOf = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8')).cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)
const climate = teachingClimate(siteOf(exampleCombi()))
const counts = [2, 3], homes = 5
const pipes = { kind: 'SHARED_PIPES', homes, heatedLengthM: 100, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 30, unheatedLinearUWattsPerMK: 0.25,
  bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 80 }
const loop = { kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }

const boilerOf = boilerIn, zonesOf = (change, sizes) => zonesOnOneBoiler(declaration(compile(exampleCombi(), climate)), { change, sizes, counts })
const run = async (studies, options) => {
  const result = await simulateZones(studies.map(study => compileDeclaration(study, climate)), options)
  for (const { finalEnergy } of result.zones) expect(finalEnergy).toMatchObject({ status: 'computed' })
  return result
}
const zoneHour = (circuit, drawnWh = 0) => ({ circuit, heatingWh: circuit.askedWh, networkMeanC: 20, designMeanC: 40, relaunch: false, heatingAuthorized: true, drawnWh, hotWaterWh: drawnWh })
const besideOf = (circuit, areaShare) => ({ zone: { homes: 1, homesTogether: 2, areaShare }, other: zoneHour(circuit), carry: { heatingWh: 0, hotWaterWh: 0 } })
const two = name => casesOf(name).filter(({ given }) => given.Q_sys_ch_ds.length === 2 && given.delta_fonct !== 0)

describe('pipes that the circuits of two zones share', () => {
  const mixed = two('pipes-between-groups').filter(({ given }) => given.id_type === 'water' && given.delta_fonct_ds.some(on => on > 0))
  it.each(mixed)('mix the water as the specification does: $id', ({ given, expect: wanted }) => {
    const [own, other] = [0, 1].map(i => ({ askedWh: given.Q_sys_ch_ds[i], lossModulation: 1, flowM3PerHour: given.q_eff_ds[i], nominalFlowM3PerHour: 1,
      residualFlowM3PerHour: given.q_resid_ds[i], departureC: given.theta_dep_ds[i], returnC: given.theta_ret_ds[i] }))
    near(pipesOfTwoZonesHour({ ...pipes, homes: 2 }, own, besideOf(other, 0.5), 5).meanWaterC, wanted.theta_moy, 'mean water')
  })
  const pumps = { none: 'NO_PUMP', 'constant-speed': 'CONSTANT_SPEED', 'constant-pressure': 'VARIABLE_CONSTANT_PRESSURE', 'reduced-pressure': 'VARIABLE_REDUCED_PRESSURE' }
  const lost = two('losses-of-the-shared-heating-pipes').filter(({ given }) => given.b_therm >= 0 && given.b_therm <= 1 && given.q_eff > 0 && given.q_nom_ch_ds.some(flow => flow > 0))
  it.each(lost)('share their losses as the specification does: $id', ({ given, expect: wanted }) => {
    const [own, other] = [0, 1].map(i => ({ askedWh: given.Q_sys_ch_ds[i], lossModulation: given.Mod_pertes_ds[i], flowM3PerHour: given.q_eff / 2, nominalFlowM3PerHour: given.q_nom_ch_ds[i],
      residualFlowM3PerHour: 0, departureC: given.theta_moy, returnC: given.theta_moy }))
    const network = { ...pipes, homes: 2, heatedLengthM: given.L_vc, unheatedLengthM: given.L_hvc, heatedLinearUWattsPerMK: given.U_moyen_vc_ch, unheatedLinearUWattsPerMK: given.U_moyen_hvc_ch,
      bufferThermalCoefficient: given.b_therm, pumpControl: pumps[given.id_circ_ch], pumpPowerW: given.id_circ_ch === 'none' ? 0 : given.P_aux_ch }
    const [area] = wanted.Rat_surf_dess_ch, [asked] = wanted.Rat_bes_prim_ch, found = pipesOfTwoZonesHour(network, own, besideOf(other, area), given.theta_ext)
    near(found.insideLossWh, asked * wanted.phi_pertes_vc_dp, 'asked of the boiler inside')
    near(found.outsideLossWh, asked * wanted.phi_pertes_hvc_dp, 'asked of the boiler outside')
    near(found.pumpWh, asked * wanted.W_aux, 'pump')
    // Eq. 2360 takes the floor that the pipes serve (`Ratsurf` of Eq. 891) and not the demand.
    near(found.warmingWh, area * wanted.phi_pertes_vc_dp, 'heat in the rooms')
  })
  it('warm each zone by the floor that they serve, without the rooms of electric heaters (Eqs. 890, 891 and 2360)', () => {
    // 2 flats of 50 m² with 80 % of their floor on the pipes, and 4 of 75 m² with 90 %: 80 and 270 m² of the 400. Another building on the same plant has 250 m² on it.
    // 10 m of pipes in the rooms lose 0.5 W/(m·K) from water at (45 + 35) / 2 = 40 °C to air at 20 °C: 100 Wh. The first zone asks a quarter of the heat.
    const own = { askedWh: 500, lossModulation: 1, flowM3PerHour: 0.5, nominalFlowM3PerHour: 1, residualFlowM3PerHour: 0, departureC: 45, returnC: 35 }, other = zoneHour({ ...own, askedWh: 1500 })
    const zone = { homes: 2, homesTogether: 10, areaShare: 100 / 650, idle: { heating: 80 / 600, hotWater: 100 / 650 }, inBuilding: { homes: 6, areaShare: 100 / 400, idle: { heating: 80 / 350, hotWater: 100 / 400 } } }
    const network = homes => ({ ...pipes, homes, heatedLengthM: 10, heatedLinearUWattsPerMK: 0.5 }), beside = { zone, other, carry: { heatingWh: 0, hotWaterWh: 0 }, inBuilding: other }
    for (const [homes, served] of [[10, 600], [6, 350]]) {
      const found = pipesOfTwoZonesHour(network(homes), own, besideOnPipes(homes, beside), 5)
      near(2 * found.warmingWh, 100 * 80 / served, `heat in the rooms, ${homes} flats`)
      near(2 * found.insideLossWh, 100 / 4, `asked of the plant, ${homes} flats`)
    }
  })
  it('are compared in enough cases', () => {
    expect(mixed.length).toBeGreaterThan(10)
    expect(lost.length).toBeGreaterThan(10)
  })
  const shares = casesOf('demand-shares-of-a-generation').filter(({ given }) => given.Q_sys.length === 2 && given.id_fonction !== 'cooling')
  it.each(shares)('and the heat of the boiler goes by demand: $id', ({ given, expect: wanted }) => {
    near(demandShare(...given.Q_sys, given.A_dess[0] / (given.A_dess[0] + given.A_dess[1])), wanted.Rat_bes_gen_dp[0], 'share')
  })
})

const piped = boiler => {
  boiler.installation.hydraulic.intergroup = pipes
  boiler.hotWater.declaration.primaryNetwork = loop
}

describe('two zones on one boiler', () => {
  it('are one building when their flats are alike', async () => {
    const whole = flatsOf(declaration(compile(exampleCombi(), climate)), homes), boiler = boilerOf(whole)
    boiler.installation.homes = homes
    piped(boiler)
    const one = await simulate(compileDeclaration(whole, climate)), both = await run(zonesOf(piped))
    // Windows make differences of rounding grow in spring and autumn (AMB-217). DH does not notice, and the year of the equipment hardly.
    for (const zone of both.zones) for (const key of ['dh', 'cep', 'cepNr', 'finalEnergy']) near(zone[key].value, one[key].value, key, key === 'dh' ? 1e-7 : 1e-5)
    near(both.cep.value, one.cep.value, 'building', 1e-5)
  }, 120000)

  // The flats of the second zone are half as large again, with the same radiators.
  describe('that differ', () => {
    let zones, hours
    const area = [200 / 650, 450 / 650]
    beforeAll(async () => {
      ({ zones } = await run(zonesOf(piped, [1, 1.5]), { indicators: ['finalEnergy'], hours: 'all' }))
      hours = zones[0].hours.energy.map((first, i) => [first, zones[1].hours.energy[i]])
    }, 120000)
    /** An amount of each zone in one hour, for all its flats. */
    const each = (pair, of) => pair.map((hour, i) => counts[i] * of(hour))

    it('get gas and boiler heat in proportion to what each asks in the hour', () => {
      let compared = 0
      for (const pair of hours) for (const service of ['heating', 'ecs']) {
        const asked = each(pair, hour => hour.services[service].freshWh), total = asked[0] + asked[1]
        if (total === 0) continue
        compared++
        for (const amount of [hour => hour.services[service].suppliedWh, hour => hour.gasWh[service]]) {
          const [first, second] = each(pair, amount)
          near(first, (first + second) * asked[0] / total, service)
        }
      }
      expect(compared).toBeGreaterThan(9000)
    })
    it('share the losses of the common pipes by demand, and the pump of the loop by area', () => {
      const circuit = boilerOf(zonesOf()[0]).installation.hydraulic, waterHeat = 998 * 1.163
      const meanC = circuit.temperatureControl.designReturnC + circuit.nominalEmitterDropK / 2
      let running = 0
      for (const pair of hours) {
        // Eqs. 856 and 907: the common pipes are warm as long as the circuits of the zone that runs longest.
        const part = Math.max(...pair.map(hour => Math.min(1, hour.heatingNeed.emitterRequestWh / (waterHeat * circuit.nominalFlowM3PerHour * circuit.nominalEmitterDropK))))
        const inside = each(pair, hour => hour.sharedHeatingPipes.insideLossWh)
        near(inside[0] + inside[1], part * 0.2 * 100 * (meanC - 20), 'inside')
        if (part > 0) {
          running++
          const asked = each(pair, hour => hour.services.heating.freshWh)
          near(inside[0], (inside[0] + inside[1]) * asked[0] / (asked[0] + asked[1]), 'part of the first zone')
        }
        // 0.2 · 60 · (50.5 − 20) = 366 W, and a pump of 40 W.
        const lossOfLoop = each(pair, hour => hour.hotWaterLoop.insideLossWh)
        near(lossOfLoop[0] + lossOfLoop[1], 366, 'loop')
        each(pair, hour => hour.hotWaterLoop.pumpWh).forEach((pump, i) => near(pump, 40 * area[i], 'pump of the loop'))
      }
      expect(running).toBeGreaterThan(1000)
    })
    it('get the heat that the boiler gives to the rooms by floor area', () => {
      // Eqs. 988 and 2362.
      const [first, second] = each(zones, zone => zone.finalEnergy.detail.annual.sharedGasHeating.componentAmbient)
      expect(first).toBeGreaterThan(0)
      near(first, (first + second) * area[0], 'boiler', 1e-6)
    })
  })

  it('wait together when the boiler is too small', async () => {
    const small = boiler => Object.assign(boiler.installation.generator, { nominalPower: 9000, intermediatePower: 2700 })
    const { zones } = await run(zonesOf(small, [1, 1.5]), { indicators: ['finalEnergy'], hours: 'all' })
    let before = { heating: 0, ecs: 0 }, short = 0
    zones[0].hours.energy.forEach((first, i) => {
      const pair = [first, zones[1].hours.energy[i]], sum = of => pair.reduce((total, hour, zone) => total + counts[zone] * of(hour), 0), left = {}
      for (const service of ['heating', 'ecs']) {
        // What one zone did not get is asked again, and nothing is lost or counted twice.
        near(sum(hour => hour.services[service].requestedWh), sum(hour => hour.services[service].freshWh) + before[service], service)
        left[service] = sum(hour => hour.services[service].remainingWh)
        if (left[service] > 0) short++
      }
      // Cooler water than at its test lets it give a little more (Eq. 1083).
      expect(sum(hour => hour.services.heating.suppliedWh + hour.services.ecs.suppliedWh)).toBeLessThan(9000 * 1.1)
      before = left
    })
    expect(short).toBeGreaterThan(10)
  }, 120000)

  it('have one heating season when the boiler is always connected', async () => {
    const connected = connection => zonesOf((boiler, i, study) => { study.installation.house.thc.seasonalNetworkConnections.connection = connection }, [1, 1.5])
    const [permanent, isolated] = [await run(connected('PERMANENT'), { indicators: ['finalEnergy'], hours: 'all' }), await run(connected('ISOLATABLE'), { indicators: ['finalEnergy'], hours: 'all' })]
    const seasons = ({ zones }) => zones.map(({ hours }) => hours.energy.map(hour => hour.heatingAuthorized))
    expect(seasons(permanent)[0]).toEqual(seasons(permanent)[1])
    expect(seasons(isolated)[0]).not.toEqual(seasons(isolated)[1])
    expect(permanent.sharedHeatingDays.together).toBeGreaterThanOrEqual(Math.max(...permanent.sharedHeatingDays.zones))
    expect(isolated).not.toHaveProperty('sharedHeatingDays')
  }, 120000)

  // Zones that differ much, and bare pipes inside, make each depend more on the other.
  it.each([
    { name: 'one small flat beside twelve large ones', counts: [1, 12], sizes: [0.5, 1.4], linearU: 0.2 },
    { name: 'bare pipes among the rooms', counts: [1, 6], sizes: [0.6, 1.5], linearU: 1.2 }
  ])('know in each hour what the other asks: $name', async ({ counts, sizes, linearU }) => {
    const all = counts[0] + counts[1], change = boiler => {
      boiler.installation.hydraulic.intergroup = { ...pipes, homes: all, heatedLengthM: 20 * all, heatedLinearUWattsPerMK: linearU }
      boiler.hotWater.declaration.primaryNetwork = { ...loop, homes: all, heatedLength: 12 * all, linearLossWPerMK: linearU }
    }
    const studies = zonesOnOneBoiler(declaration(compile(exampleCombi(), climate)), { change, sizes, counts })
    let years = 0
    const onProgress = ({ mode, completed, total }) => { if (mode === 'thc' && completed === total) years++ }
    const { zones } = await run(studies, { indicators: ['finalEnergy'], hours: 'all', onProgress })
    let before = { heating: 0, ecs: 0 }
    zones[0].hours.energy.forEach((first, i) => {
      const each = of => [first, zones[1].hours.energy[i]].map((hour, zone) => counts[zone] * of(hour)), left = {}
      for (const service of ['heating', 'ecs']) {
        const asked = each(hour => hour.services[service].freshWh), all = asked[0] + asked[1], given = each(hour => hour.gasWh[service])
        const requested = each(hour => hour.services[service].requestedWh)
        near(requested[0] + requested[1], all + before[service], `${service} asked in hour ${i}`)
        if (all > 0) near(given[0], (given[0] + given[1]) * asked[0] / all, `${service} given in hour ${i}`)
        const waiting = each(hour => hour.services[service].remainingWh)
        left[service] = waiting[0] + waiting[1]
      }
      before = left
    })
    // As without a common boiler: each kind of year is announced as complete once for each zone.
    expect(years).toBe(2)
  }, 180000)
  it('need no choice of how long to go on, and refuse another word for it', async () => {
    const studies = zonesOf(piped, [1, 1.5]), options = { indicators: ['finalEnergy'], hours: [10, 5000] }
    expect(await run(studies, options)).toEqual(await run(studies, { ...options, settle: 'HOURS' }))
    await expect(run(studies, { settle: 'DAYS' })).rejects.toThrow('settle')
  }, 120000)

  it('are refused when they describe different boilers or pipes', async () => {
    const refusal = async change => {
      try { await run(zonesOf(change), { indicators: ['finalEnergy'] }) } catch (error) { return error.issues[0].path }
      throw new Error('Expected a refusal')
    }
    expect(await refusal((boiler, i) => { boiler.installation.generator.nominalPower += i })).toMatch(/^zones\[1\].*installation\.generator$/)
    expect(await refusal(boiler => { boiler.installation.homes = 4 })).toMatch(/installation\.homes$/)
    expect(await refusal((boiler, i) => { if (i === 1) boiler.installation.hydraulic.intergroup = pipes })).toMatch(/intergroup$/)
    expect(await refusal((boiler, i) => { boiler.hotWater.declaration.primaryNetwork = { ...loop, pumpPowerW: 40 + i } })).toMatch(/primaryNetwork$/)
  })
  it('are refused alone, because what the other zone asks is not known', async () => {
    const { dh, cep } = await simulate(compileDeclaration(zonesOf()[0], climate))
    expect([dh.status, cep.status]).not.toContain('computed')
    expect(JSON.stringify(dh)).toContain('installation.homes')
  })
})
