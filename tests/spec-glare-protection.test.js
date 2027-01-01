// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { expect, it } from 'vitest'
import { isHotAdaptiveDay, saisonGpmFromSeasonType } from '../dist/method/core/solar/gpm-control.js'
import { screenAgainstGlare } from '../dist/method/core/solar/gpm-pm2.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/glare-protection-of-a-window.json', import.meta.url), 'utf8'))
const KIND = { shutter: 'volet', 'roller-blind': 'store_enroulable', 'venetian-blind': 'store_venitien' }
/** The uses whose shutters and blinds the library has. */
const USES = [1, 2, 3, 4, 5, 7, 25, 26, 27]
const covered = cases.filter(({ given, expect: wanted }) => wanted !== 'refused' && given.second_protection === 'present' && USES.includes(Number(given.Usage_number)))

it('closes the screen against glare as Figures 35 to 43-3 and Eqs. 198 to 201 say', () => {
  expect(covered.length).toBeGreaterThan(150)
  for (const { id, given: g, expect: { Rprot2 } } of covered) {
    const found = screenAgainstGlare({
      window: { pmType: KIND[g.protection], gpmControl: g.management === 'automatic' ? 'auto' : 'manual', pmMotorized: g.drive === 'motor', pmDetecPres: false },
      usage: Number(g.Usage_number), saisonGpm: saisonGpmFromSeasonType(g.Saison_gr), etpLux: g.b_ecl_b * g.Etp_ev, occupied: g.i_occ_zone === 1,
      hotDay: isHotAdaptiveDay(g.calculation === 'Th-D' && g.is_confort_adaptatif === 1, g.Topj_1_max)
    })
    expect(Math.abs(found - Rprot2), id).toBeLessThanOrEqual(absolute)
  }
})

it('has no limit of light for a screen alone', () => {
  expect(() => screenAgainstGlare({ window: {}, usage: 1, saisonGpm: 'mid', etpLux: 1000, occupied: true, hotDay: false })).toThrow(/p\. 215/)
})
