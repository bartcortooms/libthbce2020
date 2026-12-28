// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { convertResidentialCarrierCep } from '../dist/method/indicators/cep/residential-carrier-cep.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/cep-of-a-building.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
const sum = values => values.reduce((total, value) => total + value, 0)

const POSTS = {
  heating: 'ch', cooling: 'fr', ecs: 'ecs', lighting: 'ecl', ventilationAuxiliary: 'auxvent', distributionAuxiliary: 'auxdist', occupantMobility: 'deplacement'
}
const amounts = given => given.poste.map((post, i) => ({ post, kind: given.energie[i], energy: given.Q_imp[i] }))
const used = (given, post, kind) => sum(amounts(given).filter(amount => amount.post === post && amount.kind === kind).map(({ energy }) => energy))

/** The library finds the lump sum itself, from degree-hours. These give the wanted one for a house in H1b below 400 m (spec-cooling-lump-sum.test.js). */
const degreeHours = lump => lump === 0 ? 0 : 350 + lump * 2.3 / 0.011

/** What the library covers: a dwelling with electricity, gas, wood and heat from a network, without lifts, and either a cooling system or a lump sum. */
function covered (given) {
  const cooled = amounts(given).some(({ post, energy }) => post === 'fr' && energy > 0)
  return amounts(given).every(({ post, kind, energy }) =>
    !['fioul', 'charbon'].includes(kind) && !(kind === 'reseau' && !['ch', 'ecs'].includes(post)) && !(post === 'fr' && kind !== 'elec') && !(post === 'deplacement' && energy > 0)) &&
    degreeHours(given.Cef_fr_elec_refroidissement_bat) <= 1250 && !(cooled && given.Cef_fr_elec_refroidissement_bat > 0)
}

function convert (given) {
  const electric = Object.fromEntries(Object.entries(POSTS).map(([name, post]) => [name, used(given, post, 'elec')]))
  const fuel = (carrier, kind) => {
    const values = { heating: used(given, 'ch', kind), ecs: used(given, 'ecs', kind) }
    const total = values.heating + values.ecs
    return { posts: ['heating', 'ecs'], annual: { carrier, consumed: values, imported: values, totalConsumed: total, totalImported: total } }
  }
  const total = sum(Object.values(electric))
  return convertResidentialCarrierCep({
    consumedCarriers: ['ELECTRICITY', 'NATURAL_GAS', 'WOOD', 'NETWORK_HEAT'],
    annualElectricity: { carrier: 'ELECTRICITY', consumed: electric, imported: electric, totalConsumed: total, totalImported: total },
    naturalGas: fuel('NATURAL_GAS', 'gaz'),
    wood: fuel('WOOD', 'bois'),
    networkHeat: { ...fuel('NETWORK_HEAT', 'reseau'), renewableShare: given.RatENR_rdch ?? 0 },
    groupCooled: electric.cooling > 0,
    hydraulicDistribution: true,
    referenceSurface: { value: sum(given.SREF_gr), basis: 'SHAB', scope: { kind: 'whole-building' }, provenance: { source: 'spec', sourceField: 'SREF_gr' } },
    rawGroupDh: degreeHours(given.Cef_fr_elec_refroidissement_bat),
    climateZone: 'H1b',
    altitude: 100,
    localElectricityProduction: { kind: 'NONE' }
  })
}

describe('Cep and Cep,nr of a building', () => {
  // The blind reader gives the wood of one kind of stove (K6c) as single amounts, without totals. The library has no result for that.
  const asked = cases.filter(({ expect: wanted, readings }) => !readings && wanted !== 'refused' && 'O_Cepnr_annuel' in wanted)

  it.each(asked.filter(({ given }) => covered(given)))('agrees on $id', ({ given, expect: wanted }) => {
    const { regulatoryFinal, primary } = convert(given)
    const { electricity, naturalGas, wood, networkHeat } = regulatoryFinal.byCarrier
    for (const [name, post] of Object.entries(POSTS)) {
      const fuels = (naturalGas.importedByPost[name] ?? 0) + (wood.importedByPost[name] ?? 0) + (networkHeat.importedByPost[name] ?? 0)
      close(electricity.importedByPost[name] + fuels, wanted[`O_Cef_imp_${post}_annuel`], name)
    }
    close(electricity.totalImported, wanted.O_Cef_elec_annuel, 'electricity')
    close(naturalGas.totalImported, wanted.O_Cef_gaz_annuel, 'gas')
    close(wood.totalImported, wanted.O_Cef_bois_annuel, 'wood')
    close(networkHeat.totalImported, wanted.O_Cef_reseau_annuel, 'heat from a network')
    close(regulatoryFinal.totalImported, wanted.O_Cef_annuel, 'Cef')
    close(primary.cep.total, wanted.O_Cep_annuel, 'Cep')
    close(primary.cepNr.total, wanted.O_Cepnr_annuel, 'Cep,nr')
  })

  it('gives no lump sum to a cooled group', () => {
    const { given } = cases.find(({ id }) => id === 'electric-house')
    const cooled = { ...given, poste: [...given.poste, 'fr'], energie: [...given.energie, 'elec'], Q_imp: [...given.Q_imp, 100000] }
    expect(convert(cooled).coolingForfait.finalKwhPerM2).toBe(0)
  })
})
