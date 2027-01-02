// What is on screen when it is not the house itself: a variant with its changes, what can be done with it, and the same
// for a study, which has no variants but can be looked at under another climate.
import { isOffices } from './house-kind.ts'
import { buildingWords } from './offices.ts'
import { h } from './live.ts'
import { L } from './i18n.ts'
import { beforeAfter } from './before-after.ts'
import {
  allChanges,
  change,
  changes,
  fromHere,
  giveBack,
  restart,
  state,
  takeBack,
  undoAll,
  canVary,
  yearBefore
} from './store.ts'
import { phone, toHeadline } from './screen.ts'
import {
  canStandAlone,
  duplicate,
  houseItself,
  isFull,
  isOfExample,
  makeItMine,
  makeItTheHouse,
  removeVariant,
  setApart,
  variantHere
} from './variant-acts.ts'
import { changesBetween } from './changes.ts'
import { menu } from './controls.ts'
import { part } from './live.ts'
import { useState } from 'preact/hooks'
import { Naming } from './variant-name.ts'
import { titleOf } from './variants.ts'
import type { Change } from './changes.ts'
import type { Child } from './dom.ts'

const button = (words: string, act: () => void, key: string, title?: string) =>
  h('button.link', { type: 'button', 'data-key': key, onclick: act, title }, words)
const item = (made: Change, undo: ((made: Change) => void) | undefined, more: Child = null) => {
  const { key, label, text, detail } = made
  return h(
    'li',
    { key, title: [label, text, detail].filter(Boolean).join(' · ') },
    h('span', h('b', label), ' ', text),
    more,
    undo
      ? h(
          'button',
          {
            type: 'button',
            'aria-label': L('Annuler : ', 'Undo: ') + label,
            title: L('Annuler ce changement', 'Undo this change'),
            'data-key': 'undo-' + key,
            onclick: () => undo(made)
          },
          '✕'
        )
      : null
  )
}
/** The variant on screen: its name, what it changes, and what can become of it. */
const VariantBox = ({ name }: { name: string }) => {
  const [naming, rename] = useState(false),
    variant = variantHere()!,
    { id } = variant,
    house = houseItself(),
    offices = isOffices(house.inputs),
    gone = state.broken !== undefined,
    list = changesBetween(house.inputs, gone ? brokenInputs() : state.inputs),
    remove = () => removeVariant(id, L('Variante retirée : ', 'Variant removed: ') + name + '.')
  return h(
    'section.changes.variantBox',
    { 'aria-label': L('La variante à l’écran', 'The variant on screen') },
    naming
      ? part(Naming, { id, name, given: variant.given, done: () => rename(false) })
      : h(
          'div.variantHead',
          h('h2', { title: name }, name),
          menu('variant-more', 'more', h('span', { 'aria-label': L('Autres actions', 'More actions') }, '⋯'), [
            { key: 'variant-rename', name: L('Renommer', 'Rename'), act: () => rename(true) },
            ...(isFull() || gone
              ? []
              : [
                  {
                    key: 'variant-again',
                    name: L('Dupliquer', 'Duplicate'),
                    act: () => duplicate(id, L('Copie de ', 'Copy of ') + name)
                  }
                ]),
            { key: 'variant-remove', name: L('Retirer la variante', 'Remove the variant'), act: remove }
          ])
        ),
    list.length
      ? h(
          'ul',
          { 'aria-label': L('Ce qu’elle change', 'What it changes') },
          list.map(made =>
            item(
              made,
              gone ? undefined : takeBack,
              !gone && list.length > 1 && canStandAlone(made.key)
                ? h(
                    'button.link.apart',
                    {
                      type: 'button',
                      'data-key': 'apart-' + made.key,
                      title: L('En faire une variante séparée', 'Make it a separate variant'),
                      'aria-label': L('À part : ', 'On its own: ') + made.label,
                      onclick: () => setApart(made.key)
                    },
                    L('à part', 'on its own')
                  )
                : null
            )
          )
        )
      : gone
        ? null
        : h('p', L('Rien n’a encore changé. Choisissez un réglage.', 'Nothing has changed yet. Choose a setting.')),
    list.length && !gone
      ? h(
          'div.changeActs',
          isOfExample()
            ? h(
                'button.second',
                {
                  type: 'button',
                  'data-key': 'make-mine',
                  title: L(
                    'Une copie à vous. L’exemple reste ce qu’il est.',
                    'A copy of your own. The example stays what it is.'
                  ),
                  onclick: () => {
                    makeItMine()
                    toHeadline()
                  }
                },
                L('En faire ma maison', 'Make it my house')
              )
            : h(
                'button.second',
                {
                  type: 'button',
                  'data-key': 'update-house',
                  title: offices
                    ? L(
                        'Les bureaux deviennent ainsi. Leurs autres variantes suivent.',
                        'The offices become like this. Their other variants follow.'
                      )
                    : L(
                        'La maison devient ainsi. Ses autres variantes suivent.',
                        'The house becomes like this. Its other variants follow.'
                      ),
                  onclick: () =>
                    makeItTheHouse(
                      (offices
                        ? L('Les bureaux ont maintenant : ', 'The offices now have: ')
                        : L('La maison a maintenant : ', 'The house now has: ')) +
                        name +
                        '.'
                    )
                },
                offices
                  ? L('Appliquer aux bureaux', 'Apply to the offices')
                  : L('Appliquer à la maison', 'Apply to the house')
              )
        )
      : null
  )
}
/** Over the settings. With one of them open there is room for the name only: its choices come first. */
export function variantBox() {
  const here = state.describing ? undefined : variantHere()
  if (!here) return null
  const name = here.given ?? titleOf(houseItself().inputs, state.broken === undefined ? state.inputs : brokenInputs())
  return state.panel
    ? h('p.inVariant', L('Dans la variante ', 'In the variant '), h('b', { title: name }, name))
    : part(VariantBox, { key: 'variant-' + here.id, name })
}
/** What a variant wants of the house, also where the two do not go together any more. */
const brokenInputs = () => ({ ...houseItself().inputs, ...variantHere()!.set })
/** Beside the picture of a study: what was changed about it. A cross takes it back. */
export function changeList() {
  if (canVary()) return variantBox()
  const list = allChanges()
  if (!list.length) return null
  return h(
    'section.changes',
    h(
      'ul',
      { 'aria-label': L('Vos changements', 'Your changes') },
      list.map(made => item(made, takeBack))
    ),
    h('div.changeActs', button(L('Revenir au départ', 'Back to the start'), restart, 'restart'))
  )
}
/** The same on a phone. */
export function changeBar() {
  const list = canVary() ? [] : changes()
  if (!list.length || state.trial) return null
  return h(
    'section.changes',
    beforeAfter(),
    h(
      'ul',
      { 'aria-label': L('Vos changements', 'Your changes') },
      list.map(made => item(made, ({ back }) => (state.trial ? giveBack() : change(back))))
    ),
    h(
      'div.changeActs',
      list.length > 1 ? button(L('Tout annuler', 'Undo all'), undoAll, 'undo-all') : null,
      yearBefore() !== state.run && !state.busy
        ? button(
            L('Repartir d’ici', 'Start from here'),
            fromHere,
            'from-here',
            L(
              `Les prochains écarts se mesureront depuis ${buildingWords(state.inputs).this}.`,
              `The next differences will be measured from ${buildingWords(state.inputs).this}.`
            )
          )
        : null
    )
  )
}
/** The same over the picture of a phone. */
export function changeOver() {
  if (canVary() || !phone()) return null
  const inside = changeBar() ?? (state.trial && beforeAfter())
  return inside && h('div.changeOver', inside)
}
