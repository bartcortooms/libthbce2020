// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateSharedHpJouleHeatingBackupHour, prepareSharedHpJouleHeatingBackup } from '../dist/method/core/generation/shared-hp-joule-heating-backup.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/demand-on-one-of-several-heaters.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const heatPump = { generatorId: 'pump', generationId: 'generation', groupId: 'group' }
const backup = ({ id_priorite, id_priorite_autre, P_ngen }) => prepareSharedHpJouleHeatingBackup({
  kind: 'DIRECT_JOULE_HEATING_BACKUP',
  generatorId: 'backup',
  generationId: 'generation',
  groupId: 'group',
  service: 'HEATING',
  nominalPowerW: P_ngen,
  identicalGenerators: 1,
  generationManagement: 'CASCADE',
  heatingPriority: { heatPump: id_priorite_autre[0], backup: id_priorite },
  source: 'test',
  basis: 'REFERENCE_EQUIPMENT'
}, heatPump)

// The library has one arrangement of several heaters: a heat pump and an electric backup for the rooms, in cascade. Only the
// demand on the backup can be compared, for the chosen readings. It has no heaters that share a demand and no months.
const comparable = cases.filter(({ readings, given }) => !readings && given.id_fonction === 'heating' && given.id_fougen === 'heating' &&
  given.id_type_priorite === 'cascade' && given.id_priorite_autre.length === 1 && given.R_fonctecs === 0)
const second = comparable.filter(({ given }) => given.id_priorite_autre[0] < given.id_priorite)

describe('the demand on the backup of a heat pump', () => {
  it.each(second.filter(item => item.expect !== 'refused'))('agrees on $id', ({ given, expect: wanted }) => {
    const hour = calculateSharedHpJouleHeatingBackupHour(backup(given), { endHour: 1, heatPumpRemainder: given.Q_rest_prec, restarting: false, heatingAuthorized: given.en_service === 1 })
    expect(hour.called).toBe(wanted.appel === 1)
    near(hour.requestedEnergy, wanted.Q_dem, 'Q_dem')
    if (!hour.called) near(hour.suppliedEnergy, wanted.Q_req, 'Q_req')
  })

  it.each(second.filter(item => ['refused-negative-rest', 'refused-number-0-elsewhere'].includes(item.id)))('refuses $id', ({ given }) => {
    expect(() => calculateSharedHpJouleHeatingBackupHour(backup(given), { endHour: 1, heatPumpRemainder: given.Q_rest_prec, restarting: false, heatingAuthorized: true })).toThrow()
  })
})
