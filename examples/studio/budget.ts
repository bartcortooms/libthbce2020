// Reading the Th-B heat budget: signed lines grouped into the paths a designer recognises.
import { wholeOf } from './home-words.ts'
import { insideHeat } from './use-words.ts'
import { onCompass } from './own.ts'
import { L } from './i18n.ts'
import type { HeatBudget, HeatBudgetLine } from '../../dist/index.js'
import { daysIn, isRange } from './tools.ts'
import type { Period, Range } from './types.ts'

/** The ways heat comes in and leaves. */
export type Path =
  | 'sun'
  | 'opaque'
  | 'internal'
  | 'heating'
  | 'cooling'
  | 'storage'
  | 'air'
  | 'walls'
  | 'roof'
  | 'floor'
  | 'windows'
  | 'bridges'

/** The names of the paths, the same in the picture and in the account under it. `short` is for a phone. */
export const pathNames = (short: boolean, open = true, house?: unknown): Record<Path, string> => ({
  sun: L('Soleil par les fenêtres', 'Sun through the windows'),
  opaque: L('Soleil sur murs et toit', 'Sun on walls and roof'),
  internal: insideHeat(house),
  heating: L('Chauffage nécessaire', 'Heating needed'),
  cooling: L('Froid nécessaire', 'Cooling needed'),
  storage: L('Masse ', 'Mass ') + wholeOf(house).of,
  air: open ? L('Air et fenêtres ouvertes', 'Air and open windows') : L('Air renouvelé', 'Air renewal'),
  walls: L('Murs', 'Walls'),
  roof: L('Toit ou plafond', 'Roof or ceiling'),
  floor: L('Sol', 'Floor'),
  windows: L('Fenêtres', 'Windows'),
  bridges: L('Jonctions (ponts thermiques)', 'Junctions (thermal bridges)'),
  ...(short
    ? {
        sun: L('Soleil', 'Sun'),
        opaque: L('Sur murs', 'On walls'),
        internal: L('Occupants', 'People'),
        heating: L('Chauffage', 'Heating'),
        cooling: L('Froid', 'Cooling'),
        air: L('Air', 'Air'),
        roof: L('Toit', 'Roof'),
        storage: L('Masse', 'Mass'),
        bridges: L('Jonctions', 'Joints')
      }
    : {})
})

/** The same in the middle of a sentence, for the ways that heat leaves by. */
export const lossNames = (open: boolean): Partial<Record<Path, string>> => ({
  air: open ? L('l’air et les fenêtres ouvertes', 'air and open windows') : L('l’air renouvelé', 'air renewal'),
  walls: L('les murs', 'the walls'),
  roof: L('le toit ou plafond', 'the roof or ceiling'),
  floor: L('le sol', 'the floor'),
  windows: L('les fenêtres', 'the windows'),
  bridges: L('les jonctions', 'the junctions')
})

/** sign +1 supplies heat to the rooms, −1 removes it. Loss and storage lines are stored positive. */
type Component = HeatBudgetLine['component']
const paths: [id: Path, sign: 1 | -1, ...components: Component[]][] = [
  ['sun', 1, 'solar-gain-air', 'solar-gain-surface', 'solar-gain-mass', 'glazing-reemission-credit'],
  ['opaque', 1, 'solar-gain-opaque'],
  ['internal', 1, 'internal-gain-convective', 'internal-gain-radiative-surface', 'internal-gain-radiative-mass'],
  ['heating', 1, 'heating-system'],
  ['roof', -1, 'roof'],
  ['air', -1, 'ventilation'],
  // The radiation lost through the windows is counted with them.
  ['windows', -1, 'window', 'vr-box', 'internal-gain-radiative-bay-loss', 'system-radiative-bay-loss'],
  ['walls', -1, 'wall'],
  ['bridges', -1, 'thermal-bridge'],
  ['floor', -1, 'floor'],
  ['cooling', -1, 'cooling-system'],
  ['storage', -1, 'mass-storage']
]

export const periods = (): [id: 'winter' | 'summer' | 'year', name: string, months: number[]][] => [
  ['winter', L('Saison de chauffe', 'Heating season'), [0, 1, 2, 3, 9, 10, 11]],
  ['summer', L('Été', 'Summer'), [5, 6, 7, 8]],
  ['year', L('Année', 'Year'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]
]

/** Some months from 0, or some days. */
export type Part = number[] | Range
/** The months of a part of the year that has a name. */
export const monthsIn = (period: Exclude<Period, Range>) =>
  typeof period === 'number' ? [period] : periods().find(([id]) => id === period)![2]

export const partOf = (period: Period): Part => (isRange(period) ? period : monthsIn(period))

// The inward re-emission of glazing is recorded as a negative loss. It is solar heat, so it is read with the sun.
const weight = (line: HeatBudgetLine) => (line.component === 'glazing-reemission-credit' ? -1 : 1)
export const over = (line: HeatBudgetLine, part: Part) => {
  const [list, values] = isRange(part) ? [daysIn(part), line.dailyKWh!] : [part, line.monthlyKWh]
  return weight(line) * list.reduce((sum, i) => sum + values[i]!, 0)
}

/** Signed kWh per path over a part of the year, with the contributing lines. */
export function tally(budget: HeatBudget, part: Part) {
  return paths.map(([id, sign, ...components]) => {
    const lines = budget.lines.filter(line => components.includes(line.component))
    return { id, sign, lines, value: sign * lines.reduce((sum, line) => sum + over(line, part), 0) }
  })
}

/** The walls and roofs of a house that is given by its shape: which side, which floor, and what stands behind. */
function describedPart(id: string) {
  const [, tail] = /-part-(.+)$/.exec(id) ?? [],
    roof = {
      'lower-roof': L('toit bas, plat', 'lower roof, flat'),
      'lower-ceiling': L('plafond sous le toit bas', 'ceiling under the lower roof'),
      'upper-roof': L('toit de l’étage', 'roof of the upper floor'),
      'attic-wall': L('mur vers les combles', 'wall towards the attic'),
      'upper-ceiling': L('plafond de l’étage', 'ceiling of the upper floor'),
      'floor-unheated-garage': L('plancher au-dessus du garage', 'floor above the garage')
    }[tail ?? ''],
    [, side, inner, level, space] =
      /^(front|right|back|left)(-inner)?(?:-[b-z])?(?:-up)?-([01])(?:-(sunspace|unheated-garage|unheated-lower-attic|in-ground))?$/.exec(
        tail ?? ''
      ) ?? []
  if (roof || !side) return roof
  return (
    {
      front: L('mur du devant', 'front wall'),
      right: L('mur de droite', 'right wall'),
      back: L('mur de derrière', 'back wall'),
      left: L('mur de gauche', 'left wall')
    }[side]! +
    (inner ? L(', en retrait', ', set back') : '') +
    (level === '1' ? L(', étage', ', upper floor') : '') +
    (space
      ? {
          sunspace: L(', derrière la véranda', ', behind the sunspace'),
          'unheated-garage': L(', derrière le garage', ', behind the garage'),
          'unheated-lower-attic': L(', derrière le toit bas', ', behind the lower roof'),
          'in-ground': L(', dans la terre', ', in the ground')
        }[space]!
      : '')
  )
}
/** A readable name for a declared part. Identifiers of the declaration never reach the page as such. */
function partName(id: string) {
  const words: Record<string, string> = {
    south: L('sud', 'south'),
    east: L('est', 'east'),
    north: L('nord', 'north'),
    west: L('ouest', 'west'),
    'return-north': L('retour nord', 'north return'),
    'return-east': L('retour est', 'east return'),
    slab: L('dalle sur terre-plein', 'ground slab'),
    floor: L('plancher bas', 'ground floor'),
    'flat-roof': L('toit terrasse', 'flat roof'),
    roof: L('toiture', 'roof'),
    ceiling: L('plafond', 'ceiling'),
    ventilation: L('ventilation', 'ventilation'),
    infiltration: L('infiltrations', 'air leaks'),
    wall: L('mur', 'wall'),
    window: L('toutes les baies ensemble', 'all windows together'),
    'vr-box': L('coffres de volets', 'shutter boxes'),
    gable: L('pignon', 'gable'),
    tiles: L('toiture en tuiles', 'tiled roof'),
    masonry: L('maçonnerie', 'masonry')
  }
  const ours = describedPart(id)
  if (ours) return ours
  const tail = id.replace(/^.*?-part-/, '').replace(/^wall-/, '')
  return tail
    .split(':')
    .map(part => {
      const bridge = /^bridge-(\d+)$/.exec(part)
      if (bridge) return L('pont thermique ', 'thermal bridge ') + bridge[1]
      return words[part] ?? part.replace(/-/g, ' ')
    })
    .join(' · ')
}

export function lineName(line: HeatBudgetLine): string | undefined {
  const facing = () =>
    typeof line.orientation === 'number'
      ? Math.round(onCompass(line.orientation)) + '°'
      : ({ S: L('sud', 'south'), N: L('nord', 'north'), E: L('est', 'east'), W: L('ouest', 'west') }[
          line.orientation!
        ] ?? line.orientation)
  if (line.bayIndex !== undefined)
    return L('Fenêtre ', 'Window ') + (line.bayIndex + 1) + (line.orientation !== undefined ? ' · ' + facing() : '')
  if (line.componentId) return partName(line.componentId)
  return (
    {
      'glazing-reemission-credit': L('Réémission des vitrages vers l’intérieur', 'Glazing re-emission inwards'),
      'solar-gain-air': L('vers l’air', 'to the air'),
      'solar-gain-surface': L('vers les surfaces', 'to the surfaces'),
      'solar-gain-mass': L('vers la masse', 'to the mass'),
      'internal-gain-convective': L('part convective, vers l’air', 'convective share, to the air'),
      'internal-gain-radiative-surface': L('part radiative, vers les surfaces', 'radiative share, to the surfaces'),
      'internal-gain-radiative-mass': L('part radiative, vers la masse', 'radiative share, to the mass'),
      'internal-gain-radiative-bay-loss': L(
        'chaleur des occupants perdue par les vitres',
        'heat of the people lost through the glass'
      ),
      'system-radiative-bay-loss': L(
        'chauffage ou froid perdu par les vitres',
        'heating or cooling lost through the glass'
      )
    } as Partial<Record<Component, string>>
  )[line.component]
}
