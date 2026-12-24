// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateSharedHpJouleHeatingBackupHour, prepareSharedHpJouleHeatingBackup } from '../dist/method/core/generation/shared-hp-joule-heating-backup.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-of-several-heaters.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

/** The backup is the second heater of the case. Its power is just the heat that it gave there, so the library gives the same. */
function backupHour ({ id_priorite, Q_req_tot_ar, Q_fou }) {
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
  return calculateSharedHpJouleHeatingBackupHour(prepared, { endHour: 1, heatPumpRemainder: Q_req_tot_ar - Q_fou[0], heatingAuthorized: true })
}

const comparable = cases.filter(({ expect: wanted, given }) => wanted !== 'refused' && given.id_fonction === 'heating' && given.id_type_priorite === 'cascade' &&
  given.id_priorite.length === 2 && given.id_priorite[0] < given.id_priorite[1] && given.Q_fou[1] > 0)

describe('the heat of a heat pump and its backup', () => {
  // A known difference (AMB-081): in a restart the specification leaves the backup out and asks for its heat again in the next hour.
  // The library lets it heat, and counts that heat and its electricity as in every other hour.
  it.each(comparable.filter(item => !item.readings && item.given.id_relance_ch === 0))('agrees on what counts and what is left in $id', ({ given, expect: wanted }) => {
    const backup = backupHour(given)
    near(given.Q_fou[0] + backup.suppliedEnergy, wanted.Q_fou_tot, 'Q_fou_tot')
    near(backup.remainingEnergy, wanted.Q_rep, 'Q_rep')
  })

  // Issue 129.
  it.each(comparable.filter(item => !item.readings))('pays with electricity for all the heat of $id', ({ given }) => {
    const backup = backupHour(given)
    expect(backup.suppliedEnergy).toBeGreaterThan(0)
    expect(backup.consumedEnergy).toBeCloseTo(backup.suppliedEnergy, 9)
  })
})
