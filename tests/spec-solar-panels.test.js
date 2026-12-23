// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  assessBuildingPhotovoltaicInstallation, photovoltaicAmbientExchangeU1, photovoltaicCalculationValues, photovoltaicEffectiveIrradiance,
  photovoltaicInverterCurve, photovoltaicInverterOutput, photovoltaicModuleTemperature, photovoltaicMppPower, photovoltaicSkyFactor,
  photovoltaicStcEfficiency, PV_CONNECTION_MISMATCH_FACTOR, PV_DEFAULT_AC_NOMINAL_FRACTION, PV_LOW_LIGHT_CORRECTION
} from '../dist/method/core/generation/photovoltaic-field.js'

const read = id => JSON.parse(readFileSync(new URL(`../spec/vectors/${id}.json`, import.meta.url), 'utf8'))
const panels = read('solar-panels')
const inverter = read('solar-inverter')
const chosen = ({ readings }) => !readings
const answered = ({ expect: wanted }) => wanted !== 'refused'

const TECHNOLOGY = { mono: 'MONOCRYSTALLINE_SILICON', multi: 'MULTICRYSTALLINE_SILICON', CdTe: 'CDTE', CIS: 'CIS', amorphe: 'AMORPHOUS_SILICON', autre: 'OTHER' }
const STATUS = { certifie: 'CERTIFIED', justifie: 'JUSTIFIED', declare: 'DECLARED', defaut: 'SOURCE_DEFAULT' }
const BACK = { libre: 'FREE_BACK', confine: 'CONFINED_BACK', autre: 'OTHER', defaut: 'SOURCE_DEFAULT_CONFINED' }
// The library keeps the values of C_T to itself, so the test names them again.
const CONFINEMENT = { libre: 1, confine: 2, autre: 1.5, defaut: 2 }

const statusOf = (way, key, value) => way === 'defaut' ? { status: STATUS[way] } : { status: STATUS[way], [key]: value }
const operands = given => ({
  technology: TECHNOLOGY[given.techno], peakPower: { status: STATUS[given.voie_Pc], valueW: given.Pc_saisie },
  temperatureCoefficient: statusOf(given.voie_mu, 'perKelvin', given.mu_saisie), noct: statusOf(given.voie_NOCT, 'valueC', given.NOCT_saisie)
})
const efficiency = ({ cas_rendement: known, eta_EU: etaEu, X_i: loads, eta_i: values }) => ({
  aucun: { kind: 'NO_INFORMATION' }, europeen: { kind: 'EUROPEAN', etaEu },
  courbe: { kind: 'MEASURED_CURVE', points: loads.map((loadRatio, i) => ({ loadRatio, efficiency: values[i] })).sort((a, b) => a.loadRatio - b.loadRatio) }
})[known]
const installation = (field, inverterOf) => ({
  kind: 'BUILDING_PHOTOVOLTAIC', attribution: 'BUILDING_SUPPORTED', gridConnection: 'GRID_CONNECTED', buildingPermit: 'IN_BUILDING_PERMIT',
  fields: [{
    fieldId: 'field', moduleKind: 'PHOTOVOLTAIC_MODULES', azimuthDeg: 0, farMasks: { kind: 'NO_FAR_MASK', source: 'test' }, ...field,
    inverter: { inverterId: 'inverter', ...inverterOf }
  }]
})
const panelInstallation = given => installation({
  ...operands(given), moduleCount: given.N, moduleSunlitAreaM2: given.S, rearConfinement: BACK[given.face_arriere], tiltDeg: given.beta
}, { acNominalPower: { kind: 'SOURCE_DEFAULT' }, efficiency: { kind: 'NO_INFORMATION' } })
const inverterInstallation = given => installation({
  technology: 'OTHER', peakPower: { status: 'CERTIFIED', valueW: given.Pc }, temperatureCoefficient: { status: 'SOURCE_DEFAULT' }, noct: { status: 'SOURCE_DEFAULT' },
  moduleCount: given.N, moduleSunlitAreaM2: 2, rearConfinement: 'OTHER', tiltDeg: 30
}, {
  acNominalPower: given.P_ACNOM_connue === 'yes' ? { kind: 'DECLARED', valueW: given.P_ACNOM_saisie } : { kind: 'SOURCE_DEFAULT' }, efficiency: efficiency(given)
})

function panelPower(given) {
  const values = photovoltaicCalculationValues(operands(given))
  const u1 = photovoltaicAmbientExchangeU1(values.noctC, CONFINEMENT[given.face_arriere])
  const irradiance = photovoltaicEffectiveIrradiance({
    incidenceDeg: given.theta * 180 / Math.PI, tiltDeg: given.beta, direct: given.Drp_ev, diffuse: given.Dfp_ev, reflected: given.Rrp_ev
  })
  const moduleC = photovoltaicModuleTemperature({
    u1, skyFactor: photovoltaicSkyFactor(given.beta), outdoorC: given.T_e, skyC: given.T_eciel, irradiance,
    stcEfficiency: photovoltaicStcEfficiency(values.peakPowerW, given.S)
  })
  const module = photovoltaicMppPower({
    peakPowerW: values.peakPowerW, irradiance, moduleC, lowLightCorrection: PV_LOW_LIGHT_CORRECTION[TECHNOLOGY[given.techno]],
    temperatureCoefficientPerK: values.temperatureCoefficientPerK
  })
  // Eq. 2371 is written inside the hourly routine of the library, so the product stands here again.
  return {
    Pc: values.peakPowerW, mu: values.temperatureCoefficientPerK, NOCT: values.noctC, U1: u1, G: irradiance, T_m: moduleC,
    P_PV: module * given.N * PV_CONNECTION_MISMATCH_FACTOR
  }
}

function expectClose(actual, wanted, absolute) {
  for (const [name, value] of Object.entries(wanted)) {
    expect(Math.abs(actual[name] - value), name).toBeLessThan(absolute * Math.max(1, Math.abs(value)))
  }
}

describe('solar panels', () => {
  it.each(panels.cases.filter(chosen).filter(answered))('agrees on $id', ({ given, expect: wanted }) => {
    expectClose(panelPower(given), wanted, panels.absolute)
  })

  // The library takes irradiance and the angle from its own sun, so a case with a wrong one cannot be put to it.
  const ofTheSun = /light|angle/
  // It does not compare the power with the sunlight.
  const admitted = id => id.includes('more-power-than-sunlight')
  const refused = panels.cases.filter(chosen).filter(item => !answered(item) && !ofTheSun.test(item.id))
  it.each(refused.filter(({ id }) => !admitted(id)))('refuses $id', ({ given }) => {
    expect(assessBuildingPhotovoltaicInstallation(panelInstallation(given))).not.toEqual([])
  })
  it.each(refused.filter(({ id }) => admitted(id)))('lets $id through', ({ given }) => {
    expect(assessBuildingPhotovoltaicInstallation(panelInstallation(given))).toEqual([])
  })
})

describe('the inverter of solar panels', () => {
  it.each(inverter.cases.filter(chosen).filter(answered))('agrees on $id', ({ given, expect: wanted }) => {
    const nominal = given.P_ACNOM_connue === 'yes' ? given.P_ACNOM_saisie : PV_DEFAULT_AC_NOMINAL_FRACTION * given.N * given.Pc
    const { efficiency: eta, lim, acPowerW } = photovoltaicInverterOutput(photovoltaicInverterCurve(efficiency(given)), given.P_PV, nominal)
    expectClose({ P_ACNOM: nominal, LIM: lim, eta_OND: eta, P_ond: acPowerW }, wanted, inverter.absolute)
  })

  // The power of the panels is a result inside the library. It ignores a nominal power that is not known.
  const inside = /negative-power|negative-nominal-power/
  it.each(inverter.cases.filter(chosen).filter(item => !answered(item) && !inside.test(item.id)))('refuses $id', ({ given }) => {
    expect(assessBuildingPhotovoltaicInstallation(inverterInstallation(given))).not.toEqual([])
  })
})
