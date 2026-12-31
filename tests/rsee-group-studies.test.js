// The DH of homes which a study file describes as several thermal groups of one zone (AMB-230 and AMB-231).
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeGroups, importRseeSummer, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
import { automatic, codes, component, joined, replaced, study, tied, together } from './rsee-homes.js'

const large = (xml, factor = 1.5) => replaced(xml, /<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO)>([\d.]+)</g, (_, name, value) => `<${name}>${factor * value}<`)
const airy = xml => replaced(replaced(xml, /<Qv_rep_pointe>144</g, '<Qv_rep_pointe>60<'), /<Uk>0.2</g, '<Uk>0.5<')
const run = ({ groups, options }) => {
  const studies = groups.map(({ declaration }) => declaration), climate = teachingClimate(siteOf(studies[0]))
  return simulateGroups(studies.map(item => compileDeclaration(item, climate)), options)
}
const only = xml => { const { zones } = importRseeGroups(xml); expect(zones).toHaveLength(1); return zones[0] }
const blockersOf = xml => only(xml).groups.map(({ blockers }) => codes(blockers))
const tank = ({ declaration }) => component(declaration, 'hot-water').system
const extract = ({ declaration }) => component(declaration, 'ventilation').system

describe('the groups of one zone in a study file', () => {
  const file = together(tied(3), airy(tied(1)))

  it('gives each group the study that it has when a file holds it alone', () => {
    const { groups, options } = only(file)
    expect(options).toEqual({})
    for (const [i, xml] of [tied(3), airy(tied(1))].entries()) {
      const alone = importRseeSummer(xml), named = JSON.stringify(groups[i].declaration.installation).replaceAll('-group-bay-', '-bay-').replace(/-group-\d-bay-/g, '-bay-')
      expect(codes(groups[i].blockers)).toEqual([])
      const { id } = alone.declaration, own = groups[i].declaration, group = own.building.zones[0].groups[0].id
      // The names differ. Everything else of the equipment is the same.
      expect(JSON.parse(named.replaceAll(own.id, id).replaceAll(group, alone.declaration.building.zones[0].groups[0].id))).toEqual(alone.declaration.installation)
      expect(own.building.zones[0].dwellingInfo).toEqual(alone.declaration.building.zones[0].dwellingInfo)
      expect(own.building.envelope.walls.map(({ area }) => area)).toEqual(alone.declaration.building.envelope.walls.map(({ area }) => area))
      expect(codes(groups[i].approximated)).toEqual(codes(alone.approximated))
    }
  })

  it('calculates the DH of both', async () => {
    const report = await run(only(file))
    expect(report).toMatchObject({ homes: 4, areaM2: 400 })
    expect(report.groups.map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  }, 60000)

  it('gives two equal groups the DH of all homes in one', async () => {
    const [both, whole] = [await run(only(together(tied(2), tied(2)))), await run(only(tied(4)))]
    for (const { dh } of both.groups) expect(dh.value).toBeCloseTo(whole.groups[0].dh.value, 4)
  }, 60000)

  it('counts a house once when each of its two records of taps names it (AMB-606)', () => {
    const houses = xml => replaced(replaced(xml, '<Usage>2<', '<Usage>1<'), /<nb_lgt_gr_em_e>1</g, '<nb_maison_gr_e>1<').replace(/nb_lgt_gr_em_e>/g, 'nb_maison_gr_e>')
    const twoTaps = xml => replaced(xml, /<Emetteur_ECS>.*?<\/Emetteur_ECS>/gs, text => replaced(text, '<Rat_em_e>1<', '<Rat_em_e>0.5<').repeat(2))
    const one = only(houses(together(tied(1), tied(1)))), two = only(twoTaps(houses(together(tied(1), tied(1)))))
    expect(two.options).toEqual({ houses: [1, 1] })
    expect([...two.groups, ...two.energy].flatMap(({ blockers }) => codes(blockers))).toEqual([])
    for (const [i, { declaration, approximated }] of two.groups.entries()) {
      expect(codes(approximated)).toContain('HOMES_ON_TAPS')
      expect(codes(approximated)).not.toContain('TANKS_AND_HOMES')
      // Each record keeps its house and half of the floor, for the one house of the group.
      expect(component(declaration, 'hot-water').system.emitter).toMatchObject({ groupHomes: 1, outlets: [{ homes: 1, areaShare: 0.5 }, { homes: 1, areaShare: 0.5 }] })
      expect(declaration.building).toEqual(one.groups[i].declaration.building)
    }
    // Three houses would need another reading of one of the groups, and flats have their water heaters counted by the same records.
    expect(blockersOf(replaced(twoTaps(houses(together(tied(1), tied(1)))), '<NB_logement>2<', '<NB_logement>3<'))).toEqual([['HOMES_OF_GROUPS'], ['HOMES_OF_GROUPS']])
    expect(blockersOf(twoTaps(together(tied(1), tied(1))))).toEqual([['HOMES_OF_GROUPS'], ['HOMES_OF_GROUPS']])
  })

  it('counts the houses behind each mean house', async () => {
    const zone = only(replaced(together(tied(2), tied(1)), '<Usage>2<', '<Usage>1<').replace(/<nb_lgt_gr_em_e>1<\/nb_lgt_gr_em_e>/g, '')), report = await run(zone)
    expect(zone.options).toEqual({ houses: [2, 1] })
    expect(report).toMatchObject({ homes: 3, areaM2: 300 })
    expect(report.groups.map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  }, 60000)

  it('passes on the group that the file marks as the Hall', async () => {
    const zone = only(replaced(file, '<Is_Hall>0<', '<Is_Hall>1<'))
    expect(zone.options.hall.groupId).toBe(zone.groups[0].declaration.building.zones[0].groups[0].id)
    expect((await run(zone)).groups.map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  }, 60000)
})

describe('equipment that serves several groups', () => {
  it('gives each group a part of the tanks by floor area', async () => {
    // Two flats of 100 m² and one of 150 m² on two tanks: 200/350 and 150/350 of them (Annexe III Eq. 988).
    const zone = only(together(tied(2), large(tied(1)), { tanks: 2 })), [first, second] = zone.groups
    expect(tank(first).tanksPerHome).toBeCloseTo(2 * 200 / 350 / 2, 12)
    expect(tank(second).tanksPerHome).toBeCloseTo(2 * 150 / 350, 12)
    for (const { approximated } of zone.groups) expect(codes(approximated)).toEqual(expect.arrayContaining(['TANKS_OF_GROUPS', 'TANKS_AND_HOMES']))
    expect((await run(zone)).groups.map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  }, 60000)

  it('shares one tank for each equal flat as if each had its own', async () => {
    const [shared, own] = [await run(only(together(tied(2), airy(tied(1)), { tanks: 3 }))), await run(only(together(tied(2), airy(tied(1)))))]
    shared.groups.forEach(({ dh }, i) => expect(dh.value).toBeCloseTo(own.groups[i].dh.value, 4))
  }, 60000)

  it('shares a loop and the tanks behind it, among the heated rooms', async () => {
    const xml = replaced(together(tied(2), tied(2), { tanks: 2 }), '<Type_Reseau_Intergroupe_ECS>0<', '<l_vc_prim_bcl_e>60</l_vc_prim_bcl_e><l_hvc_prim_bcl_e>10</l_hvc_prim_bcl_e>' +
      '<u_prim_e>0.2</u_prim_e><Is_Rechauf_Bcl_e>0</Is_Rechauf_Bcl_e><p_circ_prim_e>40</p_circ_prim_e><Type_Reseau_Intergroupe_ECS>1<')
    const zone = only(xml)
    for (const group of zone.groups) {
      expect(codes(group.blockers)).toEqual([])
      expect(tank(group).tanksPerHome).toBeCloseTo(0.5, 12)
      expect(tank(group).secondary.primaryNetwork).toMatchObject({ homes: 2, heatedLength: 30, outsideLength: 5, pumpPowerW: 20 })
    }
    expect((await run(zone)).groups.map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  }, 60000)

  it('shares tanks behind a loop that are no whole number for either group', async () => {
    // Two flats of 100 m² and one of 150 m² on two tanks.
    const xml = replaced(together(tied(2), large(tied(1)), { tanks: 2 }), '<Type_Reseau_Intergroupe_ECS>0<', '<l_vc_prim_bcl_e>60</l_vc_prim_bcl_e><l_hvc_prim_bcl_e>10</l_hvc_prim_bcl_e>' +
      '<u_prim_e>0.2</u_prim_e><Is_Rechauf_Bcl_e>0</Is_Rechauf_Bcl_e><p_circ_prim_e>40</p_circ_prim_e><Type_Reseau_Intergroupe_ECS>1<')
    const zone = only(xml)
    expect(zone.groups.map(group => tank(group).tanksPerHome)).toEqual([expect.closeTo(2 * 200 / 350 / 2, 12), expect.closeTo(2 * 150 / 350, 12)])
    // Without that word they must be whole tanks. The groups share their air, so neither has a DH then.
    delete tank(zone.groups[0]).partOfTanks
    expect((await run(zone)).groups.map(({ dh }) => dh.status)).toEqual(['unsupported', 'unsupported'])
    tank(zone.groups[0]).partOfTanks = true
    expect((await run(zone)).groups.map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  }, 60000)

  it('shares the fan of a unit by airflow', () => {
    // 10 W for each flat of the first file: 20 W. The outlets of the groups take 120 and 60 m³/h of the 180.
    const groups = only(together(tied(2), tied(1), { unit: true })).groups.map(extract)
    expect(groups.map(({ fans }) => fans.extractBaseW)).toEqual([expect.closeTo(20 * 120 / 180 / 2, 10), expect.closeTo(20 * 60 / 180, 10)])
  })

  it('refuses a boiler among the heated rooms that serves another zone too', () => {
    const xml = replaced(joined(tied(2), tied(1, { crossed: false })), /<Id_Dist_Primaire>101</g, '<Id_Dist_Primaire>1<')
    for (const { groups } of importRseeGroups(xml).zones) expect(codes(groups[0].blockers)).toEqual(['HOT_WATER_SYSTEM'])
    // A tank with a boiler among the rooms loses by the use of both zones.
    const burnt = replaced(xml, /Source_Ballon_Appoint_Effet_Joule>/g, 'Source_Ballon_Appoint_Combustion>').replace(/<\/Production_Stockage_ECS_Collection>/g, '$&<Generateur_Collection><Generateur_Combustion><Index>1</Index></Generateur_Combustion></Generateur_Collection>')
    for (const { groups } of importRseeGroups(burnt).zones) expect(codes(groups[0].blockers)).toEqual(['SHARED_GENERATION_ELSEWHERE'])
  })
})

describe('what stands in the way of a DH', () => {
  it('needs the homes of each group', () => {
    const file = together(tied(3), tied(1))
    expect(blockersOf(replaced(file, '<NB_logement>4<', '<NB_logement>5<'))).toEqual([['HOMES_OF_GROUPS'], ['HOMES_OF_GROUPS']])
    expect(blockersOf(replaced(file, '<nb_lgt_gr_em_e>1</nb_lgt_gr_em_e>', ''))).toEqual([['HOMES_OF_GROUPS'], ['HOMES_OF_GROUPS']])
  })

  it('names what one group has, and the envelope stays', () => {
    const { envelope, zones: [{ groups }] } = importRseeGroups(together(automatic(tied(2)), tied(1)))
    expect(envelope.declaration.building.zones[0].groups).toHaveLength(2)
    expect(codes(groups[0].blockers)).toContain('AUTOMATIC_SETTINGS')
  })

  it('reads one group, and one house, as before', () => {
    for (const xml of [tied(2), study()]) {
      const alone = importRseeSummer(xml), { groups: [group], options } = only(xml)
      expect(group.declaration).toEqual(alone.declaration)
      expect(options.hall).toBeUndefined()
    }
  })
})
