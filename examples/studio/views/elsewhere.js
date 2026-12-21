// Chapter 5. The same house in another place and in the climates to come.
import { h, el } from '../dom.js'
import { L, n } from '../i18n.js'
import { state, change, want, runOf, failureOf } from '../store.js'
import { zones, climates, cityOf, stationOf, figuresOf } from '../weather.js'
import { climateNames } from '../climates.js'
import { indicators, shownKeys, figure } from '../indicators.js'
import { heading, row, note, move, pair, gaugeOf, against } from '../parts.js'
import { effect } from '../effect.js'

let asked = false
const at = future => ({ ...state.inputs, future })
export function search(force = false) {
  if (force) asked = true
  if (asked && !state.busy && state.run && state.inputs.climate === 'open') want(climates.map(at), 'climates')
}

export function chapter() {
  const { run, inputs } = state, custom = inputs.example === 'custom', head = heading(L('Chapitre 5', 'Chapter 5'), L('Ailleurs, et dans trente ans', 'Elsewhere, and in thirty years'))
  if (inputs.climate === 'csv') return row([head, h('p', L('Ce calcul utilise vos fichiers météo. Pour essayer d’autres lieux et les climats futurs, revenez aux années fournies dans « Ouvrir · Enregistrer ».', 'This calculation uses your weather files. To try other places and future climates, go back to the bundled years under “Open · Save”.'))])
  const meta = indicators(), names = climateNames(), keys = shownKeys(run), today = runOf(at('now'))
  const places = custom ? null : h('div.places', { role: 'group', 'aria-label': L('Lieu', 'Place') }, zones.map(zone => h('button', { type: 'button', 'aria-pressed': String(zone === inputs.zone), 'data-focus': 'place-' + zone, title: L('zone ', 'zone ') + zone, onclick: () => change({ zone }, 'place') },
    cityOf(zone), zone === state.start.zone && zone !== inputs.zone ? h('small', L('départ', 'start')) : null)))
  const table = h('table.climates', h('thead', h('tr', h('th', custom ? L('Climat', 'Climate') : cityOf(inputs.zone)), keys.map(key => h('th', meta[key].name, h('small', meta[key].short + ' · ' + meta[key].unit))), h('th'))),
    h('tbody', climates.map(future => {
      const here = future === inputs.future, result = runOf(at(future)), [name, when] = names[future].split(' · ')
      return h('tr', { 'data-current': String(here) }, h('th', { scope: 'row' }, name, h('small', when)), keys.map(key => {
        const item = result && figure(result, key), both = future === 'now' ? undefined : pair(today, result, key)
        return h('td', { 'data-name': meta[key].short }, item ? [h('div.big', h('b', { 'data-tone': item.over ? 'over' : undefined }, n(item.value, meta[key].digits)), both ? move(both.delta, meta[key].digits) : null), gaugeOf(item),
          against(item)] : failureOf(at(future)) ? '–' : '…')
      }), h('td.acts', here ? h('small', L('climat du document', 'climate of the document')) : h('button.link', { type: 'button', 'data-focus': 'climate-' + future, 'aria-label': L('Lire le document avec ce climat : ', 'Read the document with this climate: ') + name, onclick: () => change({ future }, 'place') }, L('lire ainsi', 'read it so'))))
    })))
  const figures = custom ? undefined : figuresOf(inputs.zone, inputs.future)
  return row([head,
    h('p', custom ? L('La même maison, dans le climat d’aujourd’hui et dans trois climats futurs.', 'The same house, in today’s climate and in three future ones.') : L('La même maison, posée ailleurs, n’est plus la même pour la RE2020 : la météo change, et les plafonds aussi. Choisissez un lieu.', 'The same house, set elsewhere, is no longer the same for RE2020: the weather changes, and so do the ceilings. Choose a place.')),
    places, state.last?.place === 'place' ? effect() : null, h('section.figure', h('h3', L('Aujourd’hui, puis avec le réchauffement', 'Today, then with warming')), table,
      h('p.small', L('Les écarts se lisent depuis le climat d’aujourd’hui au même endroit. ', 'Differences are read from today’s climate in the same place. '), figures ? L(`Climat du document : moyenne ${n(figures.meanC, 1)} °C, maximum ${n(figures.heatwaveMaxC, 1)} °C pendant la canicule, station ${stationOf(inputs.zone).station}.`, `Climate of the document: mean ${n(figures.meanC, 1)} °C, peak ${n(figures.heatwaveMaxC, 1)} °C in the heatwave, ${stationOf(inputs.zone).station} station.`) : ''))],
  [note(L('Les plafonds restent ceux d’aujourd’hui', 'The ceilings remain today’s'), L('Un [[tracc|climat futur]] montre à quel point une maison y est sensible. Ce n’est jamais un résultat de conformité.', 'A [[tracc|future climate]] shows how sensitive a house is to it. It is never a compliance result.')),
    note(L('Lisez la tendance', 'Read the trend'), L('Les années futures viennent d’un seul modèle de climat et les marches entre niveaux sont inégales : +2 °C peut donner un été pire que +2,7 °C.', 'The future years come from a single climate model and the steps between levels are uneven: +2 °C can give a worse summer than +2.7 °C.'))])
}
export function watch() {
  new IntersectionObserver(items => { if (items.some(item => item.isIntersecting) && !asked) search(true) }, { rootMargin: '100px' }).observe(el('elsewhere'))
}
