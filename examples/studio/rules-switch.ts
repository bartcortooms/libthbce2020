// The choice between the two calculations, under the three figures that follow it. What it changes in this house opens over the page.
// On a phone it stands under the picture, which has the first screen.
import { useState } from 'preact/hooks'
import { h, part, show } from './live.ts'
import { el } from './dom.ts'
import { L } from './i18n.ts'
import { segment } from './picture-words.ts'
import { figureOf, otherAssumption, rulesFor } from './other-assumption.ts'
import { rules } from './rules.ts'
import { phone } from './screen.ts'
import { partShown } from './study-parts.ts'
import { setRules, shown, state } from './store.ts'
import { prepare } from './compile.ts'
import { bioclimaticDeclaration, declaration, siteOf, teachingClimate } from '../../dist/index.js'
import type { Ruled } from './other-assumption.ts'
import type { Run } from './types.ts'

const lists = new WeakMap<object, Ruled>()
/** The house on screen as a list of its surfaces and machines, which says what a rule applies to. */
function ruledOf({ house, shell }: Run): Ruled {
  const known = lists.get(house)
  if (known) return known
  const study = prepare(house, teachingClimate(siteOf(house))),
    made: Ruled = shell
      ? { building: bioclimaticDeclaration(study).building, installations: [] }
      : (({ building, installation }) => ({ building, installations: [installation] }))(declaration(study))
  lists.set(house, made)
  return made
}
/** From 2 July on the cooling season is open by both rules. A home that stays cool until then has the same season by both, or nearly. */
const coolsEarly = ({ report }: Run) => report.months.slice(0, 6).some(({ bbio }) => (bbio?.coolingKWh ?? 0) > 0)
function inside() {
  const run = shown(),
    { fig } = state
  if (!run) return null
  let list: readonly string[]
  try {
    list = rulesFor(fig, { ...ruledOf(run.whole ?? run), coolsEarly: coolsEarly(run.whole ?? run) })
  } catch {
    // Without its list the figures still say what the choice changes.
    list = []
  }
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
    part(Why, { key: 'why', at: {} })
  )
}
