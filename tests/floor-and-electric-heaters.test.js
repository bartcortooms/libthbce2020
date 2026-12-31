// AMB-349: electric heaters, such as towel rails, beside the floor or the radiators of a heat pump that only heats (Annexe III §§8.1.3 and 8.2.2, Eqs. 795 to 799 and 810). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleFloorCet, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { resolveDhSingleHeatingEmitter, shareGroupHeating } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { loadFast } from '../fast/index.js'
import { flatsOf, heatingPumpIn, zonesOnOneHeatingPump } from './flats-fixture.js'

const climate = teachingClimate(siteOf(exampleFloorCet())), all = { indicators: ['dh', 'finalEnergy', 'cep'], hours: 'all' }
const house = declaration(compile(exampleFloorCet(), climate))
const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
/** Towel rails on 7 % of the floor. */
const rails = (groupId, nominalPower = 1000) => ({ convectionCategory: 'WALL_RADIANT', convectiveShare: 0.2, spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.3 },
  servedAreaRatio: 0.07, source: 'invented', emitterId: groupId + '-rails', generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId, generatorId: groupId + '-rail-heater', generationId: groupId + '-rail-generation', nominalPower } })
const withRails = (study, power) => {
  const { installation } = heatingPumpIn(study)
  installation.electricEmitter = rails(installation.generator.groupId, power)
  return study
}
const copy = value => globalThis.structuredClone(value)
const run = async study => {
  const report = await simulate(compileDeclaration(study, climate), all)
  for (const key of ['dh', 'finalEnergy', 'cep']) expect(report[key], JSON.stringify(report[key]).slice(0, 400)).toMatchObject({ status: 'computed' })
  return report
}

describe('a floor and electric heaters', () => {
  const groupId = 'group', { groupId: _own, ...electric } = { ...rails(groupId), groupId }
  void _own
  const floor = { ...copy(heatingPumpIn(house).installation.emitter), temporalControl: { status: 'CERTIFIED', variationK: 0.6 } }
  const pair = { kind: 'HYDRONIC_UNDERFLOOR_AND_ELECTRIC_EMITTER', groupId, floor, electric }

  it('are one emitter by their parts of the floor area', () => {
    // Back of the floor: 0.25 · 0.22 = 0.055 (Eq. 795). Table 85: 0.50 to the air for a floor, and 0.20 as declared for the rails. Class A has 0 K and B3 0.2 K below 4 m (Table 82).
    const found = resolveDhSingleHeatingEmitter(pair)
    near(found.convectiveFraction, 0.93 * 0.5 + 0.07 * 0.2, 'air')
    near(found.temporalVariation, 0.93 * 0.6 + 0.07 * 0.3, 'time')
    near(found.spatialVariation, 0.93 * resolveDhSingleHeatingEmitter(floor).spatialVariation + 0.07 * 0.2, 'space')
    near(1 / (1 - found.backLossFraction), 0.93 / 0.945 + 0.07, 'to give')
  })

  it('divide what the rooms need, and only the floor gives more for its back', () => {
    // 1,000 Wh in the rooms: 70 Wh of the rails, and 930 / 0.945 of the floor (Eq. 810).
    const asked = 1000 * (930 / 0.945 + 70) / 1000, { hydronic, electric: own } = shareGroupHeating(pair, asked)
    near(hydronic, 930 / 0.945, 'floor')
    near(own, 70, 'rails')
  })
})

describe('a house with both', () => {
  let report, alone
  beforeAll(async () => { report = await run(withRails(copy(house))); alone = await run(house) }, 120000)

  it('gives the rails their 7 % in every hour', () => {
    let hours = 0
    for (const { heatingNeed, electricEmitter, airWater, services: { heating }, electricityWh } of report.hours.energy) {
      near(electricEmitter.freshWh, 0.07 * heatingNeed.usefulRoomWh, 'rails')
      near(heatingNeed.floorBackLossWh, 0.055 * 0.93 * heatingNeed.usefulRoomWh / 0.945, 'back of the floor')
      near(electricEmitter.consumedWh, electricEmitter.suppliedWh, 'electricity of the rails')
      near(heating.suppliedWh, airWater.suppliedWh + electricEmitter.suppliedWh, 'all heat')
      near(electricityWh.heating, airWater.consumedWh + electricEmitter.consumedWh, 'electricity')
      if (electricEmitter.freshWh > 0) hours++
    }
    expect(hours).toBeGreaterThan(1000)
  })

  it('uses more electricity than with the floor alone', () => {
    expect(report.cep.value).toBeGreaterThan(alone.cep.value)
  })

  it('leaves to the rails what they could not give', async () => {
    const { hours } = await run(withRails(copy(house), 40))
    let before = 0, short = 0
    for (const { heatingAuthorized, electricEmitter: { requestedWh, freshWh, suppliedWh, remainingWh } } of hours.energy) {
      near(requestedWh, freshWh + before, 'asked')
      near(suppliedWh, heatingAuthorized ? Math.min(40, requestedWh) : 0, 'given')
      near(remainingWh, requestedWh - suppliedWh, 'left')
      before = remainingWh
      if (before > 0) short++
    }
    expect(short).toBeGreaterThan(100)
  }, 60000)

  it('has the same figures in the fast calculation', async () => {
    const fast = await loadFast(), study = compileDeclaration(withRails(copy(house)), climate), { cep, bought } = fast.cep(study), { importedByPost } = report.cep.detail.regulatoryFinal.byCarrier.electricity
    expect(Math.abs(fast.dh(study).dh - report.dh.value)).toBeLessThan(1e-3)
    expect(Math.abs(cep - report.cep.value)).toBeLessThan(1e-3)
    expect(Math.abs(bought.heating - importedByPost.heating)).toBeLessThan(1e-3)
  })

  it('is refused when both have the same generation, or the rails all of the floor area', async () => {
    const issue = async change => {
      const study = withRails(copy(house))
      change(heatingPumpIn(study).installation)
      return JSON.stringify(await Promise.resolve().then(() => simulate(compileDeclaration(study, climate), all)).then(({ cep }) => cep, error => error.issues ?? error.message))
    }
    expect(await issue(({ electricEmitter, generator }) => { electricEmitter.generator.generationId = generator.generationId })).toMatch(/generation of its own/)
    expect(await issue(({ electricEmitter }) => { electricEmitter.servedAreaRatio = 1 })).toMatch(/servedAreaRatio|share/)
  })
})

it('works in flats and in two zones on common machines', async () => {
  const homes = 5, equip = ({ installation }) => { Object.assign(installation, { electricEmitter: rails(installation.generator.groupId) }); installation.generator.identicalMachines = homes }
  const building = withRails(flatsOf(house, homes)), { installation } = heatingPumpIn(building)
  Object.assign(installation, { homes })
  installation.generator.identicalMachines = homes
  const whole = await run(building), { zones } = await simulateZones(zonesOnOneHeatingPump(house, { change: equip, counts: [2, 3] }).map(study => compileDeclaration(study, climate)), all)
  for (const zone of zones) for (const key of ['dh', 'finalEnergy', 'cep']) near(zone[key].value, whole[key].value, key, 1e-5)
}, 120000)
