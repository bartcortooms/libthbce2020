// The open houses in words: their names, what they are, the menu that goes from one to another, and the note that
// answers when one is taken off the list or found again.
import { h, el, fill } from './dom.ts'
import { L, n } from './i18n.ts'
import { state, go, draw, show, remove, putBack, startAgain, onScreen, openHouses } from './store.ts'
import { changesBetween } from './changes.ts'
import { declare, defaults, houses, siteOfDeclaration } from './model.ts'
import { cityOf } from './weather.ts'
import { describedBy } from './own.ts'
import { assumedWords } from './own-form.ts'
import { placeOf as placeOfHouse } from './options.ts'
import { studySize } from './rsee.ts'
import { phone, toHeadline } from './screen.ts'
import type { House, Inputs, Site } from './types.ts'

/** The visitor changed nothing yet: the first house is still that of the page. */
export const untouched = ({ inputs, before, from }: House) =>
  !before && !from && !changesBetween(defaults, inputs).length
export const nameOf = (house: House) =>
  house.origin === 'described'
    ? L('Ma maison', 'My house')
    : house.origin !== 'own'
      ? house.name
      : untouched(house)
        ? L('La maison d’exemple', 'The example house')
        : L('L’exemple modifié', 'The changed example')
/** The way back to a house, named after it. */
export const backTo = (house: House) =>
  house.origin !== 'own'
    ? L('Revenir à ', 'Back to ') + nameOf(house)
    : untouched(house)
      ? L('Revenir à l’exemple', 'Back to the example')
      : L('Revenir à l’exemple modifié', 'Back to the changed example')

export const placeOf = (inputs: Inputs) => {
  const site = siteOfDeclaration(declare(inputs)) as Site
  return 'zone ' + (site.climateZone ?? site.zone)
}
/** Where a described house stands, and how large it is. */
export const describedAs = (inputs: Inputs) =>
  placeOfHouse(inputs) + ', ' + n(describedBy(inputs).answers.area, 0) + ' m² · ' + assumedWords(inputs)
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
          ? describedAs(inputs)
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
  toHeadline()
}
/** The menu of the open houses, beside the headline once something was opened. */
export function housesMenu() {
  const list = openHouses(),
    now = onScreen()
  if (list.length < 2) return null
  const shut = () => {
    menu.open = false
  }
  const menu: HTMLDetailsElement = h(
    'details.pop.houses',
    { open: el('verdict').querySelector<HTMLDetailsElement>('.houses')?.open },
    h(
      'summary',
      {
        'data-key': 'houses',
        'aria-label': L('Maisons ouvertes : ', 'Open houses: ') + nameOf(list.find(({ id }) => id === now.id)!)
      },
      h('b', nameOf(list.find(({ id }) => id === now.id)!)),
      // Beside the picture the list of settings says it. On a phone that list is closed.
      phone() && state.inputs.example === 'mine' ? h('small', assumedWords(state.inputs)) : null
    ),
    h(
      'div.readings',
      h('b.lead', L('Maisons ouvertes', 'Open houses')),
      h(
        'ul',
        list.map(house =>
          h(
            'li',
            h(
              'button',
              {
                type: 'button',
                'data-key': 'house-' + house.id,
                'aria-pressed': String(house.id === now.id),
                onclick: () => {
                  shut()
                  reach(house.id)
                }
              },
              h('b', nameOf(house)),
              h('small', natureOf(house))
            ),
            house.origin === 'own'
              ? null
              : h(
                  'button.x',
                  {
                    type: 'button',
                    'aria-label': L('Retirer ', 'Remove ') + nameOf(house),
                    title: L('Retirer de la liste', 'Remove from the list'),
                    onclick: () => {
                      shut()
                      remove(house.id)
                      setTimeout(() => el('toast').querySelector('button')?.focus())
                    }
                  },
                  '✕'
                )
          )
        )
      ),
      h(
        'button.link',
        {
          type: 'button',
          onclick: () => {
            shut()
            go({ sheet: 'open' })
          }
        },
        L('Ouvrir un autre fichier…', 'Open another file…')
      )
    )
  )
  return h(
    'div.openLine',
    menu,
    now.origin === 'own' ? null : h('button.link', { type: 'button', onclick: () => reach(0) }, backTo(list[0]))
  )
}

/** A note in the corner, over the page: it moves nothing, and it stays until something else happens. */
export function renderToast() {
  const { told } = state,
    root = el('toast')
  root.hidden = !told
  if (!told) return root.replaceChildren()
  const action = (text: string, act: () => void) =>
    h(
      'button.link',
      {
        type: 'button',
        onclick: () => {
          act()
          toHeadline()
        }
      },
      text
    )
  fill(
    root,
    told.what === 'removed'
      ? [
          h('span', h('b', nameOf(told.house)), L(' retirée de la liste.', ' removed from the list.')),
          action(L('Annuler', 'Undo'), putBack)
        ]
      : [
          h(
            'span',
            state.houses.length > 1
              ? L('Page rechargée : vos maisons ont été retrouvées.', 'Page reloaded: your houses were found again.')
              : L('Page rechargée : votre maison a été retrouvée.', 'Page reloaded: your house was found again.')
          ),
          action(L('Repartir de l’exemple', 'Start again from the example'), () => {
            // The link would open again on the next reload.
            history.replaceState(null, '', location.pathname + location.search)
            startAgain()
          })
        ],
    h(
      'button.x',
      {
        type: 'button',
        'aria-label': L('Fermer ce message', 'Close this message'),
        onclick: () => {
          state.told = undefined
          draw()
        }
      },
      '✕'
    )
  )
}
