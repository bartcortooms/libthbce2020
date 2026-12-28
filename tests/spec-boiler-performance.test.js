// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareNaturalGasCondensingBoiler } from '../dist/method/core/generation/natural-gas-condensing-boiler.js'
import { prepareWoodBoiler } from '../dist/method/core/generation/wood-boiler.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/boiler-performance.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const STATUS = { certified: 'CERTIFIED', tested: 'JUSTIFIED', declared: 'DECLARED' }
const efficiency = (status, valuePercentPCS) => status === 'default'
  ? { status: 'SOURCE_DEFAULT', source: 'test' }
  : { status: STATUS[status], valuePercentPCS, source: 'test' }
const power = (status, value) => status === 'default' ? { status: 'SOURCE_DEFAULT', source: 'test' } : { status: 'MEASURED', value, source: 'test' }

function boiler (given) {
  return prepareNaturalGasCondensingBoiler({
    generatorId: 'boiler',
    generationId: 'gas',
    groupId: 'home',
    kind: 'NATURAL_GAS_CONDENSING_BOILER',
    fuel: 'NATURAL_GAS',
    technology: 'CONDENSING',
    service: 'HEATING_ONLY',
    count: 1,
    productId: 'test',
    source: 'test',
    basis: 'ACTUAL_DECLARATION',
    location: 'HEATED_VOLUME',
    nominalPower: given.P_ngen * 1000,
    intermediatePower: given.P_int * 1000,
    nominalEfficiency: efficiency(given.statut_R_pn, given.R_pn_saisi),
    intermediateEfficiency: efficiency(given.statut_R_pint, given.R_pint_saisi),
    // The default differs, see below. Everything else is compared with a measured loss.
    standbyLoss: power('measured', given.Q_po_30_saisi),
    standbyAuxiliary: power(given.statut_Wveille, given.Wveille_saisi),
    intermediateAuxiliary: power(given.statut_Waux_int, given.Waux_int_saisi),
    nominalAuxiliary: power(given.statut_Waux_nom, given.Waux_nom_saisi),
    wallLossCategory: 2
  })
}

const FUEL = { logs: 'LOGS', pellets: 'PELLETS', chips: 'CHIPS' }
const LOADING = { 'manual-natural-draught': 'MANUAL_NATURAL_DRAUGHT', 'manual-fan': 'MANUAL_FAN', 'automatic-natural-draught': 'AUTOMATIC_NATURAL_DRAUGHT', 'automatic-fan': 'AUTOMATIC_FAN' }
const woodBoiler = given => prepareWoodBoiler({
  generatorId: 'boiler',
  generationId: 'wood',
  groupId: 'home',
  kind: 'WOOD_BOILER',
  fuel: FUEL[given.type_combustible],
  loading: LOADING[given.alim_bois],
  service: 'HEATING_AND_ECS',
  count: 1,
  productId: 'test',
  source: 'test',
  basis: 'ACTUAL_DECLARATION',
  location: 'HEATED_VOLUME',
  nominalPower: given.P_ngen * 1000,
  intermediatePower: given.P_int * 1000,
  nominalEfficiency: efficiency(given.statut_R_pn, given.R_pn_saisi),
  intermediateEfficiency: efficiency(given.statut_R_pint, given.R_pint_saisi),
  standbyLoss: power(given.statut_Q_po_30, given.Q_po_30_saisi),
  standbyAuxiliary: power(given.statut_Wveille, given.Wveille_saisi),
  intermediateAuxiliary: power(given.statut_Waux_int, given.Waux_int_saisi),
  nominalAuxiliary: power(given.statut_Waux_nom, given.Waux_nom_saisi),
  wallLossCategory: 2
}).machine

describe('the values of a wood boiler', () => {
  const wood = cases.filter(item => !item.readings && item.given.type_combustible in FUEL)
  it.each(wood.filter(item => item.expect !== 'refused'))('agree on $id', ({ given, expect: wanted }) => {
    const found = woodBoiler(given)
    near(found.nominalEfficiencyPercentPCS, wanted.R_pn, 'R_pn')
    near(found.intermediateEfficiencyPercentPCS, wanted.R_pint, 'R_pint')
    near(found.standbyLoss, wanted.Q_po_30, 'Q_po_30')
    near(found.standbyAuxiliary, wanted.Wveille, 'Wveille')
    near(found.nominalAuxiliary, wanted.Waux_nom, 'Waux_nom')
    near(found.intermediateAuxiliary, wanted.Waux_int, 'Waux_int')
  })
})

const comparable = cases.filter(item => !item.readings && item.given.type_combustible === 'natural-gas')

describe('the values of a gas boiler', () => {
  it.each(comparable.filter(item => item.expect !== 'refused'))('agree on $id', ({ given, expect: wanted }) => {
    const found = boiler(given)
    near(found.nominalEfficiencyPercentPCS, wanted.R_pn, 'R_pn')
    near(found.intermediateEfficiencyPercentPCS, wanted.R_pint, 'R_pint')
    near(found.standbyAuxiliary, wanted.Wveille, 'Wveille')
    near(found.nominalAuxiliary, wanted.Waux_nom, 'Waux_nom')
    near(found.intermediateAuxiliary, wanted.Waux_int, 'Waux_int')
    // The library takes the default loss of the 2012 method: the reading default-loss-while-idle, option law-of-2012.
    if (given.statut_Q_po_30 === 'measured') near(found.standbyLoss, wanted.Q_po_30, 'Q_po_30')
  })

  it.each(comparable.filter(item => item.expect === 'refused'))('are refused on $id', ({ given }) => {
    expect(() => boiler(given)).toThrow(/boiler\./)
  })
})
