// AMB-498 and AMB-499: heat pumps on extracted air that warm a shared tank before the substation of a heat network, with an exchanger beside the tank that makes the hot water, by hand (Annexe III §§8.26, 9.12 and 9.14). The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { calculateThermodynamicWaterHeaterHour, prepareThermodynamicWaterHeaterGenerator } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'
import { expectSameInFast } from './fast-beside-library.js'
import { codes, component, leaves, onNetwork, replaced, substationsApart, table } from './rsee-homes.js'

const homes = 12, litres = 800
/** Two measured points: water at 35 and 45 °C, with the air of the ventilation at 20 °C. */
const machine = { Index: 2, Rdim: 2, Id_Source_Amont: 1, Idpriorite_Ecs: 1, Sys_Thermo_Ecs: 2, Statut_Donnee: 1, Theta_Aval_Air_Extrait_Eau_Ecs: 2, Theta_Amont_Air_Extrait_Eau_Ecs: 1,
  Performance: table(7, 6, [3, 3, 5], [4, 3, 4]), Pabs: table(7, 6, [3, 3, 0.4], [4, 3, 0.5]), COR: table(7, 6, [3, 3, 1], [4, 3, 1]), Lim_Theta: 0, Valeur_Declaree_Defaut: 2, Fonctionnement_Compresseur: 2, Statut_Taux: 1, Taux: 0.01 }
const exchanger = { Type_accumulateur_ECS: 2, Is_Retour_Boucle_Separe: 0, Pech_ECS: 120, qv_prim_ECS: 4, Type_Circulateur_Prep_ECS: 0, Pw_circ_prim_ECS: 80, Pw_circ_prim_RB: 50, Theta_Cons: 60 }
function study({ tank = {}, pump = {}, second = {}, air = {}, beside = exchanger } = {}) {
  const field = (text, name, value) => text.includes(`<${name}>`) ? text.replace(new RegExp(`<${name}>[^<]*<`), `<${name}>${value}<`) : text.replace('<Theta_Max>', `<${name}>${value}</${name}><Theta_Max>`)
  const fields = { Type_prod_stockage: 1, nb_assembl: 1, V_tot: litres, UA_S: 2, Statut_faux: 0, f_aux: 0.5, z_reg_base: 1, type_gest_th_appoint: 0, Statut_Delta_Theta_Appoint: 2, Delta_Theta_appoint: 2, hech_appoint: 0, z_appoint: 3, z_reg_appoint: 3, ...beside, ...tank }
  let xml = substationsApart(onNetwork(homes, { inside: false }))
  xml = replaced(xml, /<Production_Stockage>.*?<Source_Ballon_Base_Collection>/s, text => Object.entries(fields).reduce((changed, [name, value]) => field(changed, name, value), text))
  const [, substation] = xml.match(/<Source_Ballon_Base_Reseau_Fourniture>(.*?)<\/Source_Ballon_Base_Reseau_Fourniture>/s)
  xml = replaced(xml, /<Source_Ballon_Base_Reseau_Fourniture>.*?<\/Source_Ballon_Base_Reseau_Fourniture>/s, `<Source_Ballon_Base_Thermodynamique_Elec>${leaves({ ...machine, ...pump })}</Source_Ballon_Base_Thermodynamique_Elec>`)
  const behind = Object.entries(second).reduce((text, [name, value]) => text.replace(new RegExp(`<${name}>[^<]*<`), `<${name}>${value}<`), substation)
  xml = replaced(xml, '</Source_Ballon_Appoint_Collection>', `<Source_Ballon_Appoint_Reseau_Fourniture>${behind}</Source_Ballon_Appoint_Reseau_Fourniture></Source_Ballon_Appoint_Collection>`)
  return replaced(xml, '</Production_Stockage_ECS_Collection>', `</Production_Stockage_ECS_Collection><Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 3, Id_SF_Extraction: 1, Tair_Lim: 0, Pvent_Gaine: 0, ...air })}</Source_Amont></Source_Amont_Collection>`)
}
const tankOf = declaration => component(declaration, 'boiler').installation.tank
const year = async declaration => (await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { hours: 'all' }))

describe('heat pumps before a substation, in a study file', () => {
  it('are read with their tank and its exchanger', () => {
    const { declaration, summer, mapped, blockers } = importRseeEnergy(study())
    expect([codes(summer.blockers), codes(blockers)]).toEqual([[], []])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['HEAT_PUMP_BEFORE_SUBSTATION', 'EXCHANGER_BESIDE_TANK', 'HOT_WATER_SUBSTATION']))
    const { heatPump, exchangerForHotWater } = tankOf(declaration)
    expect(exchangerForHotWater).toEqual({ kind: 'PLATE_EXCHANGER_BESIDE_TANK', nominalPowerW: 120000, nominalFlowM3PerHour: 4, pump: { speed: 'CONSTANT' }, pumpPowerW: 80, loopPumpPowerW: 50 })
    expect(heatPump.generator).toMatchObject({ identicalMachines: 2, upstreamSource: 'EXTRACT_AIR', ecs: { performance: { kind: 'MEASURED_CELLS', airTemperaturesC: [20], downstreamWaterTemperaturesC: [35, 45], cop: [[5], [4]], absorbedPowerW: [[400], [500]] } } })
    expect(heatPump.backup).toMatchObject({ zone: 3, sensorZone: 3 })
  })
  it('may have a tank of hot water itself, at 55 °C', () => {
    const { declaration, blockers } = importRseeEnergy(study({ beside: {} }))
    expect(codes(blockers)).toEqual([])
    expect(tankOf(declaration).exchangerForHotWater).toBeUndefined()
  })
  it.each([
    ['another set temperature than Tableau 288 gives', { tank: { Theta_Cons: 55 } }, 'TANK_CONTROL'], ['60 °C in a tank of hot water', { beside: { Theta_Cons: 60 } }, 'TANK_CONTROL'],
    ['a coil inside the tank', { tank: { Type_accumulateur_ECS: 1 } }, 'TANK_CONTROL'], ['a return of the loop of its own', { tank: { Is_Retour_Boucle_Separe: 1 } }, 'TANK_CONTROL'],
    ['a point that is missing', { pump: { Theta_Aval_Air_Extrait_Eau_Ecs: 3 } }, 'WATER_HEATER_VALUES'], ['more points than it says', { pump: { Theta_Aval_Air_Extrait_Eau_Ecs: 1 } }, 'WATER_HEATER_VALUES'], ['no machine', { pump: { Rdim: 0 } }, 'WATER_HEATER_VALUES']
  ])('are refused with %s', (_, given, code) => {
    const { declaration, blockers } = importRseeEnergy(study(given))
    expect(declaration).toBeUndefined()
    expect(codes(blockers)).toContain(code)
  })
})

describe('a year with heat pumps before a substation', () => {
  it('keeps the tank at 60 °C, lets the heat pumps come first, and counts the pump and all losses', async () => {
    const { declaration } = importRseeEnergy(study()), report = await year(declaration)
    expect([report.dh.status, report.cep.status]).toEqual(['computed', 'computed'])
    await expectSameInFast(report, declaration)
    let pumps = 0, network = 0, warmest = 0
    for (const { storage, networkHeatWh, electricityWh } of report.hours.energy) {
      // The tank gives and takes no more than it holds.
      expect(Math.abs(storage.conservationResidualWh)).toBeLessThan(1e-6)
      expect(storage.suppliedChargeWh).toBeCloseTo(storage.baseChargeWh + storage.backupChargeWh, 8)
      // Eq. 1482: the substation loses heat in every hour, also when the heat pumps do all the work.
      expect(networkHeatWh.ecs).toBeGreaterThan(storage.backupChargeWh)
      warmest = Math.max(warmest, ...storage.zoneTemperaturesC)
      pumps += storage.baseChargeWh
      network += storage.backupChargeWh
      // Eq. 1912: the pump of the exchanger warms the loop in every hour, 50 W for at least a part of it.
      expect(homes * electricityWh.ecs).toBeGreaterThan(0)
    }
    expect(warmest).toBeCloseTo(60, 6)
    expect([pumps > 0, network > 0]).toEqual([true, true])
  }, 120000)

  it('gives two machines half of the air each (Eq. 1453)', () => {
    const { declaration } = importRseeEnergy(study()), { generator } = tankOf(declaration).heatPump
    const { generatorId, generationId, groupId } = generator, one = prepareThermodynamicWaterHeaterGenerator({ ...generator, identicalMachines: 1 }), two = prepareThermodynamicWaterHeaterGenerator(generator)
    const hour = (machine, share) => calculateThermodynamicWaterHeaterHour(machine, { generatorId, generationId, groupId, service: 'ECS', storageAssemblyId: 'tank', endHour: 1, outdoorAirC: 5, called: true, exchangerViewC: 40,
      extractedAir: { temperatureC: 20, massFlowKgPerS: 0.06 * share }, requestedEnergy: 9000 * share, condenserTransferCoefficient: 4800 * share })
    // 0.06 kg/s of air from 20 to 0 °C give one machine about 1.2 kW, less than its 2 kW and more.
    const alone = hour(one, 1), both = hour(two, 2)
    expect(alone.extractedAir.limitsHeat).toBe(true)
    expect(both.suppliedEnergy).toBeCloseTo(2 * alone.suppliedEnergy, 6)
    expect(both.consumedEnergy).toBeCloseTo(2 * alone.consumedEnergy, 6)
  })

  it('refuses what it does not calculate, by the name of the field', () => {
    const { declaration } = importRseeEnergy(study())
    const issuesAfter = change => {
      const copy = JSON.parse(JSON.stringify(declaration))
      change(component(copy, 'boiler').installation)
      return JSON.stringify(compileDeclaration(copy, teachingClimate(siteOf(copy))).preflight)
    }
    expect(issuesAfter(() => {})).not.toContain('INVALID_DECLARATION')
    expect(issuesAfter(({ generator }) => { delete generator.hotWaterSubstation })).toContain('declare it as hotWaterSubstation')
    expect(issuesAfter(({ tank }) => { tank.count = 2 })).toContain('calculated for one tank')
    expect(issuesAfter(({ tank }) => { tank.exchangerForHotWater.pumpPowerW = -1 })).toContain('exchangerForHotWater.pumpPowerW')
    expect(issuesAfter(({ tank }) => { tank.heatPump.colour = 'red' })).toContain('colour')
  })
})
