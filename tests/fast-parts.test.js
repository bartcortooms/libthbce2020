// Parts of a house that only some have, in the fast Bbio, DH and Cep beside the library (docs/fast.md).
import { describe, expect, it } from 'vitest'
import { compare } from '../fast/bridge/test/compare.js'
import { compareCep, randomEnergy } from '../fast/bridge/test/compare-cep.js'
import { compareDh, yearsAt } from '../fast/bridge/test/compare-dh.js'
import { compileDeclaration, withBbioProfile, withComfortProfile, withEnergyProfile } from '../dist/index.js'

const both = ['published', 'closest']
/** Each hour from the state of the library: points of Bbio, °C·h or kWh/m². */
const indicators = [['Bbio', compare, withBbioProfile, 1e-8], ['DH', compareDh, withComfortProfile, 1e-6], ['Cep', compareCep, withEnergyProfile, 1e-8]]
function agrees(name, study) {
  for (const [indicator, run, withRules, limit] of indicators) for (const profile of both) it(`${name}, ${indicator}, ${profile}`, async () => {
    const found = await run(withRules(await study(), profile), 1e-6)
    expect(found.library ?? found.refused).toBeUndefined()
    expect(found.ledResult).toBeLessThan(limit)
    expect(found.first).toBeUndefined()
  })
}
const compiled = async full => compileDeclaration(full, await yearsAt(full))

describe('boxes of roller shutters', () => {
  const house = boxes => {
    const full = randomEnergy(8), { envelope } = full.building, [{ id: windowId, groupId }] = envelope.windows
    if (boxes) envelope.vrBoxes = [
      { id: 'in-window', groupId, area: 0.6, uValue: 2, configuration: 'IN_WINDOW', windowId },
      { id: 'behind-lintel', groupId, area: 0.5, uValue: 1.4, configuration: 'BEHIND_LINTEL' },
      { id: 'towards-attic', groupId, area: 0.4, uValue: 1.4, configuration: 'BEHIND_LINTEL', bufferSpaceId: 'attic', bFactor: 0.6 }]
    return full
  }
  agrees('three boxes', () => compiled(house(true)))
  it('they lose heat', async () => {
    const [bare, boxed] = [await compare(await compiled(house(false))), await compare(await compiled(house(true)))]
    expect(boxed.value).toBeGreaterThan(bare.value + 1)
  })
})
