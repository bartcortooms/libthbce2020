// The choice between the two calculations, under the three figures that follow it. What it changes in this house opens over the page.
// On a phone it stands under the picture, which has the first screen.
import { useState } from 'preact/hooks'
import { h, part, show } from './live.ts'
import { el } from './dom.ts'
import { L } from './i18n.ts'
import { segment } from './picture-words.ts'
import { hasDhByText, withoutHomes } from './use-words.ts'
import { cepByText, dhByText, noYearHere } from './offices.ts'
import { figureOf, otherAssumption } from './other-assumption.ts'
import { ofStudy } from './rsee.ts'
import { rulesFor, type Ruled } from './rule-words.ts'
import { rules } from './rules.ts'
import { loweredIn, loweredNote, loweredWords } from './lowered-weather.ts'
import { phone } from './screen.ts'
import { isInParts } from './parts.ts'
import { partShown } from './study-parts.ts'
import { setRules, shown, state } from './store.ts'
import { hasOfficeCep, hasOfficeDh, isExpanded, prepare } from './compile.ts'
import { plantOf } from './plant-year.ts'
import { besideOf } from './uses.ts'
import { bioclimaticDeclaration, declaration, siteOf, teachingClimate } from '../../dist/index.js'
import type { Run } from './types.ts'

const lists = new WeakMap<object, Ruled>()
/** The house on screen as a list of its surfaces and machines, which says what a rule applies to. */
export function ruledOf(house: Run['house']): Ruled {
  const known = lists.get(house)
  if (known) return known
  // The Cep of a building whose plant serves others too is that of its whole equipment, and not of what DH needs.
  const plant = plantOf(house),
    zones = plant?.buildings[plant.here],
    study = prepare(zones?.length === 1 ? zones[0] : house, teachingClimate(siteOf(house))),
    parts = zones ?? (isInParts(house) ? house.parts : []),
    made: Ruled =
      isInParts(house) || isExpanded(house) || study.kind === 'bioclimatic'
        ? {
            building: bioclimaticDeclaration(study).building,
            // The equipment of a building in parts is declared part by part.
            installations: parts.flatMap(each => (each && 'installation' in each ? [each.installation] : []))
          }
        : (({ building, installation }) => ({ building, installations: [installation] }))(declaration(study))
  lists.set(house, made)
  return made
}
function inside() {
  const run = shown(),
    { fig } = state
  if (!run) return null
  const { zone } = run.report.climate.location,
    less = fig === 'bbio' ? 0 : loweredIn(zone, run.inputs, 'closest')
  if (fig !== 'bbio' && withoutHomes(run.house)) {
    if (!(fig === 'cep' ? hasOfficeCep : hasOfficeDh)(run.house)) return h('p', noYearHere(run.house, fig))
    if (fig === 'cep' || hasDhByText(run.house))
      return h(
        'p',
        (fig === 'cep' ? cepByText(run.house) : dhByText()) +
          // Where the choice lowers the summer year as well, the figure can change by that alone.
          (less
            ? L(' Ici ce choix ne change que la météo d’été. ', ' Here this choice changes only the summer weather. ') +
              loweredWords(zone, less)
            : L(' Ce choix ne le change donc pas.', ' So this choice does not change it.'))
      )
  }
  let list: readonly string[]
  try {
    const { house } = run.whole ?? run,
      // The Bbio of a building with several uses follows the rules of each.
      beside = fig === 'bbio' ? besideOf(house) : undefined
    list = [
      ...new Set(
        [house, ...(beside ?? []).map(({ declaration }) => declaration)].flatMap(each => rulesFor(fig, ruledOf(each)))
      )
    ]
  } catch {
    // Without its list the figures still say what the choice changes.
    list = []
  }
  if (less && fig === 'dh') list = [...list, loweredWords(zone, less)]
  return otherAssumption({
    ...{ inputs: state.inputs, files: state.files, fig, part: partShown(), rules: list },
    mine: state.busy ? undefined : figureOf(run, fig)
  })
}
/** The other figure takes a year of its own, so it is only asked for when somebody looks. */
const Why = () => {
  const [open, turn] = useState(false)
  return h(
    'details.pop.rulesWhy',
    { ontoggle: (event: Event) => turn((event.currentTarget as HTMLDetailsElement).open) },
    h('summary', { 'data-key': 'rules-why' }, L('Ce qui change', 'What changes')),
    open ? h('div.readings', inside()) : null
  )
}
/** The page changes its own weather for this figure: that stands there without a click. The list under the DH that a study prints says it too. */
const noteBelow = () => {
  const run = shown()
  return run && state.fig === 'dh' && ofStudy(run.inputs)?.dh === undefined ? loweredNote(run, rules(), 'p.note') : null
}
export function renderRules() {
  const over = el(phone() ? 'image' : 'tabs')
  if (over.nextElementSibling !== el('rules')) over.after(el('rules'))
  const now = rules(),
    to = (value: typeof now) => () => setRules(value)
  show(
    el('rules'),
    segment(
      L('Règles du calcul', 'Rules of the calculation'),
      [
        [L('Proche de l’officiel', 'Close to official'), now === 'closest', to('closest')],
        [L('Selon le texte', 'By the text'), now === 'text', to('text')]
      ],
      '.wide'
    ),
    part(Why, { key: 'why', at: {} }),
    noteBelow()
  )
}
