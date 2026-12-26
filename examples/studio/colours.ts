// The colour of the outer walls and of the roof: how much of the sun they take in. The method has four classes (Annexe IV,
// Table 66). `usual` stands for the colour that the house has before anybody chose one.
import { describedBy, type Decision } from './own.ts'
import { L, n } from './i18n.ts'
import type { Massing } from './model.ts'
import { isDescribed } from './house-kind.ts'
import type { Inputs } from './types.ts'

export const colours = ['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'] as const
export type Colour = (typeof colours)[number]
export type ColourChoice = Colour | 'usual'
export type ColourKey = 'wallColour' | 'roofColour'
export const colourKeys: readonly ColourKey[] = ['wallColour', 'roofColour']
/** The share of the sun on the surface that it takes in. */
const absorbs: Record<Colour, number> = { CLAIR: 0.4, MOYEN: 0.6, SOMBRE: 0.8, NOIR: 1 }

/** The colour in the declaration of the example houses. A flat roof is light, and tiles are medium. */
const usualOf = (key: ColourKey, { example }: Inputs): Colour =>
  key === 'wallColour' || example === 'pitched' ? 'MOYEN' : 'CLAIR'
export const colourOf = (key: ColourKey, inputs: Inputs): Colour =>
  inputs[key] === 'usual' ? usualOf(key, inputs) : inputs[key]
/** The choices of this house, from light to black. The one that it had already is written as such. */
export const colourChoices = (key: ColourKey, inputs: Inputs): ColourChoice[] =>
  colours.map(colour => (colour === usualOf(key, inputs) && inputs[key] !== colour ? 'usual' : colour))

/** Which roofs lie over heated rooms. The covering of an unheated attic has no colour in the calculation. */
export function colouredRoofs(inputs: Inputs): { main: boolean; low: boolean } {
  if (!isDescribed(inputs)) return { main: inputs.example !== 'attic', low: false }
  const { roof, lowerRoof } = describedBy(inputs).shape
  return { main: roof.kind !== 'UNHEATED_ATTIC' || roof.openSlopes !== undefined, low: lowerRoof?.kind === 'FLAT' }
}
export const hasColour = (key: ColourKey, inputs: Inputs) => {
  if (key === 'wallColour') return true
  const { main, low } = colouredRoofs(inputs)
  return main || low
}
export const colourWords = (key: ColourKey, inputs: Inputs): [words: string, value: string] => {
  const colour = colourOf(key, inputs)
  return [
    {
      CLAIR: L('claire', 'light'),
      MOYEN: L('moyenne', 'medium'),
      SOMBRE: L('foncée', 'dark'),
      NOIR: L('noire', 'black')
    }[colour],
    L(`absorbe ${n(100 * absorbs[colour], 0)}\u00a0% du soleil`, `takes in ${n(100 * absorbs[colour], 0)}% of the sun`)
  ]
}

/** The colours to draw. One that nobody chose stays white card, like the rest of the model. */
export function tonesOf(inputs: Inputs): Pick<Massing, 'tones'> {
  const known = (key: ColourKey) =>
      inputs[key] !== 'usual' ||
      (isDescribed(inputs) && describedBy(inputs).own.decided?.includes(key satisfies Decision)),
    tone = (key: ColourKey) => (known(key) ? colourOf(key, inputs) : undefined),
    [wall, roof] = [tone('wallColour'), tone('roofColour')],
    { main, low } = colouredRoofs(inputs)
  return {
    tones: { ...(wall ? { wall } : {}), ...(roof && main ? { roof } : {}), ...(roof && low ? { low: roof } : {}) }
  }
}
const cards = { CLAIR: 'card', MOYEN: 'card-medium', SOMBRE: 'card-dark', NOIR: 'card-black' } as const
/** The card that a part of the house is made of. */
export function cardOf(id: string | undefined, { tones }: Pick<Massing, 'tones'>) {
  const tone = id?.startsWith('wall')
    ? tones?.wall
    : id?.startsWith('roof:low')
      ? tones?.low
      : id?.startsWith('roof')
        ? tones?.roof
        : undefined
  return cards[tone ?? 'CLAIR']
}
