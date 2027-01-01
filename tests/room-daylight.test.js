// Daylight that is divided twice in a group where it does not reach the whole floor (AMB-510): a rule closest to official results.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, importRsee, simulate, siteOf, teachingClimate, withBbioProfile } from 'libthbce2020'
import { installedLampsWPerM2 } from '../dist/method/core/lighting/office-lamps.js'
import { roomLightingControlledWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { UsageType } from '../dist/method/core/building/types.js'
import { saidOf } from '../examples/studio/rule-words.ts'
import { roomsFile } from './rsee-teaching-file.js'

const RULE = 'OWN_HYPOTHESIS:ROOM_DAYLIGHT_DIVIDED_TWICE'
const rooms = (...list) => ({ kind: 'COMPLETE_GROUP_AREA', locals: list.map(([type, areaRatio, daylightAccessRatio], i) => ({ id: 'r' + i, type, areaRatio, daylightAccessRatio })) })
const lamps = (input, lux, rule, usage = UsageType.OFFICE) => roomLightingControlledWPerM2(input, usage, { large: 0, others: lux }, 'a', rule)

describe('the daylight of a room', () => {
  // Tableau 79, a switch: 1 up to 100 lux, 0.3 at 700 lux and 0 at 2800 lux. Tableau 78: an office has 10 W/m² and C1 = 0.85, circulation 2 and 0.75, toilets 4 and 0.65.
  it('is divided by the share of the floor with daylight once more', () => {
    const input = rooms(['OFFICE', 0.5, 1], ['SANITARY', 0.5, 0]), toilets = 0.5 * 4 * 0.65
    // 200 lux: 1 − 0.7 × 100/600.
    expect(lamps(input, 200)).toBeCloseTo(0.5 * 8.5 * (1 - 0.7 / 6) + toilets, 12)
    // Half of the floor has daylight, so 400 lux: 1 − 0.7 × 300/600. The toilets have none in either case.
    expect(lamps(input, 200, RULE)).toBeCloseTo(0.5 * 8.5 * 0.65 + toilets, 12)
  })

  it('takes the share of the room itself, before the steps of p. 495', () => {
    const input = rooms(['OFFICE', 0.5, 1], ['CIRCULATION', 0.5, 0.6])
    // 80 % of the floor has daylight. The office has 1000 / 0.8 = 1250 lux, and the passage 1000 × 0.6 / 0.8 = 750 lux, of which it takes 0.5 × 0.6 − 0.1 = 0.2.
    const office = 0.3 * (2800 - 1250) / 2100, passage = 1 - 0.7 * 50 / 600
    expect(lamps(input, 1000, RULE)).toBeCloseTo(0.5 * 8.5 * office + 0.5 * 1.5 * passage, 12)
  })

  it('is the same for the lamps that are installed, in the DH and the Cep', () => {
    // A switch in both rooms (C1 = 0.9 and 0.7), and lamps of 10 and 4 W/m² that people switch by the light, as above.
    const input = rooms(['OFFICE', 0.5, 1], ['SANITARY', 0.5, 0])
    const own = { controlPowerWPerM2: 0, presenceControl: 1, daylightControl: 1, separateDaylightControl: false }
    input.locals[0].lamps = { ...own, powerWPerM2: 10, desk: { illuminanceLux: 500, wattsPerM2PerLux: 0.02 } }
    input.locals[1].lamps = { ...own, powerWPerM2: 4 }
    const installed = rule => installedLampsWPerM2(input, UsageType.OFFICE, { large: 0, others: 200 }, 1, 'a', rule), toilets = 0.5 * 4 * 0.7
    expect(installed()).toBeCloseTo(0.5 * 9 * (1 - 0.7 / 6) + toilets, 12)
    expect(installed(RULE)).toBeCloseTo(0.5 * 9 * 0.65 + toilets, 12)
  })

  it('does not change where daylight reaches every room, or none', () => {
    for (const share of [1, 0]) {
      const input = rooms(['OFFICE', 0.75, share], ['SANITARY', 0.25, share])
      expect(lamps(input, 500, RULE)).toBe(lamps(input, 500))
    }
  })

  it('keeps the text in a sports hall', () => {
    const input = rooms(['SPORTS_HALL', 0.5, 0.8], ['SANITARY', 0.5, 0.5])
    expect(lamps(input, 500, RULE, UsageType.SPORTS_FACILITY)).toBe(lamps(input, 500, undefined, UsageType.SPORTS_FACILITY))
  })
})

describe('the closest Bbio of a building with rooms', () => {
  /** The first room, with the largest share, gets all daylight and the others none. */
  const withDaylight = share => {
    const { declaration } = importRsee(roomsFile(3))
    for (const local of declaration.building.zones[0].groups[0].roomLighting.locals.slice(1)) local.daylightAccessRatio = share
    return declaration
  }
  const all = 'hypotheses:room-daylight'
  it('needs less light with the rule, and the published one stays', async () => {
    const study = compileBioclimatic(withDaylight(0), teachingClimate(siteOf(withDaylight(0))))
    const bbio = async own => (await simulate(own, { indicators: ['bbio'] })).bbio
    const [published, ruled] = [await bbio(study), await bbio(withBbioProfile(study, all))]
    const needs = ({ detail }) => detail.components
    expect(needs(ruled).lightingNeeds).toBeLessThan(needs(published).lightingNeeds - 0.1)
    expect(needs(ruled).heatingNeeds).toBeGreaterThan(needs(published).heatingNeeds)
    expect(ruled.detail.comparison.rules.map(({ id }) => id)).toEqual(['ROOM_DAYLIGHT_DIVIDED_TWICE'])
    expect(published.detail.comparison).toBeUndefined()
  })

  it('names the rule on the page only where it can change something', () => {
    const said = ({ building }) => {
      const [bbio, ...others] = ['bbio', 'dh', 'cep'].map(figure => saidOf[figure].ROOM_DAYLIGHT_DIVIDED_TWICE({ building, installations: [] }))
      expect(others).toEqual([bbio, bbio])
      return bbio
    }
    expect(said(withDaylight(0))).toHaveLength(1)
    const lit = withDaylight(1)
    lit.building.zones[0].groups[0].roomLighting.locals[0].daylightAccessRatio = 1
    expect(said(lit)).toEqual([])
    expect(said(importRsee(roomsFile(25)).declaration)).toEqual([])
  })
})
