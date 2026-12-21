import { h, el } from './dom.js'
import { L, n } from './i18n.js'
import { distancesToMaxima } from '../../dist/index.js'
import { state, setView, selectHour, peak, on } from './store.js'
import { defaults } from './model.js'

let step = -1
let welcome = true
try {
  welcome = localStorage.getItem('studio.start') !== 'workspace'
} catch { /* The guide also works without persistent storage. */ }

function leave() {
  step = -1
  welcome = false
  try { localStorage.setItem('studio.start', 'workspace') } catch { /* Private browsing. */ }
  el('welcome').replaceChildren()
}

const tour = () => [
  ['house', L('D’où viennent les pertes ?', 'Where does heat escape?'),
    L('Sélectionnez une paroi sur la maison. Les pertes dépendent de sa surface et de son isolation. Repérez aussi la part du renouvellement d’air.', 'Select a surface on the house. Losses depend on its area and insulation. Look for the share due to air renewal, too.')],
  ['year', L('Choisissez une heure froide', 'Pick a cold hour'),
    L('Choisissez le besoin de chauffage puis cliquez dans une zone colorée. La date en bas suit votre choix.', 'Select heating need and pick a coloured cell. The clock below follows your selection.')],
  ['hour', L('Suivez le trajet de la chaleur', 'Follow the heat'),
    L('À cette heure, comparez les températures de l’air, des surfaces et de la masse. Avancez de quelques heures pour observer l’inertie.', 'Compare air, surface and mass temperatures at this hour. Step forward a few hours to see the effect of stored heat.')],
  ['balance', L('Retrouvez les points Bbio', 'Where do Bbio points come from?'),
    L('Sur l’année, le chauffage, le froid et l’éclairage ont des poids différents. Cliquez sur la valeur Bbio pour déplier le calcul.', 'Annual heating, cooling and lighting carry different weights. Click the Bbio value to explore the calculation.')],
  ['summer', L('Observez la surchauffe', 'Explore overheating'),
    L('Le calcul Th-D utilise une autre météo et coupe le refroidissement actif. Suivez le dépassement de la limite pendant les heures occupées.', 'Th-D uses a different weather year with active cooling switched off. Follow the temperature excess during occupied hours.')],
  ['energy', L('Du besoin à la consommation', 'From demand to consumption'),
    L('Comparez la chaleur fournie aux pièces avec l’énergie achetée. Essayez ensuite une expérience pour changer les équipements.', 'Compare heat delivered to the rooms with purchased energy. Then try an experiment to change the equipment.')]
]
const button = (text, click, style = 'ghost') => h('button.' + style, { type: 'button', onclick: click }, text)

export function showStart() {
  welcome = true
  step = -1
  el('stage').scrollTop = 0
  el('welcome').scrollIntoView({ block: 'nearest' })
}

on('inputs', leave)
on('reference', leave)

export function guide(experiments, levers) {
  const root = el('welcome')
  if (!welcome || state.lesson) return root.replaceChildren()
  const stops = tour().filter(([view]) => !state.run?.shell || !['summer', 'energy'].includes(view))
  const go = index => {
    if (index >= stops.length) return leave()
    step = index
    if (stops[index][0] === 'year') {
      const hour = peak('bbio', 'heating')
      if (hour !== undefined) selectHour(hour)
    }
    setView(stops[index][0])
  }
  if (step < 0 && state.view !== 'house') return root.replaceChildren()
  if (step >= 0 && stops[step]?.[0] !== state.view) return leave()
  const actions = h('div.startActions')
  const box = h('aside.startGuide')
  if (step < 0) {
    const over = state.run ? Object.values(distancesToMaxima(state.run.report)).some(item => item?.above) : false
    const untouched = Object.keys(defaults).every(key => state.inputs[key] === defaults[key])
    box.append(h('div', h('strong', untouched && over ? L('Une maison d’étude, volontairement imparfaite', 'A teaching house, imperfect on purpose') : L('Par où commencer ?', 'Where to start?')),
      untouched && over ? h('p', L('Cette maison de 76 m² est chauffée par des panneaux électriques et calculée avec une météo inventée, qui comporte une canicule. Elle dépasse les plafonds de la RE2020 : c’est le point de départ. Voyez d’où viennent ces chiffres, puis cherchez ce qui la rapproche des plafonds.',
        'This 76 m² house is heated by electric panels and calculated with invented weather that includes a heatwave. It exceeds the RE2020 ceilings: that is the starting point. See where the figures come from, then look for what brings it closer to the ceilings.')) : null))
    actions.append(button(L('Suivre la visite', 'Take the tour'), () => go(0), 'primary'),
      button(L('Que changer ?', 'What to change?'), levers),
      button(L('Explorer librement', 'Explore freely'), leave, 'link'))
  } else {
    const [, title, description] = stops[step]
    box.append(h('div', h('strong', (step + 1) + ' / ' + stops.length + ' · ' + title), h('p', description)))
    if (step) actions.append(button('← ' + L('Retour', 'Back'), () => go(step - 1)))
    actions.append(step + 1 === stops.length
      ? button(L('Expériences', 'Experiments'), () => { leave(); experiments() }, 'primary')
      : button(L('Suite', 'Next') + ' →', () => go(step + 1), 'primary'),
    button(L('Quitter', 'Exit'), leave, 'link'))
  }
  box.append(actions)
  root.replaceChildren(box)
}

export function evidence() {
  const report = state.run?.report
  const local = report?.climate.kind === 'provided'
  const detail = h('div.evidence',
    h('p', L('Les valeurs servent à étudier les calculs. Des écarts subsistent, en particulier pour le confort d’été. Aucun des 27 dossiers de marchés publics n’a encore été reproduit de bout en bout.', 'Use these results to study the calculation. Known differences remain, particularly for summer comfort. None of the 27 public tender cases has yet been reproduced end to end.')),
    h('h3', L('Météo du résultat', 'Weather behind these results')))
  if (!report) return detail
  const { location, sources } = report.climate
  detail.append(h('p', location.zone + ' · ' + n(location.altitude, 0) + ' m'),
    h('p', local ? L('Fichiers locaux. Leur origine et leur zone restent à vérifier.', 'Local files. Check their source and region yourself.')
      : L('Années inventées avec une vague de chaleur. La zone du bâtiment ne sélectionne pas une station météo.', 'Invented years with a heatwave. The building zone does not select a weather station.')))
  for (const [mode, source] of [['Th-BC', sources.thBC], ['Th-D', sources.thD]]) {
    if (source) detail.append(h('p', h('strong', mode + ' · '), source.id,
      source.csvSha256 ? h('code', 'SHA-256 ' + source.csvSha256) : null))
  }
  detail.append(h('h3', L('Méthode et hypothèses', 'Method and assumptions')),
    h('p', 'libthbce2020 ' + report.version + (report.cep?.detail?.edition?.id ? ' · Cep ' + report.cep.detail.edition.id : '')))
  for (const basis of ['CALLER_ASSUMPTION', 'SOURCE_DECLARATION']) {
    const rows = report.assumptions.filter(item => item.basis === basis)
    if (rows.length) detail.append(h('details', h('summary', (basis === 'CALLER_ASSUMPTION' ? L('Hypothèses', 'Assumptions') : L('Déclarations', 'Declarations')) + ' · ' + rows.length),
      rows.map(row => h('p', h('code', row.inputPath), row.description))))
  }
  return detail
}
