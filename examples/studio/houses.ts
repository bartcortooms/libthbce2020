// The houses in words: their names, what they are, the list of them, and the notes in the corner when one was removed, found
// again or cannot be kept.
import { holdsNoHomes } from './offices.ts'
import { isHouse } from './home-words.ts'
import { example, isExample } from './example-house.ts'
import { el } from './dom.ts'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { h, part, show as put } from './live.ts'
import { cross, fold } from './controls.ts'
import type { Child } from './dom.ts'
import { L, n } from './i18n.ts'
import {
  adopt,
  forgetRemoved,
  freshExample,
  show,
  putBack,
  onScreen,
  openHouses,
  removeHouse,
  rename
} from './house-list.ts'
import { redo, undo, wordsOf } from './history.ts'
import { state, go, draw, hush, lookAgain } from './store.ts'
import { changesBetween } from './changes.ts'
import { declare, houses, siteOfDeclaration } from './model.ts'
import { cityOf } from './weather.ts'
import { describedBy } from './own.ts'
import { assumedWords, describeNew, isEstimate, openMine } from './own-form.ts'
import { placeOf as placeOfHouse } from './options.ts'
import { studySize } from './rsee.ts'
import { plot, portrait } from './portrait.ts'
import { phone, toHeadline } from './screen.ts'
import { firstOffices } from './model.ts'
import { isDeclaration, isDescribed, isOffices } from './house-kind.ts'
import { itself } from './variants.ts'
import type { House, Inputs, Site } from './types.ts'

/** The visitor changed nothing yet: the first house is still that of the page. */
export const untouched = ({ inputs, start, variants }: House) =>
  !start && !variants?.length && !changesBetween(example, inputs).length
/** How the page calls a house: in the list, beside its drawing, where a few letters fit, and on the way back to it. */
function called(house: House): Record<'name' | 'short' | 'back', string> {
  const { given, origin, nth = 1 } = house,
    as = (name: string, short = name, back = L('Revenir à ', 'Back to ') + name) => ({ name, short, back })
  if (given) return as(given, given, L(`Revenir à « ${given} »`, `Back to “${given}”`))
  if (origin === 'described') {
    const name = L('Votre maison', 'Your house')
    return nth > 1 ? as(name + ' ' + nth) : as(name, name, L('Revenir à votre maison', 'Back to your house'))
  }
  if (origin === 'offices')
    return as(
      L('Bureaux d’exemple', 'Example offices'),
      L('Les bureaux', 'The offices'),
      L('Revenir aux bureaux', 'Back to the offices')
    )
  if (origin === 'link' && isOffices(house.inputs))
    return as(
      house.name,
      L('Bureaux du lien', 'Offices of the link'),
      L('Revenir aux bureaux du lien', 'Back to the offices of the link')
    )
  if (origin === 'link')
    return as(
      house.name,
      L('Maison du lien', 'House of the link'),
      L('Revenir à la maison du lien', 'Back to the house of the link')
    )
  if (origin !== 'own') return as(house.name)
  const short = L('L’exemple', 'The example'),
    // What is tried on it is in its variants.
    fresh = !changesBetween(example, itself(house).inputs).length,
    back = fresh
      ? L('Revenir à l’exemple', 'Back to the example')
      : L('Revenir à l’exemple modifié', 'Back to the changed example')
  if (!isExample(house.inputs)) return as(L('Un exemple d’avant', 'An earlier example'), short, back)
  return as(
    fresh ? L('La maison d’exemple', 'The example house') : L('L’exemple modifié', 'The changed example'),
    short,
    back
  )
}
export const nameOf = (house: House) => called(house).name
/** The way back to a house, named after it. */
export const backTo = (house: House) => called(house).back

export const placeOf = (inputs: Inputs) => {
  const site = siteOfDeclaration(declare(inputs)) as Site
  return 'zone ' + (site.climateZone ?? site.zone)
}
/** Where a described house stands, and how large it is. */
export const measureOf = (inputs: Inputs) =>
  placeOfHouse(inputs) + ', ' + n(describedBy(inputs).answers.area, 0) + ' m²'
/** Where described offices stand, and how large they are. */
const officesIn = (inputs: Inputs) => cityOf(inputs.zone) + ', ' + n(inputs.officeSize, 0) + ' m²'
const countOf = ({ length }: readonly unknown[]) => length + L(' variante', ' variant') + (length > 1 ? 's' : '')
/** What a house is, in a few words. */
export function natureOf(house: House) {
  const { study, start, variants } = house,
    { inputs } = itself(house),
    count = study && start ? changesBetween(start.inputs, house.inputs).length : 0
  const what =
    study?.json === inputs.json
      ? L('Étude RE2020, ', 'RE2020 study, ') + studySize(study)
      : isDeclaration(inputs)
        ? L('Déclaration, ', 'Declaration, ') + placeOf(inputs)
        : isDescribed(inputs)
          ? measureOf(inputs) + (isEstimate(inputs) ? ' · ' + assumedWords(inputs) : '')
          : isOffices(inputs)
            ? (house.origin === 'offices' && !house.given ? '' : L('Bureaux, ', 'Offices, ')) + officesIn(inputs)
            : houses().find(([id]) => id === inputs.example)![1] + L(' à ', ' in ') + cityOf(inputs.zone)
  return (
    what +
    (count ? ' · ' + count + L(' changement', ' change') + (count > 1 ? 's' : '') : '') +
    (variants?.length ? ' · ' + countOf(variants) : '') +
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
      // The first area, where a building has several uses.
      /\d[\d.,\s]*(?=\s*m²)/.exec(studySize(study))![0].replace(/\D/g, '') +
      'm2-' +
      zone
    )
  if (isDeclaration(inputs)) return L('atelier-declaration-', 'atelier-declaration-') + zone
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
export const alone = () => openHouses().filter(({ inputs }) => !isOffices(inputs)).length < 2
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
/** What tells it from the other: its variants, or its place or size. */
function shortNature(house: House) {
  const { study, variants } = house,
    { inputs } = itself(house)
  if (study?.json === inputs.json) return L('étude RE2020', 'RE2020 study')
  if (variants?.length) return countOf(variants)
  if (isDeclaration(inputs)) return L('déclaration', 'declaration')
  if (isOffices(inputs)) return officesIn(inputs)
  if (isDescribed(inputs) && !isExample(inputs)) return n(describedBy(inputs).answers.area, 0) + ' m²'
  return L('à ', 'in ') + cityOf(inputs.zone)
}
const placeAndSize = (house: House) => {
  const { inputs } = itself(house),
    { variants } = house
  return isDescribed(inputs) ? measureOf(inputs) + (variants?.length ? ' · ' + countOf(variants) : '') : natureOf(house)
}
/** The browser does not keep it, and it is in no file. */
const isUnsafe = ({ id }: House) => state.unsafe.includes(id)
const isBlock = (house: House) => !isHouse(declare(house.inputs))
const notKept = (house: House) => L(isBlock(house) ? 'non gardé' : 'non gardée', 'not kept')
/** The box for a new name, in the place of the old one. Enter or the button takes the name, Escape leaves it as it was. */
const Naming = ({ house, done }: { house: House; done: () => void }) => {
  const box = useRef<HTMLInputElement>(null),
    // The page is drawn again while it calculates: what is being typed stays.
    [typed, type] = useState(house.given ?? nameOf(house))
  // At once: a letter typed before the old name is selected would be replaced by the next one.
  useLayoutEffect(() => box.current?.select(), [])
  return h(
    'form.naming',
    {
      onsubmit: (event: Event) => {
        event.preventDefault()
        rename(house.id, typed)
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
      value: typed,
      oninput: event => type(event.target.value),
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
/** Whether the list is found again tomorrow. It is only said where it is so. */
function keptWords(blocks: boolean) {
  const e = blocks ? '' : 'e'
  if (state.unkept === 'all')
    return L(
      'Votre navigateur ne garde rien ici. Enregistrez dans un fichier ce que vous voulez retrouver.',
      'Your browser keeps nothing here. Save to a file what you want to find again.'
    )
  if (state.unkept)
    return L(
      `Ce navigateur n’a plus de place : ce qui est « non gardé${e} » disparaît avec cet onglet.`,
      'This browser has no room left: what is “not kept” goes with this tab.'
    )
  return L(
    `Gardé${e} dans ce navigateur, qui peut l’effacer après un temps sans visite. Un fichier enregistré l${blocks ? 'e' : 'a'} garde. Rien n’est envoyé.`,
    'Kept in this browser, which can erase it after a time without a visit. A saved file keeps it. Nothing is sent.'
  )
}
/** Taken off the list by mistake, or missed later: from here it comes back as it was. */
const Removed = ({ close }: { close: () => void }) =>
  fold(
    'removed',
    L(`Retirées récemment (${state.removed.length})`, `Recently removed (${state.removed.length})`),
    () => [
      h(
        'ul.removedHouses',
        state.removed.map(({ house }) =>
          h(
            'li',
            { key: String(house.id) },
            h('span', h('b', nameOf(house)), h('small', placeAndSize(house))),
            h(
              'button.link',
              {
                type: 'button',
                'data-key': 'back-' + house.id,
                'aria-label': L('Remettre : ', 'Put back: ') + nameOf(house),
                onclick: () => {
                  close()
                  putBack(house.id)
                  toHeadline()
                }
              },
              L('Remettre', 'Put back')
            )
          )
        )
      ),
      h(
        'p.keptHere',
        state.unkept ? null : L('Elles restent 30 jours. ', 'They stay for 30 days. '),
        h(
          'button.link',
          { type: 'button', 'data-key': 'forget-removed', onclick: forgetRemoved },
          L('Les effacer maintenant', 'Erase them now')
        )
      )
    ]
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
        : house.id === here && isDescribed(state.inputs) && !state.describing
          ? h(
              'div.houseMore',
              small(
                'own',
                isExample(state.inputs)
                  ? L('Essayer un autre plan', 'Try another plan')
                  : L('Corriger la maison', 'Correct the house'),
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
          portrait(itself(house).inputs),
          h(
            'span',
            h('b', nameOf(house)),
            h('small', placeAndSize(house), isUnsafe(house) ? h('span.unkept', ' · ' + notKept(house)) : null)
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
  const blocks = own.some(isBlock)
  return h(
    'div.menu.houseList',
    h('ul', { 'aria-label': L('L’exemple', 'The example') }, row(first)),
    own.length
      ? h('h3#own-houses', blocks ? L('Vos bâtiments', 'Your buildings') : L('Vos maisons', 'Your houses'))
      : null,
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
    state.removed.length ? part(Removed, { key: 'removed', close }) : null,
    own.length ? h('p.keptHere', { class: state.unkept ? 'unkept' : '' }, keptWords(blocks)) : null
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
      portrait(itself(house).inputs),
      h(
        'span',
        h('span.unseen', L('À l’écran : ', 'On screen: ')),
        h('b', called(house).short),
        isUnsafe(house) ? h('small.unkept', notKept(house)) : h('small', shortNature(house))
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
/** The last house of a use, or the first one of it: each use has its own, and keeps what was changed in it. */
function toUse(offices: boolean) {
  if (isOffices(state.inputs) === offices) return
  const [last] = openHouses()
    .filter(({ inputs }) => isOffices(inputs) === offices)
    .toSorted((a, b) => (b.used ?? 0) - (a.used ?? 0))
  if (last) show(last.id)
  else adopt({ origin: 'offices', name: '', content: '', inputs: firstOffices, files: {} })
}
/** What is being judged, over which one it is. A file says itself what it is. */
export const buildingSwitch = () =>
  isDeclaration(state.inputs) || state.describing
    ? null
    : h(
        'div.ofUse',
        phone() ? null : h('span', L('Bâtiment', 'Building')),
        h(
          'div.seg',
          { role: 'group', 'aria-label': L('Bâtiment', 'Building') },
          [L('Maison', 'House'), L('Bureaux', 'Offices')].map((name, i) =>
            h(
              'button',
              {
                type: 'button',
                'data-key': i ? 'building-offices' : 'building-house',
                'aria-pressed': String(isOffices(state.inputs) === Boolean(i)),
                onclick: () => toUse(Boolean(i))
              },
              name
            )
          )
        )
      )
/**
 * Which house the page is about, over all that is said of it. It opens the list. Until the visitor has a house of their own,
 * the place for it is beside it.
 */
export const houseSwitch = () =>
  h(
    'div.houses',
    { role: 'group', 'aria-label': L('Ce qui est affiché', 'What is on screen') },
    part(HouseMenu, { key: 'houses' }),
    alone() && !isOffices(state.inputs)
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
      : null,
    // The one place where the house itself changes.
    isDescribed(state.inputs) && !isExample(state.inputs) && !state.describing
      ? h(
          'button.link.correct',
          { type: 'button', 'data-key': 'correct', onclick: openMine },
          L('Corriger la maison', 'Correct the house')
        )
      : null
  )

/** Notes in the corner, over the page: they move nothing. Their place is always there, so that a screen reader hears them. */
export function renderToast() {
  put(
    el('toast'),
    [toldNote(), unkeptNote(), unloadedNote()].filter(note => note !== null)
  )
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
/** What was done, with the way back, or that a reload found the houses again. It stays until something else happens. */
function toldNote() {
  const { told } = state
  if (!told) return null
  const back: [string, () => void] = [
    L('Annuler', 'Undo'),
    () => {
      const shown = state.house
      undo()
      if (state.house !== shown) toHeadline()
    }
  ]
  switch (told.what) {
    case 'restored':
      return note(
        state.house
          ? holdsNoHomes(state.inputs)
            ? L('Page rechargée : votre bâtiment a été retrouvé.', 'Page reloaded: your building was found again.')
            : L('Page rechargée : votre maison a été retrouvée.', 'Page reloaded: your house was found again.')
          : L('Page rechargée : vos changements ont été retrouvés.', 'Page reloaded: your changes were found again.'),
        hush
      )
    case 'varied':
      return note(told.words, hush, back)
    case 'elsewhere':
      return note(
        L('Cette maison vient de changer dans un autre onglet : ', 'This house was just changed in another tab: ') +
          wordsOf(told.step!) +
          '.',
        hush,
        [L('Reprendre la version d’avant', 'Take back the version before'), undo]
      )
    case 'taken':
      return note(
        L(
          'Cette maison a été retirée de la liste dans un autre onglet. Elle reste ici tant que vous la regardez.',
          'This house was removed from the list in another tab. It stays here for as long as you look at it.'
        ),
        hush
      )
    case 'full':
      return note(
        L(
          'Cette maison a déjà 30 variantes. Retirez-en une pour en essayer une autre.',
          'This house has 30 variants already. Remove one to try another.'
        ),
        hush
      )
    case 'undone':
      return note(L('Annulé : ', 'Undone: ') + wordsOf(told.step!) + '.', hush, [L('Rétablir', 'Redo'), redo])
    case 'redone':
      return note(L('Rétabli : ', 'Redone: ') + wordsOf(told.step!) + '.', hush, back)
    case 'removed':
      return note(
        told.house.id
          ? [L('Retirée de la liste : ', 'Removed from the list: '), h('b', nameOf(told.house)), '.']
          : L(
              'L’exemple est repris du début, sans vos changements.',
              'The example starts again, without your changes.'
            ),
        hush,
        back
      )
  }
}
/** Figures beside the choices are missing, because their weather did not come. Of the house itself the picture says so. */
function unloadedNote() {
  const { unloaded } = state
  if (!unloaded || state.error) return null
  return note(
    unloaded.words,
    () => (state.unloaded = undefined),
    unloaded.gone
      ? [L('Recharger la page', 'Reload the page'), () => location.reload()]
      : [L('Réessayer', 'Try again'), lookAgain]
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
    unkept === 'all'
      ? holdsNoHomes(state.inputs)
        ? L(
            'Votre navigateur ne peut rien garder ici : si la page se recharge ou se ferme, votre bâtiment est perdu. Enregistrez-le dans un fichier.',
            'Your browser cannot keep anything here: if the page reloads or closes, your building is lost. Save it to a file.'
          )
        : L(
            'Votre navigateur ne peut rien garder ici : si la page se recharge ou se ferme, votre maison est perdue. Enregistrez-la dans un fichier.',
            'Your browser cannot keep anything here: if the page reloads or closes, your house is lost. Save it to a file.'
          )
      : L(
          'Votre navigateur n’a plus de place : ce que vous avez changé est perdu si vous fermez cet onglet. Enregistrez-le dans un fichier.',
          'Your browser has no room left: what you changed is lost if you close this tab. Save it to a file.'
        ),
    () => (heard = unkept),
    [L('Enregistrer', 'Save'), () => go({ sheet: 'save' })]
  )
}
