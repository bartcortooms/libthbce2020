// AMB-229: ceiling fans in a study file (Annexe III §8.32). All values are invented.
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
    ['an automatic control', { Mode_gestion_brasseur: 1 }], ['day and night together', { Us: 2, Rat_Us: 1 }], ['another part in use', { Rat_Us: 0.6 }],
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
