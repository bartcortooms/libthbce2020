// AMB-236: tanks that an electric element alone heats in a study file, for DH. The files are invented.
import { describe, expect, it } from 'vitest'
import { importRsee, importRseeEnergy, importRseeSummer, importRseeZones, compileDeclaration, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, joined, replaced, study, tied, twoWaterHeaters } from './rsee-homes.js'

/** The first water heater of a file as an electric tank of 2 kW, with changed fields. */
function electric(xml, fields = {}) {
  const tank = xml.match(/<Production_Stockage>.*?<\/Production_Stockage>/s)[0]
  let own = tank.replace(/<Source_Ballon_Base_Collection>.*<\/Source_Ballon_Appoint_Collection>/s, '<Source_Ballon_Base_Collection><Source_Ballon_Base_Effet_Joule>' +
    '<Index>1</Index><Rdim>1</Rdim><Id_Fou_Gen>3</Id_Fou_Gen><Pmax>2</Pmax></Source_Ballon_Base_Effet_Joule></Source_Ballon_Base_Collection>')
  for (const [name, value] of Object.entries({ Type_prod_stockage: 0, Theta_Max: 70, Delta_Theta_base: 6, hech_base: 0.1, ...fields })) own = replaced(own, new RegExp(`<${name}>[^<]*<`), `<${name}>${value}<`)
  return replaced(xml, tank, () => own)
}
const systemOf = xml => {
  const { declaration, blockers } = importRseeSummer(xml)
  expect(blockers).toEqual([])
  return component(declaration, 'hot-water').system
}
const dhOf = async xml => {
  const { declaration } = importRseeSummer(xml), { dh } = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh'] })
  expect(dh.status, JSON.stringify(dh)).toBe('computed')
  return dh.value
}

describe('electric tanks of a study file', () => {
  it('keep their loss and their thermostat', () => {
    const { tank, generator } = systemOf(electric(study(), { type_gest_th_base: 1 }))
    expect(tank).toMatchObject({ volume: 180, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 1.9, maximumTemperature: 343.15, condenser: { relativeHeight: 0.1 },
      controller: { baseSensorZone: 1, programming: 'NIGHT_ONLY', hysteresis: { status: 'ENTERED', kelvin: 6 } } })
    expect(generator.ecs.performance.absorbedPowerPivotW).toBe(2000)
    const { approximated } = importRseeSummer(electric(study()))
    expect(codes(approximated)).toContain('ELECTRIC_TANK_REPRESENTED')
    expect(codes(approximated)).not.toContain('HOT_WATER_REPRESENTED')
  })

  it('stand beside heat pump tanks of other homes', () => {
    const file = electric(twoWaterHeaters()), { approximated } = importRseeSummer(file), system = systemOf(file)
    expect(codes(approximated)).toEqual(expect.arrayContaining(['ELECTRIC_TANK_REPRESENTED', 'HOT_WATER_REPRESENTED']))
    expect(system.tank.controller.hysteresis).toEqual({ status: 'ENTERED', kelvin: 6 })
    expect(system.others[0].tank.controller).toEqual({ baseSensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } })
  })

  it('have no pipes between groups when the file says so, whatever lengths stand beside it', () => {
    const file = electric(twoWaterHeaters()), lengths = replaced(file, /<Type_Reseau_Intergroupe_ECS>0</g, '<l_vc_prim_bcl_e>10</l_vc_prim_bcl_e><l_hvc_prim_trac_e>5</l_hvc_prim_trac_e><Type_Reseau_Intergroupe_ECS>0<')
    expect(importRseeSummer(lengths).declaration.installation).toEqual(importRseeSummer(file).declaration.installation)
  })

  it('warm the rooms more with a larger loss, and less when they are warmed at night only', async () => {
    const day = await dhOf(electric(study())), night = await dhOf(electric(study(), { type_gest_th_base: 1 })), tight = await dhOf(electric(study(), { UA_S: 0.9 }))
    expect(night).toBeLessThan(day)
    expect(tight).toBeLessThan(day)
  }, 90000)

  it('serve two zones by floor area', () => {
    const file = joined(electric(tied(5)), tied(3, { crossed: false }))
    // The taps of the second zone hang on the tanks of the first.
    const shared = replaced(replaced(file, /<Id_Dist_Primaire>101</g, '<Id_Dist_Primaire>1<'), /<Generation><Index>120<.*?<\/Generation>/s, '')
    const { zones } = importRseeZones(shared)
    expect(zones.map(({ summer }) => codes(summer.blockers))).toEqual([[], []])
    // Five tanks for 500 and 300 m²: 5 × 5/8 over five homes, and 5 × 3/8 over three.
    expect(zones.map(({ summer }) => component(summer.declaration, 'hot-water').system.tanksPerHome)).toEqual([expect.closeTo(0.625, 9), expect.closeTo(0.625, 9)])
  })

  it('have the default loss of a tank that stands when the file asks for it with code 2', () => {
    const standing = V_tot => electric(study(), { Valeur_Certifiee_Justifiee_Defaut: 0, Nature_Ballon: 2, UA_S: 1.1, V_tot })
    // Tableau 282: 0.224 + 0.0663 × 180^(2/3) = 2.3376 kWh a day, and 0.1474 + 0.0719 × 50^(2/3) = 1.1232 below 75 litres. Eq. 1768 divides by 45 K and 24 h.
    for (const [volume, loss] of [[180, 2.1645], [50, 1.04]]) expect(systemOf(standing(volume)).tank).toMatchObject({ volume, standingLossStatus: 'CERTIFIED', standingLossCoefficient: expect.closeTo(loss, 3) })
    expect(codes(importRseeSummer(standing(180)).approximated)).toContain('ELECTRIC_TANK_DEFAULT')
    // An entered loss needs no such reading.
    expect(codes(importRseeSummer(electric(study(), { Nature_Ballon: 2 })).approximated)).not.toContain('ELECTRIC_TANK_DEFAULT')
  })

  it('lend their default loss to the tank of a heat pump when the file calls it an electric one (AMB-311)', () => {
    const file = kind => replaced(replaced(study(), '<Valeur_Certifiee_Justifiee_Defaut>2<', '<Valeur_Certifiee_Justifiee_Defaut>0<'), '<Nature_Ballon>5<', `<Nature_Ballon>${kind}<`)
    // 180 litres. Lying: 0.939 + 0.0104 × 180 = 2.811 kWh a day. Standing: 2.3376. Over 45 K and 24 h.
    for (const [kind, loss] of [[1, 2.6028], [2, 2.1645]]) {
      expect(systemOf(file(kind)).tank).toMatchObject({ standingLossStatus: 'CERTIFIED', standingLossCoefficient: expect.closeTo(loss, 3) })
      expect(codes(importRseeSummer(file(kind)).approximated)).toContain('ELECTRIC_TANK_DEFAULT')
    }
    expect(systemOf(file(5)).tank.standingLossStatus).toBe('SOURCE_DEFAULT_OTHER_TANK')
    expect(codes(importRseeSummer(file(5)).approximated)).not.toContain('ELECTRIC_TANK_DEFAULT')
    // An electric element alone: the same row.
    expect(systemOf(electric(study(), { Valeur_Certifiee_Justifiee_Defaut: 0, Nature_Ballon: 1 })).tank.standingLossCoefficient).toBeCloseTo(2.6028, 3)
  })

  it('are refused with a default loss under another code, another setpoint or outside the heated volume, and give no Cep', () => {
    const blocked = fields => codes(importRseeSummer(electric(study(), fields)).blockers)
    for (const Nature_Ballon of [0, 3, 4, 5]) expect(blocked({ Valeur_Certifiee_Justifiee_Defaut: 0, Nature_Ballon })).toEqual(['HOT_WATER_VALUES'])
    expect(blocked({ Theta_Cons: 60 })).toEqual(['HOT_WATER_VALUES'])
    expect(codes(importRseeSummer(replaced(electric(study()), /<Pos_Gen>1</g, '<Pos_Gen>0<')).blockers)).toEqual(['HOT_WATER_SYSTEM'])
    expect(codes(importRseeEnergy(electric(study())).blockers)).toEqual(['HEATING_SYSTEM'])
  })
})

describe('the category of a group', () => {
  it('changes nothing, CE1 or CE2', () => {
    const inCategory = number => replaced(study(), /<Categorie_CE>\d</, `<Categorie_CE>${number}<`)
    expect(importRsee(inCategory(2)).declaration).toEqual(importRsee(inCategory(1)).declaration)
    expect(codes(importRseeSummer(inCategory(2)).blockers)).toEqual([])
    expect(codes(importRseeSummer(inCategory(3)).blockers)).toEqual(['UNRECOGNISED_CONTENT'])
  })
})
