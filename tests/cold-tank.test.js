// AMB-290: a heat pump water heater that stays below 55 °C for more than a week (Annexe III Eq. 1959, p. 1162).
import { describe, expect, it } from 'vitest'
import { importRseeEnergy } from 'libthbce2020'
import { component, matrix, outdoor, replaced, run, study } from './rsee-homes.js'

/** The longest row of hours in which the top of the tank ends below 55 °C. */
function longestCold(hours) {
  let row = 0, longest = 0
  for (const { storage } of hours) { row = storage.zoneTemperaturesC[3] < 55 ? row + 1 : 0; longest = Math.max(longest, row) }
  return longest
}
const yearOf = async xml => {
  const { declaration, blockers } = importRseeEnergy(xml)
  expect(blockers).toEqual([])
  expect(component(declaration, 'hot-water').system.backup).toBeDefined()
  const { dh, cep, hours, diagnostics } = await run(declaration)
  expect([dh.status, cep.status]).toEqual(['computed', 'computed'])
  return { messages: diagnostics.messages.filter(({ message }) => message.includes('AMB-290')), tanks: [dh.detail.installedThermodynamicWaterHeater, cep.detail.pairedThermodynamicWaterHeater.thc], cold: longestCold(hours.energy) }
}

describe('a tank that is too weak', () => {
  it('is calculated to the end of the year, with the message in the result', async () => {
    const weak = { ...outdoor, machine: { ...outdoor.machine, Pabs: matrix(5, 2, 0.04) } }
    const { tanks, cold, messages } = await yearOf(replaced(study(1, { water: weak }), '<Pmax>1.6<', '<Pmax>0.05<'))
    expect(cold).toBeGreaterThan(168)
    for (const tank of tanks) expect(tank.setpointAlert).toBe(true)
    // Once in Th-D and once in Th-C, and not in every hour.
    expect(messages.map(({ level }) => level)).toEqual(['warn', 'warn'])
    expect(new Set(messages.map(({ scope }) => scope)).size).toBe(2)
    for (const { count } of messages) expect(count).toBeLessThan(52)
  }, 60000)

  it('has no message when the tank gets warm in time', async () => {
    const { tanks, cold, messages } = await yearOf(study())
    expect(cold).toBeLessThanOrEqual(168)
    for (const tank of tanks) expect(tank).not.toHaveProperty('setpointAlert')
    expect(messages).toEqual([])
  }, 60000)
})
