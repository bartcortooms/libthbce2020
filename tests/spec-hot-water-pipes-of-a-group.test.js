// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateDhDomesticHotWaterHour, resolveEcsHeatedPipeLength } from '../dist/method/core/thermal-model/dh-domestic-hot-water.js'
import { UsageType } from '../dist/method/core/building/types.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/hot-water-pipes-of-a-group.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

/** The pipes of one emitter as the library declares them. It knows no pipes outside the heated volume. */
const pipes = (given, i, heatedPipeLength) => ({
  kind: given.Usage_number === '2' ? 'COLLECTIVE_IDENTICAL_NETWORKS_INSTANTANEOUS_JOULE' : 'SINGLE_DWELLING_INSTANTANEOUS_JOULE',
  groupId: 'g',
  heatedPipeLength,
  pipeInternalDiameter: given.D_int_2nd_e[i],
  identicalNetworks: given.nb_dist_2nd_e[i],
  distributionTemperature: given.theta_2nd_e[i],
  outsidePipe: 'NONE',
  primaryNetwork: 'NONE',
  storage: 'NONE',
  greywaterRecovery: 'NONE',
  drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND'
})

/** The library takes only whether there was a draw, and the temperature in kelvins. */
const hour = (given, i) => ({
  hour: 2,
  groupId: 'g',
  meanAirTemperature: given.theta_i + 273.15,
  drawOccurred: given.Q_w_em[i] !== 0,
  previousDraw: { endHour: 1, occurred: given.Q_w_em_1[i] !== 0 }
})

/** The default length. The library has it for a house with one network only. */
const defaultLength = (given, i) => resolveEcsHeatedPipeLength(pipes(given, i, { kind: 'SOURCE_EQ1730' }), {
  usage: UsageType.SINGLE_FAMILY_HOUSE, group: { id: 'g', area: given.A_gr_em[i] }
}, {
  kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER',
  emitterId: 'e',
  groupId: 'g',
  generationId: 'w',
  secondaryNetworkId: 'n',
  usage: UsageType.SINGLE_FAMILY_HOUSE,
  groupArea: given.A_gr_em[i],
  servedAreaShare: 1,
  servedDwellingCount: 1,
  mixingShares: { ordinary: 1, economic: 0, timed: 0 },
  applianceClass: 'STANDARD_OR_OTHER',
  greywaterRecovery: 'NONE'
}).secondary.heatedPipeLength

/** The library knows homes only, and refuses pipes without a diameter. A case that names no length has a default that the library lacks. */
const isKnown = (given, wanted, i) => ['1', '2'].includes(given.Usage_number) && given.D_int_2nd_e[i] > 0 && wanted.L_vc_2nd_e
// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const emitters = cases.filter(item => item.expect !== 'refused' && !item.readings)
  .flatMap(({ id, given, expect: wanted }) => given.Q_w_em.map((_, i) => ({ id: `${id}, emitter ${i + 1}`, given, wanted, i })))
  .filter(({ given, wanted, i }) => isKnown(given, wanted, i))
const isWarm = ({ given, i }) => given.theta_2nd_e[i] >= 40

describe('the heat lost by the hot water pipes of a group', () => {
  it.each(emitters.filter(isWarm))('$id', ({ given, wanted, i }) => {
    // The default length of several networks or of flats is not in the library, so the length of the specification is used there.
    const hasDefault = given.delta_lvc[i] === 0 && given.Usage_number === '1' && given.nb_dist_2nd_e[i] === 1 && given.A_gr_em[i] > 0
    const length = hasDefault ? defaultLength(given, i) : given.delta_lvc[i] === 1 ? given.L_vc_saisie[i] : wanted.L_vc_2nd_e[i]
    near(length, wanted.L_vc_2nd_e[i], 'length')
    const found = calculateDhDomesticHotWaterHour(pipes(given, i, length), hour(given, i))
    near(found.pipeVolumeLitres, wanted.V_vc_2nd_e[i], 'volume')
    near(found.successiveDrawFactor, wanted.Is_successif[i], 'share of the plugs')
    near(found.pipeLoss, wanted.phi_pertes_vc_2nd_e[i], 'loss')
  })

  it.each(emitters.filter(item => !isWarm(item)))('refuses pipes below 40 °C, where the specification gives an alert: $id', ({ given, wanted, i }) => {
    expect(wanted.Alerte_temp_e[i]).toBe(1)
    expect(() => calculateDhDomesticHotWaterHour(pipes(given, i, 1), hour(given, i))).toThrow()
  })

  it('compares enough emitters, with and without the default length', () => {
    expect(emitters.filter(isWarm).length).toBeGreaterThan(25)
    expect(emitters.filter(({ given, i }) => given.delta_lvc[i] === 0 && given.Usage_number === '1' && given.nb_dist_2nd_e[i] === 1).length).toBeGreaterThan(0)
  })

  // The other refused cases concern values that the library does not have.
  it.each(['refused-negative-diameter', 'refused-negative-length', 'refused-half-a-network', 'refused-no-network'])('%s', name => {
    const { given, expect: wanted } = cases.find(({ id }) => id === name)
    expect(wanted).toBe('refused')
    expect(() => calculateDhDomesticHotWaterHour(pipes(given, 0, given.L_vc_saisie[0]), hour(given, 0))).toThrow()
  })
})
