// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { assessAirToAirHeatPumpDeclaration, calculateAirToAirHeatPumpHour, prepareAirToAirHeatPump } from '../dist/method/core/generation/air-to-air-heat-pump.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-air-source-fans.json', import.meta.url), 'utf8'))
const accepted = cases.filter(item => !item.readings && item.expect !== 'refused')
const NAMES = { generatorId: 'pump', generationId: 'generation', groupId: 'group' }
const declaration = outdoorUnit => ({
  ...NAMES,
  kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING',
  service: 'HEATING',
  category: 'NON_REVERSIBLE_HEATING',
  technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR',
  indoorUnits: 'NON_DUCTED',
  outdoorUnit,
  identicalMachines: 1,
  idleRatio: { status: 'SOURCE_DEFAULT' },
  compressor: { kind: 'ON_OFF', emitterTypology: 4 },
  limits: { selector: 'NONE' },
  performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1000, nominalHeatingPowerAt7W: 2800 }
})

describe('the fans that bring air to a heat pump', () => {
  // The library has no ducts. It must refuse a machine that has them.
  it('are refused with ducts', () => {
    expect(accepted.some(item => item.given.ducted === 'yes' && item.expect.W_aux_am > 0)).toBe(true)
    expect(assessAirToAirHeatPumpDeclaration(declaration('DUCTED'))[0].inputPath).toBe('.outdoorUnit')
  })

  it('add nothing without ducts', () => {
    const without = accepted.filter(item => item.given.ducted === 'no')
    expect(without.length).toBeGreaterThan(0)
    without.forEach(item => expect(item.expect.W_aux_am).toBe(0))
    const hour = calculateAirToAirHeatPumpHour(prepareAirToAirHeatPump(declaration('NON_DUCTED')), {
      ...NAMES, endHour: 1, requestedEnergyIncludingCarry: 500, outdoorAirC: 7, meanIndoorAirC: 20, heatingAuthorized: true
    })
    // The compressor, its starts and the standby power are all that the machine uses.
    expect(hour.suppliedEnergy).toBe(500)
    expect(hour.consumedEnergy).toBeCloseTo(hour.compressorEnergy + hour.cyclingEnergy + hour.auxiliaryEnergy, 9)
  })
})
