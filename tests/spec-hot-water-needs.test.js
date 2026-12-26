// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { OccupancyCalculator } from '../dist/method/core/internal-gains/occupancy-calculator.js'
import { prepareDhMiEcsDemand } from '../dist/method/core/thermal-model/dh-ecs-demand.js'
import { UsageType } from '../dist/method/core/building/types.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/hot-water-needs.json', import.meta.url), 'utf8'))
/** Some cases of the independent reader give a part of the outputs only. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))

/** The library knows one emitter for one whole house or flat, so an emitter of the specification becomes a home of the area that it serves. */
const home = (usage, groupArea, taps, applianceClass) => prepareDhMiEcsDemand({
  kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER',
  emitterId: 'e',
  groupId: 'g',
  generationId: 'w',
  secondaryNetworkId: 'n',
  usage,
  groupArea,
  servedAreaShare: 1,
  servedDwellingCount: 1,
  mixingShares: { ordinary: 0, economic: 0, timed: 0, [taps]: 1 },
  applianceClass,
  greywaterRecovery: 'NONE'
})

/** The library calculates the correction from the equipment. This finds equipment that gives the correction of the case. */
function withCorrection (usage, area, correction) {
  for (const taps of ['ordinary', 'economic', 'timed']) {
    for (const appliance of ['SHOWERS_ONLY', 'SMALL_BATH', 'STANDARD_OR_OTHER', 'LARGE_BATH']) {
      const found = home(usage, area, taps, appliance)
      if (Math.abs(found.correction - correction) < 1e-12) return found
    }
  }
}

const at = (emitter, endHour, temperature) => ({
  groupId: 'g', emitterId: 'e', endHour, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature }
})

/** The library reads the timetable from the hour. This finds an hour with the factors of the case. */
const hoursOf = usage => {
  const plain = home(usage, 100, 'ordinary', 'STANDARD_OR_OTHER'), hours = new Map()
  for (let hour = 1; hour <= 8760; hour++) {
    const { annualFactor, weeklyFactor } = plain.evaluate(at(plain, hour, 10))
    const key = `${annualFactor} ${weeklyFactor}`
    if (!hours.has(key)) hours.set(key, hour)
  }
  return hours
}
const usageOf = given => given.Usage_zone === 'house' ? UsageType.SINGLE_FAMILY_HOUSE : UsageType.COLLECTIVE_HOUSING
const timetables = new Map([UsageType.SINGLE_FAMILY_HOUSE, UsageType.COLLECTIVE_HOUSING].map(usage => [usage, hoursOf(usage)]))

/** The emitter and the hour with which the library can calculate the hourly need of a case, if there are any. */
function hourly (given, area, i) {
  const emitter = withCorrection(usageOf(given), area / given.Nb_lgt_e[i], given.corr_e[i])
  const hour = timetables.get(usageOf(given)).get(`${given.p_a_ECS} ${given.p_s_ECS}`)
  return emitter && hour ? { emitter, input: at(emitter, hour, given.theta_cw) } : undefined
}

describe('the hot water that dwellings need', () => {
  const withHourlyNeed = []
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted } of cases.filter(item => !item.readings)) {
    // The library checks shares and areas where they are declared, so only the cases with a result are compared.
    if (wanted === 'refused') continue
    const usage = usageOf(given)
    // The library takes the living area that is served and has no share, so the two inputs are multiplied here.
    // The useful area A_gr only goes to the pipes, which the library calculates elsewhere.
    const areas = given.Rat_eme.map(share => share * given.SHAB_gr)
    const served = areas.map((_, i) => i).filter(i => areas[i] > 0 && Number.isInteger(given.Nb_lgt_e[i]))
    // It refuses an area of 0 and a part of a dwelling.
    if (!served.length) continue
    if (served.some(i => hourly(given, areas[i], i))) withHourlyNeed.push(id)
    it(`agrees on ${id}`, () => {
      for (const i of served) {
        // Several homes are their mean home, times their number.
        const area = areas[i], count = given.Nb_lgt_e[i]
        near(OccupancyCalculator.calculateNadeq(usage, area / given.Nb_lgt_e[i], given.Nb_lgt_e[i]), wanted.N_adeq_em?.[i], 'N_adeq_em')
        near(count * home(usage, area / count, 'ordinary', 'STANDARD_OR_OTHER').nominalWeeklyMixed40Litres, wanted.V_uw_hebdo?.[i], 'V_uw_hebdo')
        const corrected = withCorrection(usage, area / count, given.corr_e[i])
        if (corrected) near(count * corrected.correctedWeeklyMixed40Litres, wanted.V_uw_hebdo_corr?.[i], 'V_uw_hebdo_corr')
        const found = hourly(given, area, i)
        if (!found) continue
        const { emitter, input } = found
        const result = emitter.evaluate(input)
        near(count * result.mixedWater40Litres, wanted.V_uw_em?.[i], 'V_uw_em')
        near(count * result.energyDemand, wanted.Q_w_em?.[i], 'Q_w_em')
        if (given.Rat_eme.length === 1) {
          near(count * result.energyDemand, wanted.Q_w_gr, 'Q_w_gr')
          near(count * emitter.evaluateGrossPedagogicalEnergyDemand(input), wanted.Q_w_bruts_gr, 'Q_w_bruts_gr')
        }
      }
    })
  }
  it('compares the hourly need of enough cases, and not only the number of adults', () => expect(withHourlyNeed.length).toBeGreaterThan(10))
})
