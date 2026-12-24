// The two houses in words: their names, what they are, the menu that leads from one to the other and to one's own, and the
// notes in the corner when one was replaced, found again or cannot be kept.
import { h, el } from './dom.ts'
import type { Child } from './dom.ts'
import { L, n } from './i18n.ts'
import { state, go, draw, hush, show, putBack, onScreen, openHouses } from './store.ts'
import { changesBetween } from './changes.ts'
import { declare, defaults, houses, siteOfDeclaration } from './model.ts'
import { cityOf } from './weather.ts'
import { describedBy } from './own.ts'
import { assumedWords, describeNew, openMine } from './own-form.ts'
import { placeOf as placeOfHouse } from './options.ts'
import { studySize } from './rsee.ts'
import { phone, toHeadline } from './screen.ts'
import type { House, Inputs, Site } from './types.ts'

/** The visitor changed nothing yet: the first house is still that of the page. */
export const untouched = ({ inputs, before, from }: House) =>
  !before && !from && !changesBetween(defaults, inputs).length
export const nameOf = (house: House) =>
  house.origin === 'described'
    ? L('Votre maison', 'Your house')
    : house.origin !== 'own'
      ? house.name
      : untouched(house)
        ? L('La maison d’exemple', 'The example house')
        : L('L’exemple modifié', 'The changed example')
/** The way back to a house, named after it. */
export const backTo = (house: House) =>
  house.origin === 'described'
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
          ? measureOf(inputs) + ' · ' + assumedWords(inputs)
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
export function fileNameOf({ inputs, study }: House) {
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
    plainName(houses().find(([id]) => id === inputs.example)![1]),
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
export const entrySheet = (): { body: Child[] } => ({
  body: [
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
})
const way = (title: string, words: string, button: Child) =>
  h('div.way', h('div.wayText', h('h3', title), h('p', words)), h('div.wayButtons', button))
const item = (key: string, name: Child, words: Child, act: () => void, on?: boolean) =>
  h(
    'button.item',
    {
      type: 'button',
      'data-key': key,
      'aria-current': on ? 'true' : undefined,
      onclick: () => {
        el('verdict').querySelector('.houses')?.removeAttribute('open')
        act()
      }
    },
    h('b', name),
    words ? h('small', words) : null
  )
/** The house before the last one that was opened, for whoever wants it back. */
function tookPlace() {
  const { told } = state,
    left = told?.what === 'replaced' ? told.houses[0] : undefined
  return left
    ? item(
        'take-back',
        left.id
          ? L('Reprendre celle d’avant', 'Take back the previous one')
          : L('Reprendre l’exemple modifié', 'Take back the changed example'),
        natureOf(left),
        () => {
          putBack()
          toHeadline()
        }
      )
    : null
}
/**
 * Which house the page is about, over all that is said of it. The one place to go to the other house, to describe one or
 * to open its study: the settings under it are only those of this house.
 */
export function houseMenu() {
  const mine = !alone(),
    here = onScreen(),
    { example } = state.inputs
  return [
    h(
      'details.pop.houses',
      { open: el('verdict').querySelector<HTMLDetailsElement>('.houses')?.open },
      h('summary', { 'data-key': 'houses' }, nameOf(openHouses().find(({ id }) => id === here.id)!)),
      h(
        'div.menu',
        // The house of the visitor first: it is what they came for.
        openHouses()
          .toReversed()
          .map(house => [
            item(
              'house-' + (house.id ? 'mine' : 'example'),
              nameOf(house),
              natureOf(house),
              () => (house.id === state.house ? undefined : reach(house.id)),
              house.id === state.house
            ),
            house.id === state.house && example === 'mine' && !state.describing
              ? item('own', L('Modifier la description', 'Edit the description'), null, openMine)
              : null
          ]),
        h('hr'),
        item(
          'entry',
          mine
            ? L('Décrire une autre maison', 'Describe another house')
            : L('Décrire votre maison', 'Describe your house'),
          mine
            ? L('Elle prend la place de la vôtre', 'It takes the place of yours')
            : L('Ses mesures, et ce que vous en savez', 'Its measurements, and what you know of it'),
          describeNew
        ),
        item(
          'own-file',
          L('Ouvrir une étude RE2020', 'Open an RE2020 study'),
          L('Le fichier RSEE, en .xml', 'The RSEE file, in .xml'),
          () => go({ sheet: 'open' })
        ),
        tookPlace()
      )
    ),
    // The example is where one starts. The step from it to one's own house stays in sight.
    mine || phone()
      ? null
      : h(
          'button.second.toMine',
          { type: 'button', 'data-key': 'describe', onclick: describeNew },
          L('Décrire la vôtre', 'Describe yours')
        )
  ]
}

/** Notes in the corner, over the page: they move nothing. */
export function renderToast() {
  const root = el('toast'),
    notes = [toldNote(), unkeptNote()].filter(note => note !== null)
  root.hidden = !notes.length
  root.replaceChildren(...notes)
}
const note = (words: Child, close: () => void, act?: [words: string, act: () => void]) =>
  h(
    'div.toastNote',
    h('span', words),
    act ? h('button.link', { type: 'button', onclick: act[1] }, act[0]) : null,
    h(
      'button.x',
      {
        type: 'button',
        'aria-label': L('Fermer ce message', 'Close this message'),
        onclick: () => {
          close()
          draw()
        }
      },
      '✕'
    )
  )
/** What was replaced, with the way back, or that a reload found the houses again. It stays until something else happens. */
function toldNote() {
  const { told } = state
  if (!told || (told.what === 'replaced' && told.quiet)) return null
  if (told.what === 'restored')
    return note(
      state.houses.length > 1
        ? L(
            'Page rechargée : votre maison et l’exemple ont été retrouvés.',
            'Page reloaded: your house and the example were found again.'
          )
        : L('Page rechargée : vos changements ont été retrouvés.', 'Page reloaded: your changes were found again.'),
      hush
    )
  const [house] = told.houses
  return note(
    house.id
      ? [
          L('Votre maison d’avant (', 'Your previous house ('),
          natureOf(house),
          L(') a été remplacée.', ') was replaced.')
        ]
      : L('L’exemple, avec vos changements, a été remplacé.', 'The example, with your changes, was replaced.'),
    hush,
    [
      L('Annuler', 'Undo'),
      () => {
        putBack()
        toHeadline()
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
    unkept === 'all'
      ? L(
          'Votre navigateur ne peut rien garder ici : si la page se recharge ou se ferme, votre maison est perdue. Enregistrez-la dans un fichier.',
          'Your browser cannot keep anything here: if the page reloads or closes, your house is lost. Save it to a file.'
        )
      : L(
          'Il n’y a plus de place pour garder la maison remplacée : si la page se recharge, elle est perdue. Reprenez-la et enregistrez-la si vous y tenez.',
          'There is no room left to keep the replaced house: if the page reloads, it is lost. Take it back and save it if you need it.'
        ),
    () => (heard = unkept),
    unkept === 'all' ? [L('Enregistrer', 'Save'), () => go({ sheet: 'save' })] : undefined
  )
}
