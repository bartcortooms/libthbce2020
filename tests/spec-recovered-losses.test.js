// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateDhDomesticHotWaterHour } from '../dist/method/core/thermal-model/dh-domestic-hot-water.js'
import { recoverGasGeneration } from '../dist/method/simulation/gas-radiator-heating.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/recovered-losses.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
const sum = values => values.reduce((total, value) => total + value, 0)

/** The library recovers the loss of hot water pipes in the function that calculates it. This finds a room in which the pipes lose the heat of the case. */
function fromPipes (loss) {
  const lost = roomTemperature => calculateDhDomesticHotWaterHour({
    kind: 'SINGLE_DWELLING_INSTANTANEOUS_JOULE',
    groupId: 'g',
    heatedPipeLength: 10,
    pipeInternalDiameter: 0.02,
    identicalNetworks: 1,
    distributionTemperature: 53,
    outsidePipe: 'NONE',
    primaryNetwork: 'NONE',
    storage: 'NONE',
    greywaterRecovery: 'NONE',
    drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND'
  }, { hour: 2, groupId: 'g', meanAirTemperature: roomTemperature + 273.15, drawOccurred: true, previousDraw: { endHour: 1, occurred: false } })
  const found = lost(53 - loss / lost(52).pipeLoss)
  expect(Math.abs(found.pipeLoss - loss)).toBeLessThan(1e-9)
  return found.recoveredForNextHour
}

/** The library has no function for the whole sheet: each piece of equipment recovers its own heat. */
const others = ['phi_vent_loc_vc', 'phi_th_BA_vc', 'phi_pertes_vc_ds', 'phi_aux_vc_ds', 'phi_dec_vc_sto', 'phi_dec_vc_gnr', 'phi_pertes_vc_dp',
  'phi_aux_vc_dp', 'phi_pertes_vc_prim_e', 'phi_aux_vc_dp_e', 'phi_pertes_vc_em', 'W_aux_vent_em']
const hasOthers = given => others.some(name => [given[name]].flat().some(value => value !== 0))
// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings)

describe('the heat recovered from pipes and heaters', () => {
  it.each(calculated)('$id', ({ given, expect: wanted }) => {
    const pipes = given.phi_pertes_vc_2nd_e.map(fromPipes)
    near(sum(pipes.map(part => part.convective + part.radiative)), wanted.phi_pertes_dgr_e_recup, 'hot water pipes')
    // The library knows one generation for one group, so the share of the group is applied here.
    const heaters = given.phi_vc_tot.map((heat, i) => recoverGasGeneration(heat * given.Rat_surf_gen[i]))
    near(sum(heaters.map(part => part.convective + part.radiative)), wanted.phi_pertes_gen_recup, 'generation')
    if (hasOthers(given)) return
    near(sum([...pipes, ...heaters].map(part => part.convective)), wanted.phi_recup_conv, 'to the air')
    near(sum([...pipes, ...heaters].map(part => part.radiative)), wanted.phi_recup_rad, 'to the surfaces')
  })

  it('compares the two totals in some cases', () => {
    expect(calculated.filter(({ given }) => !hasOthers(given)).length).toBeGreaterThan(4)
  })
})
