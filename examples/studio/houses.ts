// The houses in words: their names, what they are, the list of them, and the notes in the corner when one was removed, found
// again or cannot be kept.
import { example, isExample } from './example-house.ts'
import { el } from './dom.ts'
import { useEffect, useRef, useState } from 'preact/hooks'
import { h, part, show as put } from './live.ts'
import { cross } from './controls.ts'
import type { Child } from './dom.ts'
import { L, n } from './i18n.ts'
import {
  state,
  go,
  draw,
  freshExample,
  hush,
  show,
  putBack,
  onScreen,
  openHouses,
  removeHouse,
  rename
} from './store.ts'
import { changesBetween } from './changes.ts'
import { declare, defaults, houses, siteOfDeclaration } from './model.ts'
import { cityOf } from './weather.ts'
import { describedBy } from './own.ts'
import { assumedWords, describeNew, isEstimate, openMine } from './own-form.ts'
import { placeOf as placeOfHouse } from './options.ts'
import { studySize } from './rsee.ts'
import { plot, portrait } from './portrait.ts'
import { phone, toHeadline } from './screen.ts'
import type { House, Inputs, Site } from './types.ts'

/** The visitor changed nothing yet: the first house is still that of the page. */
export const untouched = ({ inputs, before, from }: House) =>
  !before && !from && !changesBetween(example, inputs).length
export const nameOf = (house: House) =>
  house.given
    ? house.given
    : house.origin === 'described'
      ? L('Votre maison', 'Your house') + ((house.nth ?? 1) > 1 ? ' ' + house.nth : '')
      : house.origin !== 'own'
        ? house.name
        : !isExample(house.inputs)
          ? L('Un exemple d’avant', 'An earlier example')
          : untouched(house)
            ? L('La maison d’exemple', 'The example house')
            : L('L’exemple modifié', 'The changed example')
/** The way back to a house, named after it. */
export const backTo = (house: House) =>
  house.given
    ? L(`Revenir à « ${house.given} »`, `Back to “${house.given}”`)
    : house.origin === 'described' && (house.nth ?? 1) < 2
      ? L('Revenir à votre maison', 'Back to your house')
      : house.origin === 'link'
        ? L('Revenir à la maison du lien', 'Back to the house of the link')
        : house.origin !== 'own'
          ? L('Revenir à ', 'Back to ') + nameOf(house)
          : untouched(house)
            ? L('Revenir à l’exemple', 'Back to the example')
            : L('Revenir à l’exemple modifié', 'Back to the changed example')

export const placeOf = (inputs: Inputs) => {
  const site = siteOfDeclaration(declare(inputs)) as Site
  return 'zone ' + (site.climateZone ?? site.zone)
}
/** Where a described house stands, and how large it is. */
export const measureOf = (inputs: Inputs) =>
  placeOfHouse(inputs) + ', ' + n(describedBy(inputs).answers.area, 0) + ' m²'
/** What a house is, in a few words. */
export function natureOf({ inputs, before, from, study }: House) {
  const start = before?.inputs ?? from?.inputs,
    count = start ? changesBetween(start, inputs).length : 0
  const what =
    study?.json === inputs.json
      ? L('Étude RE2020 · enveloppe, ', 'RE2020 study · envelope, ') + studySize(study)
      : inputs.example === 'custom'
        ? L('Déclaration, ', 'Declaration, ') + placeOf(inputs)
        : inputs.example === 'mine'
          ? measureOf(inputs) + (isEstimate(inputs) ? ' · ' + assumedWords(inputs) : '')
          : houses().find(([id]) => id === inputs.example)![1] + L(' à ', ' in ') + cityOf(inputs.zone)
  return (
    what +
    (count ? ' · ' + count + L(' changement', ' change') + (count > 1 ? 's' : '') : '') +
    (inputs.climate === 'csv' ? L(' · vos années météo', ' · your weather years') : '')
  )
}

const plainName = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
/** The start of a file name. It says which house, and never repeats the name of a client's file. */
export function fileNameOf({ inputs, study, given }: House) {
  // A name that the visitor gave is theirs to put on a file.
  if (given && plainName(given)) return 'atelier-' + plainName(given)
  const zone = placeOf(inputs).replace('zone ', '')
  if (study)
    return (
      L('atelier-etude-', 'atelier-study-') +
      studySize(study)
        .replace(/\D*m².*/, 'm2')
        .replace(/[^\dm]/g, '') +
      '-' +
      zone
    )
  if (inputs.example === 'custom') return L('atelier-declaration-', 'atelier-declaration-') + zone
  return [
    'atelier',
    isExample(inputs) ? L('exemple', 'example') : plainName(houses().find(([id]) => id === inputs.example)![1]),
    plainName(cityOf(inputs.zone))
  ].join('-')
}

const reach = (id: number) => {
  show(id)
  go({ describing: false, sheet: '' })
  toHeadline()
}
/** The visitor has no house here yet. */
export const alone = () => openHouses().length < 2
/** The two ways to a house of the visitor, for a phone, whose bar has room for one button. */
export const entrySheet = (): Child => [
  way(
    L('Vous avez un projet, ou une maison', 'You have a project, or a house'),
    L(
      'Donnez ses mesures et ce que vous en savez. L’Atelier suppose le reste, et le dit.',
      'Give its measurements and what you know of it. The Atelier assumes the rest, and says so.'
    ),
    h('button.primary', { type: 'button', 'data-key': 'entry', onclick: describeNew }, L('La décrire', 'Describe it'))
  ),
  way(
    L('Vous avez son étude RE2020', 'You have its RE2020 study'),
    L('Ouvrez le fichier RSEE, en .xml.', 'Open the RSEE file, in .xml.'),
    h(
      'button.second',
      { type: 'button', 'data-key': 'own-file', onclick: () => go({ sheet: 'open' }) },
      L('Ouvrir son étude', 'Open its study')
    )
  )
]
const way = (title: string, words: string, button: Child) =>
  h('div.way', h('div.wayText', h('h3', title), h('p', words)), h('div.wayButtons', button))
/** The name of a house beside its drawing, where a few letters fit. */
const shortName = (house: House) =>
  house.given
    ? house.given
    : house.origin === 'own'
      ? L('L’exemple', 'The example')
      : house.origin === 'link'
        ? L('Maison du lien', 'House of the link')
        : nameOf(house)
/** What tells it from the other: what was changed, or its place and size. */
function shortNature({ inputs, before, from, study }: House) {
  if (study?.json === inputs.json) return L('étude RE2020', 'RE2020 study')
  if (inputs.example === 'custom') return L('déclaration', 'declaration')
  if (isExample(inputs))
    return changesBetween(example, inputs).length ? L('modifié', 'changed') : L('à ', 'in ') + cityOf(inputs.zone)
  if (inputs.example === 'mine') return n(describedBy(inputs).answers.area, 0) + ' m²'
  return changesBetween(before?.inputs ?? from?.inputs ?? defaults, inputs).length
    ? L('modifié', 'changed')
    : L('à ', 'in ') + cityOf(inputs.zone)
}
/** The box for a new name, in the place of the old one. Enter or leaving it takes the name, Escape leaves it as it was. */
const Naming = ({ house, done }: { house: House; done: () => void }) => {
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => box.current?.select(), [])
  return h(
    'form.naming',
    {
      onsubmit: (event: Event) => {
        event.preventDefault()
        rename(house.id, box.current?.value ?? '')
        done()
      }
    },
    h('input#house-name', {
      ref: box,
      type: 'text',
      maxlength: 60,
      autocomplete: 'off',
      'aria-label': L('Le nom de cette maison', 'The name of this house'),
      placeholder: nameOf({ ...house, given: undefined }),
      value: house.given ?? nameOf(house),
      onkeydown: (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        done()
      }
    }),
    h('button.second', { type: 'submit', 'data-key': 'house-named' }, L('Renommer', 'Rename'))
  )
}
const pencil = () =>
  h(
    'svg',
    { viewBox: '0 0 16 16', width: 15, height: 15, 'aria-hidden': 'true' },
    h('path', { d: 'M3 13l.7-3L11 2.7l2.3 2.3L6 12.3z M9.5 4.2l2.3 2.3' })
  )
const tool = (key: string, words: string, house: House, then: () => void, sign: Child) =>
  h(
    'button.close',
    {
      type: 'button',
      'data-key': key,
      'aria-label': words + L(' : ', ': ') + nameOf(house),
      title: words,
      onclick: then
    },
    sign
  )
/** The list, built when it is open: every house has its drawing. */
const HouseList = ({ close }: { close: () => void }) => {
  const [naming, name] = useState<number>(),
    here = onScreen().id,
    all = openHouses(),
    first = all.find(({ id }) => !id)!,
    own = all.filter(({ id }) => id).sort((a, b) => (b.used ?? 0) - (a.used ?? 0)),
    act = (then: () => void) => () => {
      close()
      then()
    },
    small = (key: string, words: string, then: () => void) =>
      h('button.link', { type: 'button', 'data-key': key, onclick: then }, words),
    /** What can be done with the house on screen stands under it. */
    acts = (house: House) =>
      house.id && house.id === naming
        ? part(Naming, { house, done: () => name(undefined) })
        : house.id === here && state.inputs.example === 'mine' && !state.describing
          ? h(
              'div.houseMore',
              small(
                'own',
                isExample(state.inputs)
                  ? L('Changer son plan', 'Change its plan')
                  : L('Modifier la description', 'Edit the description'),
                act(openMine)
              )
            )
          : null,
    /** A new name, or off the list: at the end of the row of every house of the visitor. */
    tools = (house: House) =>
      house.id
        ? h(
            'span.houseTools',
            tool(
              house.id === here ? 'house-rename' : 'rename-' + house.id,
              L('Renommer', 'Rename'),
              house,
              () => name(house.id),
              pencil()
            ),
            tool(
              'remove-' + house.id,
              L('Retirer de la liste', 'Remove from the list'),
              house,
              () => removeHouse(house.id),
              '✕'
            )
          )
        : null,
    row = (house: House) =>
      h(
        'li',
        { key: String(house.id), class: house.id === here ? 'on' : '' },
        h(
          'button.houseItem',
          {
            type: 'button',
            'data-key': 'house-' + (house.id || 'example'),
            'aria-current': house.id === here ? 'true' : undefined,
            onclick: act(() => (house.id === here ? undefined : reach(house.id)))
          },
          portrait(house.inputs),
          h(
            'span',
            h('b', nameOf(house)),
            h('small', house.inputs.example === 'mine' ? measureOf(house.inputs) : natureOf(house))
          )
        ),
        tools(house),
        acts(house),
        house.id || untouched(house)
          ? null
          : h(
              'div.houseMore',
              small(
                'example-again',
                L('Reprendre du début', 'Start it again'),
                act(() => {
                  freshExample()
                  toHeadline()
                })
              )
            )
      )
  return h(
    'div.menu.houseList',
    h('ul', { 'aria-label': L('L’exemple', 'The example') }, row(first)),
    own.length ? h('h3#own-houses', L('Vos maisons', 'Your houses')) : null,
    own.length ? h('ul.ownHouses', { 'aria-labelledby': 'own-houses' }, own.map(row)) : null,
    h(
      'div.houseNew',
      h(
        'button.item',
        { type: 'button', 'data-key': 'entry', onclick: act(describeNew) },
        h(
          'b',
          own.length
            ? L('Décrire une autre maison', 'Describe another house')
            : L('Décrire votre maison', 'Describe your house')
        ),
        h('small', L('Ses mesures, et ce que vous en savez', 'Its measurements, and what you know of it'))
      ),
      h(
        'button.item',
        { type: 'button', 'data-key': 'own-file', onclick: act(() => go({ sheet: 'open' })) },
        h('b', L('Ouvrir un fichier', 'Open a file')),
        h('small', L('Une étude RE2020, une maison enregistrée ou un plan', 'An RE2020 study, a saved house or a plan'))
      )
    ),
    own.length
      ? h(
          'p.planNote',
          L(
            'La liste reste dans ce navigateur, sur cet appareil. Rien n’est envoyé.',
            'The list stays in this browser, on this device. Nothing is sent.'
          )
        )
      : null
  )
}
/** The house on screen, which opens the list of all of them. */
const HouseMenu = () => {
  const [open, turn] = useState(false),
    box = useRef<HTMLDetailsElement>(null),
    house = openHouses().find(({ id }) => id === state.house)!
  return h(
    'details.pop.menuBox.houseActs',
    { ref: box, ontoggle: (event: Event) => turn((event.currentTarget as HTMLDetailsElement).open) },
    h(
      'summary',
      { 'data-key': 'houses', title: nameOf(house) + L(' : ', ': ') + natureOf(house) },
      portrait(house.inputs),
      h(
        'span',
        h('span.unseen', L('La maison : ', 'The house: ')),
        h('b', shortName(house)),
        h('small', shortNature(house))
      )
    ),
    open
      ? part(HouseList, {
          close() {
            box.current?.removeAttribute('open')
          }
        })
      : null
  )
}
/**
 * Which house the page is about, over all that is said of it. It opens the list. Until the visitor has a house of their own,
 * the place for it is beside it.
 */
export const houseSwitch = () =>
  h(
    'div.houses',
    { role: 'group', 'aria-label': L('La maison', 'The house') },
    part(HouseMenu, { key: 'houses' }),
    alone()
      ? h(
          'button',
          {
            type: 'button',
            'data-key': 'describe',
            // The two ways to it need more room than the head of a phone.
            onclick: () => (phone() ? go({ sheet: 'own' }) : describeNew())
          },
          plot(),
          h('span', h('b', L('Votre maison', 'Your house')), h('small', L('à décrire', 'to describe')))
        )
      : null
  )

/** Notes in the corner, over the page: they move nothing. */
export function renderToast() {
  const root = el('toast'),
    notes = [toldNote(), unkeptNote()].filter(note => note !== null)
  root.hidden = !notes.length
  put(root, notes)
}
const note = (words: Child, close: () => void, act?: [words: string, act: () => void]) =>
  h(
    'div.toastNote',
    h('span', words),
    act ? h('button.link', { type: 'button', onclick: act[1] }, act[0]) : null,
    cross(
      () => {
        close()
        draw()
      },
      undefined,
      L('Fermer ce message', 'Close this message')
    )
  )
/** What was removed, with the way back, or that a reload found the houses again. It stays until something else happens. */
function toldNote() {
  const { told } = state
  if (!told) return null
  if (told.what === 'restored')
    return note(
      state.house
        ? L('Page rechargée : votre maison a été retrouvée.', 'Page reloaded: your house was found again.')
        : L('Page rechargée : vos changements ont été retrouvés.', 'Page reloaded: your changes were found again.'),
      hush
    )
  const { house } = told
  return note(
    house.id
      ? [L('Retirée de la liste : ', 'Removed from the list: '), h('b', nameOf(house)), '.']
      : L('L’exemple est repris du début, sans vos changements.', 'The example starts again, without your changes.'),
    hush,
    [
      L('Annuler', 'Undo'),
      () => {
        putBack()
        if (told.shown) toHeadline()
      }
    ]
  )
}
/** Closed by the visitor for this much. More to lose is said again. */
let heard: typeof state.unkept = ''
/** The browser keeps nothing, or not all: a reload would lose it, so the page says so and offers the file. */
function unkeptNote() {
  const { unkept } = state
  if (!unkept) heard = ''
  if (!unkept || unkept === heard) return null
  return note(
    L(
      'Votre navigateur ne peut rien garder ici : si la page se recharge ou se ferme, votre maison est perdue. Enregistrez-la dans un fichier.',
      'Your browser cannot keep anything here: if the page reloads or closes, your house is lost. Save it to a file.'
    ),
    () => (heard = unkept),
    [L('Enregistrer', 'Save'), () => go({ sheet: 'save' })]
  )
}
