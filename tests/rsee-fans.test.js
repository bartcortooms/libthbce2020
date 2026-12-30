// AMB-229 and AMB-401: ceiling fans in a study file (Annexe III §8.32). All values are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { codes, leaves, replaced, sharedPump, study } from './rsee-homes.js'

const fan = changes => `<Brasseur_Air>${leaves({ Index: 1, Name: 'MARKER-fan', Nb: 4, Rat_surf: 0.3, Rat_Us: 0.54, Us: 1, Mode_gestion_brasseur: 0, Delta_theta_op_auto_thermostat: '2 4 1', Delta_theta_op_auto: '2 4 1',
  Theta_op_dec_auto: 20, Type_Qv_air_max: 1, Qv_air_max: 9000, Type_P_elec_max: 2, P_elec_max: 30, ...changes })}</Brasseur_Air>`
const withFans = (xml, ...fans) => replaced(xml, '<Entree_Air_Collection>', `<Brasseur_Air_Collection>${fans.map(fan).join('')}</Brasseur_Air_Collection><Entree_Air_Collection>`)
const flats = () => study(4, { usage: 2 })
const fansIn = ({ declaration }) => declaration.installation.components.find(({ kind }) => kind === 'CEILING_FAN_ENSEMBLE').fan
const run = (declaration, ...indicators) => simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators })

describe('the ceiling fans of a study file', () => {
  it('are those of all flats, with their part of the floor area', () => {
    const report = importRseeSummer(withFans(flats(), {}, { Us: 0, Rat_Us: 0.36, Rat_surf: 0.2, Nb: 8 })), { homes, types } = fansIn(report)
    const { area } = report.declaration.building.zones[0].groups[0]
    expect(codes(report.mapped)).toContain('CEILING_FANS_READ')
    expect(codes(report.approximated)).toContain('CEILING_FAN_CODES')
    expect(homes).toBe(4)
    expect(types.map(({ period, count, maxFlow, maxPower, flowStatus, powerStatus }) => [period, count, maxFlow, maxPower, flowStatus, powerStatus])).toEqual([
      ['DAY', 4, 9000, 30, 'JUSTIFIED', 'DECLARED'], ['NIGHT', 8, 9000, 30, 'JUSTIFIED', 'DECLARED']])
    expect(types.map(({ servedRooms: [room] }) => room.area / area)).toEqual([0.3, 0.2].map(share => expect.closeTo(share, 9)))
    expect(JSON.stringify(report.declaration)).not.toContain('MARKER')
  })

  // The three settings are different, so that each has to stand in its own place: stop, full speed and start (p. 998).
  it.each([
    ['a thermostat', { Mode_gestion_brasseur: 1, Delta_theta_op_auto_thermostat: '0.5 3 1.5' }, { control: 'THERMOSTAT', thresholds: { stopDrop: 0.5, maximumRise: 3, startRise: 1.5 } }],
    ['a fully automatic control', { Mode_gestion_brasseur: 2, Delta_theta_op_auto: '0.5 3 0', Theta_op_dec_auto: 25 },
      { control: 'FULLY_AUTOMATIC', thresholds: { stopDrop: 0.5, maximumRise: 3, startRise: 0 }, absoluteTrigger: 298.15 }]
  ])('may have %s, and a note says how it was read', async (_, written, control) => {
    const [byHand, own] = [{}, written].map(changes => importRseeEnergy(withFans(flats(), {}, { Us: 0, Rat_Us: 0.36, Rat_surf: 0.2, ...changes })))
    expect(codes(own.blockers)).toEqual([])
    expect([byHand, own].map(({ approximated }) => codes(approximated).includes('CEILING_FAN_CONTROLS'))).toEqual([false, true])
    const [living, bedrooms] = fansIn(own).types
    // What stands beside a control by hand does nothing.
    expect(Object.keys(living)).not.toContain('thresholds')
    expect(living.control).toBe('MANUAL')
    expect(bedrooms).toMatchObject(control)
    const [before, { dh, cep }] = await Promise.all([byHand, own].map(({ declaration }) => run(declaration, 'dh', 'cep')))
    expect([dh.status, cep.status]).toEqual(['computed', 'computed'])
    expect(dh.value).not.toBe(before.dh.value)
  }, 60000)

  // AMB-443: Table 257 has the part in use for every building.
  it.each([['0', () => '<Rat_Us>0<'], ['nothing', () => '<Rat_Us><'], ['no such field', () => '<Other_Name>0<']])('take the part in use of the text when the file has %s', (_, written) => {
    const usual = withFans(flats(), {}), without = importRseeSummer(replaced(usual, /<Rat_Us>[^<]*</, written).replace('<Other_Name>0</Rat_Us>', ''))
    expect(codes(without.blockers)).toEqual([])
    expect(without.declaration).toEqual(importRseeSummer(usual).declaration)
    expect(without.approximated.find(({ code }) => code === 'CEILING_FAN_SHARE')).toMatchObject({ count: 1 })
    expect(codes(importRseeSummer(usual).approximated)).not.toContain('CEILING_FAN_SHARE')
  })

  // AMB-444: « ne peut être supérieure à la surface occupée » (p. 997).
  it('may hang in all rooms in use, and in no more', () => {
    const refused = (xml, ...fans) => codes(importRseeSummer(withFans(xml, ...fans)).blockers).includes('CEILING_FANS'), night = { Us: 0, Rat_Us: 0.36, Nb: 40 }, day = { Nb: 40 }
    expect([0.3599, 0.36, 0.3601].map(share => refused(flats(), { ...night, Rat_surf: share }))).toEqual([false, false, true])
    expect([0.54, 0.5401].map(share => refused(flats(), { ...day, Rat_surf: share }))).toEqual([false, true])
    // Both at once, and in two types whose parts add up: 0.1 + 0.26 and 0.12 + 0.24 are not exactly 0.36 in a computer.
    expect(refused(flats(), { ...day, Rat_surf: 0.54 }, { ...night, Rat_surf: 0.36 })).toBe(false)
    for (const [one, other] of [[0.1, 0.26], [0.12, 0.24], [0.07, 0.29]]) expect(refused(flats(), { ...night, Rat_surf: one }, { ...night, Rat_surf: other })).toBe(false)
    // Houses: 40 % at night, whatever the number of houses that share the fans.
    for (const homes of [1, 3, 7]) expect([0.4, 0.401].map(share => refused(study(homes), { Us: 0, Rat_Us: 0.4, Nb: 10 * homes, Rat_surf: share }))).toEqual([false, true])
  })

  it('are divided among houses, which have shares of their own', () => {
    const { homes, types: [type] } = fansIn(importRseeSummer(withFans(study(2), { Rat_Us: 0.6 })))
    expect([homes, type.count]).toEqual([undefined, 2])
    expect(codes(importRseeSummer(withFans(study(2), { Rat_Us: 0.6, Nb: 3 })).blockers)).toEqual(['CEILING_FANS'])
  })

  it('make the flats feel cooler, and use electricity in Cep', async () => {
    const [plain, fans] = await Promise.all([flats(), withFans(flats(), {})].map(xml => run(importRseeEnergy(xml).declaration, 'dh', 'cep')))
    expect(fans.dh.status).toBe('computed')
    expect(fans.dh.value).toBeLessThan(plain.dh.value)
    // This test expected no electricity until AMB-049 was read again: p. 993 lets fans run in a cooling season in Th-C, also in a group without cooling.
    // The purchases grow by it, at 2.3. The fixed amount for cooling is 0.011 kWh of primary energy for each °C·h above 350 (Eq. 2493).
    const electricity = ({ cep }) => cep.detail.regulatoryFinal.byCarrier.electricity.totalImported
    const more = fans.cep.detail.physicalFinal.totalConsumed - plain.cep.detail.physicalFinal.totalConsumed
    expect(more).toBeGreaterThan(0)
    expect(fans.cep.value - plain.cep.value).toBeCloseTo(2.3 * (electricity(fans) - electricity(plain)), 9)
  }, 60000)

  it('may hang beside a heat pump of the building with towel rails', async () => {
    const { blockers, declaration } = importRseeEnergy(withFans(sharedPump(4, { rails: 0.1 }), {}))
    expect(codes(blockers)).toEqual([])
    const { dh, cep } = await run(declaration, 'dh', 'cep')
    expect([dh.status, cep.status]).toEqual(['computed', 'computed'])
  }, 60000)

  it.each([
    ['an unknown control', { Mode_gestion_brasseur: 3 }], ['a thermostat without settings', { Mode_gestion_brasseur: 1, Delta_theta_op_auto_thermostat: '' }],
    ['a thermostat with two settings', { Mode_gestion_brasseur: 1, Delta_theta_op_auto_thermostat: '2 4' }], ['an automatic control with four settings', { Mode_gestion_brasseur: 2, Delta_theta_op_auto: '2 4 1 0' }],
    ['day and night together', { Us: 2, Rat_Us: 1 }], ['another part in use', { Rat_Us: 0.6 }],
    ['rooms of more than the part in use', { Rat_surf: 0.6, Nb: 40 }], ['no airflow', { Qv_air_max: 0 }], ['an unknown status', { Type_P_elec_max: 3 }]
  ])('are refused with %s', (_, changes) => {
    const { blockers, declaration } = importRseeSummer(withFans(flats(), changes))
    expect(codes(blockers)).toEqual(['CEILING_FANS'])
    expect(declaration).toBeUndefined()
  })

  it('are left out when there are none', () => {
    expect(importRseeSummer(withFans(flats(), { Nb: 0 })).declaration.installation.services.CEILING_FANS).toBeUndefined()
  })
})
