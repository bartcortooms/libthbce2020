// AMB-225: the solar panels on a building in a study file. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { photovoltaicCalculationValues } from '../dist/method/core/generation/photovoltaic-field.js'
import { codes, component, onOneBoiler, replaced, sharedGas, withPanels } from './rsee-homes.js'

const imported = given => { const found = importRseeEnergy(withPanels(sharedGas(4), given)); expect(codes(found.blockers)).toEqual([]); return found }
const blockersOf = given => codes(importRseeEnergy(withPanels(sharedGas(4), given)).blockers)
const yearOf = declaration => simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['finalEnergy', 'cep'] })

describe('the solar panels of a building', () => {
  it('are read as they stand, for all its homes', () => {
    const { declaration, mapped, approximated } = imported()
    expect(mapped.find(({ code }) => code === 'SOLAR_PANELS').count).toBe(1)
    expect(codes(approximated)).toContain('SOLAR_PANEL_READING')
    expect(declaration.installation.services.LOCAL_PRODUCTION).toBe('panels')
    const { installation } = component(declaration, 'panels')
    expect(installation).toMatchObject({ kind: 'BUILDING_PHOTOVOLTAIC', homes: 4, fields: [{
      technology: 'MONOCRYSTALLINE_SILICON', moduleCount: 40, moduleSunlitAreaM2: 1.9, rearConfinement: 'FREE_BACK', tiltDeg: 10, azimuthDeg: 90,
      peakPower: { status: 'DECLARED', valueW: 400 }, temperatureCoefficient: { status: 'DECLARED', perKelvin: 0.0035 }, noct: { status: 'DECLARED', valueC: 45 },
      inverter: { acNominalPower: { kind: 'DECLARED', valueW: 12000 }, efficiency: { kind: 'EUROPEAN', etaEu: 0.97 } } }] })
  })

  it('lower the Cep by the electricity that the homes use themselves', async () => {
    const [bare, panelled] = [await yearOf(importRseeEnergy(sharedGas(4)).declaration), await yearOf(imported().declaration)]
    const { selfConsumed, production, exported } = panelled.finalEnergy.detail.annual.photovoltaic
    expect(selfConsumed).toBeGreaterThan(0)
    expect(Math.abs(production - selfConsumed - exported)).toBeLessThan(1e-6 * production)
    expect(panelled.cep.value).toBeLessThan(bare.cep.value)
  }, 90000)

  it('have the codes of the text, in its order', () => {
    const field = given => component(imported(given).declaration, 'panels').installation.fields[0]
    expect(field({ panel: { Type_Techno_Capteur: 4 } }).technology).toBe('AMORPHOUS_SILICON')
    expect(field({ panel: { Type_Confinement: 1 } }).rearConfinement).toBe('CONFINED_BACK')
    expect(field({ panel: { Type_Confinement: 2 } }).rearConfinement).toBe('OTHER')
    expect(field({ panel: { Valeur_Declaree_Defaut: 2 } }).peakPower.status).toBe('JUSTIFIED')
    expect(field({ panel: { Valeur_Declaree_Defaut: 3 } })).toMatchObject({ peakPower: { status: 'CERTIFIED', valueW: 400 }, temperatureCoefficient: { status: 'CERTIFIED', perKelvin: 0.0035 }, noct: { status: 'CERTIFIED', valueC: 45 } })
    // A default takes nothing that the file writes beside it.
    expect(field({ panel: { Valeur_Declaree_Defaut: 0 } })).toMatchObject({ peakPower: { status: 'SOURCE_DEFAULT', valueW: 400 }, temperatureCoefficient: { status: 'SOURCE_DEFAULT' }, noct: { status: 'SOURCE_DEFAULT' } })
    expect(field({ inverter: { Type_CourbeRend: 0, Valeur_Declaree_Defaut_Pac_Onduleur: 2 } }).inverter).toMatchObject({ efficiency: { kind: 'NO_INFORMATION' }, acNominalPower: { kind: 'SOURCE_DEFAULT' } })
  })

  // P. 1349, by hand: 400 W, 0.0035 per kelvin and 45 °C. The least values are 0.00425 per kelvin and 40 °C.
  it.each([
    [3, 400, 0.0035, 45], // Certified: as entered.
    [2, 360, 0.00385, 49.5], // Justified: 0.9, 1.1 and 1.1.
    [1, 320, 0.00425, 54], // Declared: 0.8 and 1.2, with 0.0042 below the least value.
    [0, 320, 0.0051, 48] // Default: 0.8, and 1.2 times the least values.
  ])('count with the margin of their status: %i', (status, peak, perKelvin, noct) => {
    const [field] = component(imported({ panel: { Valeur_Declaree_Defaut: status } }).declaration, 'panels').installation.fields, { peakPowerW, temperatureCoefficientPerK, noctC } = photovoltaicCalculationValues(field)
    expect(peakPowerW).toBeCloseTo(peak, 9)
    expect(temperatureCoefficientPerK).toBeCloseTo(perKelvin, 9)
    expect(noctC).toBeCloseTo(noct, 9)
  })

  // AMB-373: a data sheet prints the change of power, and Tableau 327 has the loss.
  it('lose as much as they heat up with a coefficient written as negative', () => {
    const read = Mu => { const found = imported({ panel: { Mu } }); return [component(found.declaration, 'panels').installation, codes(found.approximated).includes('SOLAR_PANEL_LOSS_SIGN')] }
    const [negative, noted] = read(-0.0029), [positive, silent] = read(0.0029)
    expect(negative.fields[0].temperatureCoefficient).toEqual({ status: 'DECLARED', perKelvin: 0.0029 })
    expect(negative).toEqual(positive)
    expect([noted, silent]).toEqual([true, false])
  })

  it('are refused in a form that is not carried', () => {
    for (const given of [{ panel: { Valeur_Declaree_Defaut: 4 } }, { inverter: { Type_CourbeRend: 2 } }, { panel: { Pc: 0 } }, { panel: { Alpha: '' } }, { panel: { Type_Techno_Capteur: 9 } },
      { inverter: { Valeur_Declaree_Defaut_Pac_Onduleur: 0 } }, { inside: '<Masque_Lointain_Azimutal><Index>1</Index></Masque_Lointain_Azimutal>' }]) {
      expect(blockersOf(given), JSON.stringify(given)).toEqual(['SOLAR_PANEL_VALUES'])
    }
    const twoSorts = replaced(withPanels(sharedGas(4)), /<Capteur_PV>.*?<\/Capteur_PV>/s, text => text + text)
    expect(codes(importRseeEnergy(twoSorts).blockers)).toEqual(['SOLAR_PANEL_VALUES'])
  })

  it('are refused when several buildings share them, and are all of the only building of a project', () => {
    const [own] = /<PV_install_Collection>.*?<\/PV_install_Collection>/s.exec(withPanels(sharedGas(4))), ofProject = replaced(sharedGas(4), '</Entree_Projet>', own + '</Entree_Projet>')
    // AMB-682: the only building of the project has them all (Eq. 2525).
    const alone = importRseeEnergy(ofProject), onRoof = imported()
    expect(codes(alone.blockers)).toEqual([])
    expect(component(alone.declaration, 'panels').installation).toEqual({ ...component(onRoof.declaration, 'panels').installation, attribution: 'PROJECT_OF_ONE_BUILDING' })
    expect(codes(importRseeEnergy(replaced(ofProject, '</Batiment_Collection>', '<Batiment><Index>9</Index></Batiment></Batiment_Collection>'), { building: 0 }).blockers)).toEqual(['ELECTRICITY_PRODUCTION'])
    expect(codes(importRseeEnergy(replaced(withPanels(sharedGas(4)), '</Entree_Projet>', own + '</Entree_Projet>')).blockers)).toEqual(['ELECTRICITY_PRODUCTION'])
  })
})

it('the solar panels of two zones serve the homes of both', async () => {
  const { zones } = importRseeZones(withPanels(onOneBoiler(sharedGas(2), sharedGas(3, { crossed: false }))))
  for (const { blockers, declaration } of zones) {
    expect(codes(blockers)).toEqual([])
    expect(component(declaration, 'panels').installation).toMatchObject({ homes: 5, fields: [{ moduleCount: 40 }] })
  }
  const climate = teachingClimate(siteOf(zones[0].declaration)), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), { indicators: ['cep'] })
  expect(report.cep.status).toBe('computed')
}, 120000)
