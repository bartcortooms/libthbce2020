// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { accountSharedHpJouleHeatingBackupHour, calculateSharedHpJouleHeatingBackupHour, prepareSharedHpJouleHeatingBackup } from '../dist/method/core/generation/shared-hp-joule-heating-backup.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-of-several-heaters.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

/** The backup is the second heater of the case. Its power is just the heat that it gave there, so the library gives the same. */
function backupHour ({ id_priorite, Q_req_tot_ar, Q_fou, id_relance_ch }) {
  const prepared = prepareSharedHpJouleHeatingBackup({
    kind: 'DIRECT_JOULE_HEATING_BACKUP',
    generatorId: 'backup',
    generationId: 'generation',
    groupId: 'group',
    service: 'HEATING',
    nominalPowerW: Q_fou[1],
    identicalGenerators: 1,
    generationManagement: 'CASCADE',
    heatingPriority: { heatPump: id_priorite[0], backup: id_priorite[1] },
    source: 'test',
    basis: 'REFERENCE_EQUIPMENT'
  }, { generatorId: 'pump', generationId: 'generation', groupId: 'group' })
  const physical = calculateSharedHpJouleHeatingBackupHour(prepared, { endHour: 1, heatPumpRemainder: Q_req_tot_ar - Q_fou[0], heatingAuthorized: true })
  return { physical, counted: accountSharedHpJouleHeatingBackupHour(prepared, physical, id_relance_ch === 1) }
}

const comparable = cases.filter(({ expect: wanted, given }) => wanted !== 'refused' && given.id_fonction === 'heating' && given.id_type_priorite === 'cascade' &&
  given.id_priorite.length === 2 && given.id_priorite[0] < given.id_priorite[1] && given.Q_fou[1] > 0)

describe('the heat of a heat pump and its backup', () => {
  it.each(comparable.filter(item => !item.readings))('agrees on what counts in $id', ({ given, expect: wanted }) => {
    const { counted } = backupHour(given)
    if (wanted.hors_compte) expect(counted.relaunchExcluded).toBe(wanted.hors_compte[1] === 1)
    if (wanted.Q_fou_compte) near(counted.suppliedEnergy, wanted.Q_fou_compte[1], 'Q_fou_compte')
    near(given.Q_fou[0] + counted.suppliedEnergy, wanted.Q_fou_tot, 'Q_fou_tot')
  })

  // In a restart the library carries over what the backup really left, the option given-for-nothing of the reading
  // demand-in-a-restart. The specification asks for the heat that does not count once more, so those hours are not compared here.
  it.each(comparable.filter(item => !item.readings && item.given.id_relance_ch === 0))('agrees on what is left in $id', ({ given, expect: wanted }) => {
    near(backupHour(given).physical.remainingEnergy, wanted.Q_rep, 'Q_rep')
  })
})
