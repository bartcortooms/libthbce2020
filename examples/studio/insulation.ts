// R beside U. People buy insulation by its R, and the calculation takes the U of the whole wall or roof. Both say the
// same thing: U is what gets through, R is what holds it back.
import { L, inFull, n } from './i18n.ts'

export type Insulated = 'wall' | 'roof'
/** The air on both faces also holds heat back a little, in m²·K/W: horizontal flow for a wall, upward for a roof (ISO 6946). */
const surfaces: Record<Insulated, number> = { wall: 0.17, roof: 0.14 }
/** R of the wall or roof without the air on its faces, in m²·K/W. */
export const resistanceOf = (key: Insulated, u: number) => 1 / u - surfaces[key]
/** The U that has this R, to a thousandth as the calculation keeps it. */
export const transmittanceOf = (key: Insulated, r: number) => Math.round(1000 / (r + surfaces[key])) / 1000

/** « R ≈ 6,5 · U = 0,15 », without units: those stand with the exact values. */
export const bothOf = (key: Insulated, u: number) => `R ≈ ${n(resistanceOf(key, u), 1)} · U = ${inFull(u, 2)}`

/** Conductivities in W/(m·K), as an order of size for two common materials. */
const wool = 0.035,
  foam = 0.022
const thick = (r: number, conductivity: number) => n(100 * r * conductivity, 0)
/** What an R looks like, for those who have never met one. */
export const inCentimetres = (r: number, under: 'wool' | 'foam') =>
  under === 'wool'
    ? L(`Comme environ ${thick(r, wool)} cm de laine minérale.`, `Like about ${thick(r, wool)} cm of mineral wool.`)
    : L(
        `Comme environ ${thick(r, foam)} cm de mousse de polyuréthane.`,
        `Like about ${thick(r, foam)} cm of polyurethane foam.`
      )
export const whichIsBetter = () =>
  L(
    'Plus [[r|R]] est grand, et [[u|U]] petit, mieux on est isolé.',
    'The higher [[r|R]] and the lower [[u|U]], the better the insulation.'
  )
/** Beside the exact values, where someone brings the R of a package or a quote. */
export const whatRCounts = () =>
  L(
    'R compte ici la paroi entière. Celui d’un emballage ne compte que l’isolant : il est un peu plus petit.',
    'R counts the whole wall or roof here. That on a package counts the insulation only: it is a little lower.'
  )
