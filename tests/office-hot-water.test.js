// The hot water of offices and teaching: the test cases of spec/ for its parts, and a week and a year worked out by hand.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareOfficeEcsDemand } from '../dist/method/core/thermal-model/dh-ecs-demand.js'
import { calculateDhStorageSecondaryDistributionHour } from '../dist/method/core/thermal-model/dh-domestic-hot-water.js'
import { assumedOfficeTanks, prepareOfficeHotWater, waterOfUse } from '../dist/method/simulation/office-hot-water.js'

const read = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
/** Our readings only, for use 3 (offices) or the uses given. Cases that the specification refuses are left out where the library does not have the input. */
const casesOf = (name, uses = ['3', 'office']) => read(name).cases.filter(({ given, readings, expect: wanted }) => !readings && wanted !== 'refused' && uses.includes(given.Usage_number ?? given.Usage_zone))
const near = (found, wanted) => wanted === undefined || expect(Math.abs(found - wanted)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(wanted)))

const saving = { mixingShares: { ordinary: 0, economic: 1, timed: 0 }, applianceClass: 'SHOWERS_ONLY' }
const taps = (servedArea, outlets = saving) => prepareOfficeEcsDemand({ kind: 'OFFICE_ECS_EMITTER', emitterId: 'taps', groupId: 'g', generationId: 'w', secondaryNetworkId: 'n', servedArea, ...outlets })
const at = (demand, endHour, temperature) => demand.evaluate({ groupId: 'g', emitterId: 'taps', endHour, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature } })

describe('the need for hot water', () => {
  const APPLIANCES = { showers: 'SHOWERS_ONLY', none: 'SHOWERS_ONLY', 'small-bath': 'SMALL_BATH', 'standard-bath': 'STANDARD_OR_OTHER', 'large-bath': 'LARGE_BATH' }
  it.each(casesOf('hot-water-taps'))('has the savings of the taps: $id', ({ given, expect: wanted }) => given.App_ecs.forEach((appliance, i) => {
    const mixingShares = { ordinary: given.part_melangeur[i], economic: given.part_mitigeur[i], timed: given.part_temporisateur[i] }
    const found = taps(100, { mixingShares, applianceClass: APPLIANCES[appliance] })
    near(found.applianceCorrection, wanted.corr_app?.[i])
    near(found.correction, wanted.corr_e?.[i])
  }))

  // Hour 11 of the year ends at 11 h UTC, so it is the cell from 11 h to 12 h of a Monday, with 0.02533… of the week.
  it.each(casesOf('hot-water-needs-of-other-uses'))('has the litres and the heat of the areas: $id', ({ given, expect: wanted }) => given.Nu_em.forEach((area, i) => {
    if (area <= 0) return
    const demand = taps(area), hour = at(demand, 11, given.theta_cw), scale = given.ah * given.corr_e[i] / (hour.weeklyFactor * hour.annualFactor * demand.correction)
    near(demand.nominalWeeklyMixed40Litres, wanted.V_uw_hebdo?.[i])
    near(hour.mixedWater40Litres * scale, wanted.V_uw_em?.[i])
    near(hour.energyDemand * scale, wanted.Q_w_em?.[i])
  }))

  it('has the week and the year of the timetable', () => {
    const demand = taps(480), litres = Array.from({ length: 8760 }, (_, i) => at(demand, i + 1, 12).mixedWater40Litres)
    // 1.25 L/m² × 480 m² × (1 − 0.05) × (1 − 0.5 × 0.05) = 555.75 L in a week, a fifth of it on each working day.
    expect(litres.slice(0, 168).reduce((a, b) => a + b)).toBeCloseTo(555.75, 9)
    expect(litres.slice(0, 24).reduce((a, b) => a + b)).toBeCloseTo(111.15, 9)
    // Eleven of the 52 weeks count half: one in April, four in July, five in August, one in December. Day 365 is a Monday.
    expect(litres.reduce((a, b) => a + b)).toBeCloseTo(555.75 * (52 - 5.5 + 0.2), 6)
    expect(litres.filter(value => value > 0)).toHaveLength(10 * (52 * 5 + 1))
  })
})

describe('the hot water of teaching', () => {
  const uses = ['4', '5', '7'], tapsOf = (usage, servedArea, outlets = saving) => prepareOfficeEcsDemand({ kind: 'OFFICE_ECS_EMITTER', emitterId: 'taps', groupId: 'g', generationId: 'w', secondaryNetworkId: 'n', servedArea, usage, ...outlets })
  it.each(casesOf('hot-water-taps', ['other']).filter(({ given: g }) => g.part_melangeur.every((share, i) => Math.abs(share + g.part_mitigeur[i] + g.part_temporisateur[i] - 1) < 1e-9)))('has the savings of the taps, and none by the kind of bath: $id', ({ given, expect: wanted }) => given.App_ecs.forEach((appliance, i) => {
    const mixingShares = { ordinary: given.part_melangeur[i], economic: given.part_mitigeur[i], timed: given.part_temporisateur[i] }
    const found = tapsOf(7, 100, { mixingShares, applianceClass: appliance === 'large-bath' ? 'LARGE_BATH' : 'SHOWERS_ONLY' })
    near(found.applianceCorrection, wanted.corr_app?.[i])
    near(found.correction, wanted.corr_e?.[i])
  }))
  it.each(casesOf('hot-water-needs-of-other-uses', uses))('has the litres of the areas: $id', ({ given, expect: wanted }) => given.Nu_em.forEach((area, i) => {
    if (area > 0) near(tapsOf(Number(given.Usage_number), area).nominalWeeklyMixed40Litres, wanted.V_uw_hebdo[i])
  }))
  it.each(uses)('has the week of the timetable in use %s', use => {
    // 0.2 L/m² × 1000 m² × (1 − 0.05) in a full week. Hours 3361 to 3528 are the week from Monday 21 May.
    // The shares of the hours of use 7 add up to 0.9972 in the workbook: five days of 0.1823 and a Saturday of 0.0857.
    const demand = tapsOf(Number(use), 1000), litres = Array.from({ length: 168 }, (_, i) => at(demand, 3361 + i, 12).mixedWater40Litres)
    expect(litres.reduce((a, b) => a + b)).toBeCloseTo(use === '7' ? 190 * 0.9972 : 190, 6)
    expect(litres.slice(144).every(value => value === 0)).toBe(true)
  })
  it.each(casesOf('hot-water-pipes-of-a-group', uses))('has the cold plugs of the use: $id', ({ given, expect: wanted }) => {
    const { network } = waterOfUse(Number(given.Usage_number))
    const found = calculateDhStorageSecondaryDistributionHour({ kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId: 'g', networkId: 'n', storageAssemblyId: 't', heatedPipeLength: 0.05 * given.A_gr_em[0],
      pipeInternalDiameter: given.D_int_2nd_e[0], identicalNetworks: 1, distributionTemperature: given.theta_2nd_e[0], outsidePipe: 'NONE', primaryNetwork: 'NONE', greywaterRecovery: 'NONE', drawSchedule: 'OFFICE_CONVENTIONAL_DEMAND', ...network },
    { hour: 2, groupId: 'g', meanAirTemperature: given.theta_i + 273.15, drawOccurred: given.Q_w_em[0] !== 0, previousDraw: { endHour: 1, occurred: given.Q_w_em_1[0] !== 0 } })
    near(found.pipeLoss, wanted.phi_pertes_vc_2nd_e[0])
  })
})

describe('the pipes', () => {
  it.each(casesOf('hot-water-pipes-of-a-group'))('have two cold plugs: $id', ({ given, expect: wanted }) => {
    const found = calculateDhStorageSecondaryDistributionHour({ kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId: 'g', networkId: 'n', storageAssemblyId: 't', heatedPipeLength: 0.05 * given.A_gr_em[0],
      pipeInternalDiameter: given.D_int_2nd_e[0], identicalNetworks: 1, distributionTemperature: given.theta_2nd_e[0], outsidePipe: 'NONE', primaryNetwork: 'NONE', greywaterRecovery: 'NONE', drawSchedule: 'OFFICE_CONVENTIONAL_DEMAND' },
    { hour: 2, groupId: 'g', meanAirTemperature: given.theta_i + 273.15, drawOccurred: given.Q_w_em[0] !== 0, previousDraw: { endHour: 1, occurred: given.Q_w_em_1[0] !== 0 } })
    near(found.pipeLoss, wanted.phi_pertes_vc_2nd_e[0])
    near(found.successiveDrawFactor, wanted.Is_successif[0])
  })
})

describe('the tanks', () => {
  const compared = casesOf('default-hot-water-of-a-building').filter(({ given }) => given.S_other === 0 && given.S_level.every(area => area > 0))
  it.each(compared)('are as many as the text assumes: $id', ({ given, expect: wanted }) => {
    const tanks = assumedOfficeTanks(given.S_level.reduce((a, b) => a + b, 0), given.S_level)
    expect(tanks).toMatchObject({ count: wanted.Nb_assembl, volumeL: wanted.V_tot, controller: { hysteresis: { kelvin: wanted.dtheta_base } } })
  })
  it('compares enough buildings', () => expect(compared.length).toBeGreaterThan(8))
  it('need the storeys of a large building', () => expect(() => assumedOfficeTanks(751)).toThrow(/storeyAreasM2/))

  const climate = { coldWaterTemperature: 12, temperature: 5 }, room = 293.15
  const run = (declared, hours, area = 480) => {
    const water = prepareOfficeHotWater(declared, { id: 'g', area }, 'TH_C'), found = []
    let state = water.start()
    for (let endHour = 1; endHour <= hours; endHour++) {
      const hour = water.advance(endHour, climate, room, state)
      found.push(hour)
      state = hour.next
    }
    return found
  }
  const sum = (hours, name) => hours.reduce((total, hour) => total + hour[name], 0)

  it('use the heat of the water, of the pipes and of the tank', () => {
    const hours = run({ kind: 'NONE_IN_THE_PROJECT' }, 168)
    // 555.75 L × 1.163 × 28 K.
    expect(sum(hours, 'atTapsWh')).toBeCloseTo(18097.443, 3)
    // 24 m of 12 mm hold 2.71434 L. The first hour of a day loses two plugs and each of the nine after it one, at 53 °C in rooms of 20 °C: 11 × 1.163 × 2.71434 × 33 a day.
    expect(sum(hours, 'pipeLossWh')).toBeCloseTo(5 * 11 * 1.163 * 24 * Math.PI * 0.006 ** 2 * 1000 * 33, 6)
    expect(sum(hours, 'drawnFromTanksWh') + hours.at(-1).notServedWh).toBeCloseTo(sum(hours, 'atTapsWh') + sum(hours, 'pipeLossWh'), 6)
    // The tank loses (0.1474 + 0.0719 × 15^(2/3)) kWh a day at 45 K, so 0.5414 W/K, to air of 23 °C. It is at most at 55 °C.
    expect(sum(hours, 'tankLossWh')).toBeLessThan(168 * 0.54140 * 32)
    expect(sum(hours, 'tankLossWh')).toBeGreaterThan(168 * 0.54140 * 25)
    // It starts at 50 °C, so it takes at most 15 L × 1.163 × 5 K more than it gives.
    const stored = sum(hours, 'electricityWh') - sum(hours, 'drawnFromTanksWh') - sum(hours, 'tankLossWh')
    expect(Math.abs(stored)).toBeLessThan(15 * 1.163 * 5 + 1e-6)
    // Three tenths of both losses warm the air in the next hour, and as much the surfaces.
    const { next, pipeLossWh, tankLossWh } = hours[10]
    expect(next.recovered.convective).toBeCloseTo(0.3 * (pipeLossWh + tankLossWh), 9)
    expect(next.recovered.radiative).toBeCloseTo(next.recovered.convective, 12)
  })

  it('that are the same share the taps and the pipes', () => {
    const one = { ...assumedOfficeTanks(480), volumeL: 50 }, two = { ...one, count: 2 }
    expect(sum(run(two, 168, 960), 'electricityWh')).toBeCloseTo(2 * sum(run(one, 168), 'electricityWh'), 6)
  })
  it('serve the area that the project counts', () => {
    const tanks = assumedOfficeTanks(480)
    expect(sum(run({ ...tanks, needAreaM2: 48 }, 168), 'atTapsWh')).toBeCloseTo(1809.7443, 3)
  })
  it('are not needed: electric heaters warm the water at the moment of use, with all that the pipes lose (AMB-681)', () => {
    const { pipes, taps } = assumedOfficeTanks(480), at = nominalPowerW => run({ kind: 'ELECTRIC_WITHOUT_TANK', nominalPowerW, pipes, taps }, 168), hours = at(5000)
    // The sums of a week with tanks, above: 18097.443 Wh at the taps, and 24 m of pipe that lose 11 plugs a day.
    const asked = 18097.443 + 5 * 11 * 1.163 * 24 * Math.PI * 0.006 ** 2 * 1000 * 33
    expect(sum(hours, 'electricityWh')).toBeCloseTo(asked, 3)
    expect(hours[10].next.recovered.convective).toBeCloseTo(0.3 * hours[10].pipeLossWh, 9)
    // Too little power only moves the heat to later hours.
    const weak = at(300)
    expect(Math.max(...weak.map(({ electricityWh }) => electricityWh))).toBe(300)
    expect(sum(weak, 'electricityWh') + weak.at(-1).notServedWh).toBeCloseTo(asked, 3)
    expect(() => at(0)).toThrow(/nominalPower/)
  })
  it('outside the rooms lose more, and warm no room', () => {
    const tanks = assumedOfficeTanks(480), hours = run({ ...tanks, outsideBufferFactor: 0.5 }, 11), { next, pipeLossWh } = hours[10]
    // The layers of the tank have 45 to 60 °C. The space around it has 0.5 × 5 + 0.5 × 23 = 14 °C.
    expect(hours[9].tankLossWh).toBeGreaterThan(0.5414 * (45 - 14))
    expect(hours[9].tankLossWh).toBeLessThan(0.5414 * (60 - 14))
    expect(hours[9].pipeLossWh).toBeCloseTo(run(tanks, 11)[9].pipeLossWh, 9)
    expect(next.recovered.convective).toBeCloseTo(0.3 * pipeLossWh, 9)
    expect(() => run({ ...tanks, outsideBufferFactor: 1.5 }, 1)).toThrow(/factor b/)
  })
  it.each([[{ kind: 'BOILER' }, /NONE_IN_THE_PROJECT/], [{ ...assumedOfficeTanks(480), count: 0 }, /how many/], [{ ...assumedOfficeTanks(480), needAreaM2: 0 }, /above 0/],
    [{ ...assumedOfficeTanks(480), pipes: { lengthM: -1 } }, /length/]])('are refused when they are not complete: %#', (declared, message) => {
    expect(() => prepareOfficeHotWater(declared, { id: 'g', area: 480 }, 'TH_C')).toThrow(message)
  })
})
