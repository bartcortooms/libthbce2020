// AMB-224: the solar panels of a building of flats serve all its homes (Annexe III §13.4.3.3 to §13.4.3.5, Eqs. 2517 to 2536).
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { boilerIn, flatsOf, zonesOnOneBoiler } from './flats-fixture.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleCombi()))
const house = () => declaration(compile(exampleCombi(), climate))
const posts = ['heating', 'cooling', 'ecs', 'lighting', 'ventilationAuxiliary', 'distributionAuxiliary', 'occupantMobility']
/** 400 W panels with an inverter of the power that is given, so nothing but their number depends on the building. */
const panels = (moduleCount, homes) => ({
  kind: 'BUILDING_PHOTOVOLTAIC', attribution: 'BUILDING_SUPPORTED', gridConnection: 'GRID_CONNECTED', buildingPermit: 'IN_BUILDING_PERMIT', ...(homes && { homes }),
  fields: [{ fieldId: 'field', moduleKind: 'PHOTOVOLTAIC_MODULES', technology: 'MONOCRYSTALLINE_SILICON', moduleCount,
    peakPower: { status: 'CERTIFIED', valueW: 400 }, temperatureCoefficient: { status: 'CERTIFIED', perKelvin: 0.0035 }, noct: { status: 'CERTIFIED', valueC: 45 },
    moduleSunlitAreaM2: 1.9, rearConfinement: 'OTHER', tiltDeg: 20, azimuthDeg: 0, farMasks: { kind: 'NO_FAR_MASK', source: 'test' },
    inverter: { inverterId: 'inverter', acNominalPower: { kind: 'DECLARED', valueW: 400 * moduleCount }, efficiency: { kind: 'EUROPEAN', etaEu: 0.95 } } }]
})
function withPanels(study, moduleCount, homes) {
  study.installation.components.push({ id: 'panels', kind: 'BUILDING_PHOTOVOLTAIC', installation: panels(moduleCount, homes) })
  study.installation.services.LOCAL_PRODUCTION = 'panels'
  return study
}
const indicators = ['finalEnergy', 'cep', 'cepNr']
const year = (study, options = {}) => simulate(compileDeclaration(study, climate), { indicators, ...options })
const both = (studies, options = {}) => simulateZones(studies.map(study => compileDeclaration(study, climate)), { indicators, ...options })
const flats = count => {
  const study = flatsOf(house(), count)
  boilerIn(study).installation.homes = count
  return study
}

describe('the solar panels of a building of flats', () => {
  it('serve all homes: twelve panels on four flats are three for each', async () => {
    const block = withPanels(flatsOf(house(), 4), 12, 4), [four, one] = [await year(block), await year(withPanels(flatsOf(house(), 1), 3))]
    const [{ annual }, { annual: alone }] = [four.finalEnergy.detail, one.finalEnergy.detail]
    expect(alone.photovoltaic.exported).toBeGreaterThan(1e5)
    for (const key of ['production', 'selfConsumed', 'exported']) near(annual.photovoltaic[key], alone.photovoltaic[key], key, 1e-7)
    near(four.cep.value, one.cep.value, 'Cep', 1e-7)
    // The calculation in Rust has the four homes together. The Cep of this block moves by 0.05 with rounding alone (AMB-217), so only what the panels give is compared closely.
    const { cep, panels: { production } } = (await loadFast()).cep(compileDeclaration(block, climate)), area = block.building.regulatoryReferenceSurface.value / 4
    expect(cep).toBeCloseTo(four.cep.value, 0)
    expect(production).toBeCloseTo(annual.photovoltaic.production / 1000 / area, 6)
  }, 60000)
  it('need the number of homes', async () => {
    for (const homes of [undefined, 3]) {
      const { cep } = await year(withPanels(flatsOf(house(), 4), 12, homes))
      expect(cep.status).not.toBe('computed')
      expect(JSON.stringify(cep)).toContain('installation.homes')
    }
  })
})

describe('the solar panels of a building in two zones', () => {
  const count = [2, 3]
  let zones, bare
  beforeAll(async () => {
    const own = panelled => zonesOnOneBoiler(house(), { sizes: [1, 1.5], change: (_boiler, _i, study) => panelled && withPanels(study, 10, 5) });
    ({ zones } = await both(own(true), { hours: 'all' }));
    ({ zones: bare } = await both(own(false), { hours: 'all' }))
  }, 180000)

  it('cover in each hour the same share of what each zone uses, and never more than the building uses', () => {
    let short = 0, spare = 0
    for (let hour = 0; hour < 8760; hour++) {
      const rows = zones.map(zone => zone.hours.energy[hour]), pv = rows.map(row => row.photovoltaic)
      const used = rows.map((row, i) => count[i] * (posts.reduce((sum, post) => sum + row.electricityWh[post], 0) + pv[i].householdWh)), total = used[0] + used[1]
      const made = pv.reduce((sum, { productionWh }, i) => sum + count[i] * productionWh, 0), taken = pv.map(({ selfConsumedWh }, i) => count[i] * selfConsumedWh)
      // Eq. 2527 for the building, then Eq. 2536 for each zone.
      near(taken[0] + taken[1], Math.min(made, total), 'used at once')
      for (const i of [0, 1]) near(taken[i] * total, used[i] * Math.min(made, total), 'part of the zone')
      if (made > total) spare++
      else if (made > 0) short++
    }
    expect(Math.min(short, spare)).toBeGreaterThan(100)
  })
  it('change nothing that the zones use', () => {
    zones.forEach((zone, i) => {
      for (const post of posts) near(zone.finalEnergy.detail.annual.electricity.consumed[post], bare[i].finalEnergy.detail.annual.electricity.consumed[post], post, 1e-6)
      expect(zone.cep.value).toBeLessThan(bare[i].cep.value)
    })
  })
  it('give flats that are alike what they have in one zone, also with a boiler in each', async () => {
    const one = await year(withPanels(flats(5), 10, 5))
    const alike = await both(zonesOnOneBoiler(house(), { change: (_boiler, _i, study) => withPanels(study, 10, 5) }))
    // Windows make differences of rounding grow in spring and autumn (AMB-217), as for two zones without panels.
    near(alike.cep.value, one.cep.value, 'one boiler', 1e-5)
    // A boiler in each flat, and nothing in common but the panels.
    const apart = zonesOnOneBoiler(house(), { change: (boiler, i, study) => {
      delete boiler.installation.homes
      withPanels(study, 10, 5)
      study.installation = JSON.parse(JSON.stringify(study.installation).replaceAll(boiler.installation.generator.generationId, `boiler-${i}`))
    } })
    const each = await both(apart), alone = flatsOf(house(), 5)
    near(each.cep.value, (await year(withPanels(alone, 10, 5))).cep.value, 'own boilers', 1e-5)
  }, 180000)
  it('are refused when the zones describe them differently, or count other homes', async () => {
    const refusal = async change => {
      try { await both(zonesOnOneBoiler(house(), { change: (_boiler, i, study) => change(study, i) })) } catch (error) { return error.issues[0].path }
      throw new Error('Expected a refusal')
    }
    expect(await refusal((study, i) => i === 0 && withPanels(study, 10, 5))).toMatch(/^zones\[1\].*LOCAL_PRODUCTION$/)
    expect(await refusal((study, i) => withPanels(study, 10 + i, 5))).toMatch(/^zones\[1\].*LOCAL_PRODUCTION$/)
    expect(await refusal((study, i) => withPanels(study, 10, 2 + i))).toMatch(/LOCAL_PRODUCTION$/)
    expect(await refusal(study => withPanels(study, 10, 2))).toMatch(/^zones\[0\].*LOCAL_PRODUCTION$/)
  })
})
