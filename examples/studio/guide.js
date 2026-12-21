// The opening card and the note on where the results come from.
import { h, el } from './dom.js'
import { L, n, longDate } from './i18n.js'
import { distancesToMaxima } from '../../dist/index.js'
import { state, setInputs, pin } from './store.js'
import { changesBetween, houseSentence, caveats } from './changes.js'
import { defaults } from './model.js'
import { stationOf, figuresOf } from './weather.js'
import { climateShort, climateNames } from './climates.js'

/** True while the visitor looks at the untouched teaching house. */
export const pristine = () => !state.lesson && !state.reference && Object.keys(defaults).every(key => state.inputs[key] === defaults[key])

/** The settings that differ from the starting house. Empty during a trial, which reports its own change. */
export function changes() {
  const before = state.reference?.inputs
  return before && !state.lesson ? changesBetween(before, state.inputs) : []
}

/**
 * The headline of the page: the verdict in one sentence, the house it is about, what the reader has changed
 * since the starting house, and the two ways to act.
 */
export function intro(levers, experiments) {
  const root = el('welcome')
  if (!state.run) return root.replaceChildren()
  const first = pristine()
  document.body.dataset.intro = String(first)
  const maxima = distancesToMaxima(state.run.report)
  const judged = ['bbio', 'dh', 'cep', ...(state.level > 1 ? ['cepNr'] : [])].map(key => maxima[key]).filter(Boolean)
  const over = judged.filter(item => item.above).length, count = judged.length
  const future = state.run.inputs.climate === 'csv' ? '' : climateShort()[state.run.inputs.future]
  const verdict = !count ? L('Cette enveloppe n’a pas de plafond à respecter sans date de permis.', 'This shell has no ceiling to respect without a permit date.')
    : over === 0 ? (count === 1 ? L('Cette maison respecte son plafond RE2020.', 'This house respects its RE2020 ceiling.') : L(`Cette maison respecte ses ${count} plafonds RE2020.`, `This house respects all ${count} RE2020 ceilings.`))
      : count === 1 ? L('Cette maison dépasse son plafond RE2020.', 'This house exceeds its RE2020 ceiling.')
        : over === count ? L(`Cette maison dépasse ses ${count} plafonds RE2020.`, `This house exceeds all ${count} RE2020 ceilings.`)
          : L(`Cette maison dépasse ${over} de ses ${count} plafonds RE2020.`, `This house exceeds ${over} of its ${count} RE2020 ceilings.`)
  const title = future && count ? L('Avec le ' + future + ', ' + verdict[0].toLowerCase() + verdict.slice(1), 'With the ' + future + ', ' + verdict[0].toLowerCase() + verdict.slice(1)) : verdict
  // The sentence follows the controls, so it is already true while the new year is being calculated.
  const about = h('p.about', h('b', L('Maison d’exemple : ', 'Example house: ')), houseSentence(state.inputs, state.inputs.example === 'shell'))
  const list = changes()
  const comparing = state.reference && state.reference !== state.run && !state.lesson
  const ledger = list.length || comparing ? h('div.ledger',
    h('h2', list.length ? L('Vos changements', 'Your changes') : L('Aucun changement depuis la maison de départ', 'No change since the starting house')),
    list.length ? h('ul', list.map(item => h('li', h('span', h('b', item.label + L(' : ', ': ')), item.text, item.detail ? h('small', ' · ' + item.detail) : null),
      h('button', { type: 'button', title: L('Annuler ce changement', 'Undo this change'), 'aria-label': L('Annuler : ', 'Undo: ') + item.label, onclick: () => setInputs(item.back) }, '✕')))) : null,
    h('p.ledgerNote', list.length ? L('Les écarts affichés sous chaque chiffre se mesurent depuis la maison de départ. ', 'The differences under each figure are measured from the starting house. ') : null,
      list.length > 1 ? h('button.link', { type: 'button', onclick: () => setInputs({ ...state.reference.inputs }) }, L('Tout annuler', 'Undo all')) : null,
      list.length > 1 ? ' · ' : null,
      list.length ? h('button.link', { type: 'button', title: L('Les prochains écarts se mesureront depuis la maison actuelle.', 'The next differences will be measured from the current house.'), onclick: () => { if (!state.busy) pin() } },
        L('Repartir de la maison actuelle', 'Start again from the current house')) : null),
    comparing ? caveats(state.reference, state.run).map(note => h('p.ledgerNote', note)) : null) : null
  root.replaceChildren(h('section.intro', { 'data-tone': !count ? 'plain' : over ? 'over' : 'good' },
    h('div.introMain', h('h1', title), about),
    h('div.introActs',
      h('button.primary', { type: 'button', onclick: levers }, L('Que changer ?', 'What to change?')),
      h('button.ghost', { type: 'button', onclick: experiments }, L('Faire une expérience', 'Run an experiment'))),
    ledger))
}

export function evidence() {
  const future = state.run?.inputs.future ?? 'now'
  const report = state.run?.report
  const local = state.run?.inputs.climate === 'csv'
  const station = local ? undefined : stationOf(report?.climate.location.zone)
  const detail = h('div.evidence',
    h('p', L('Les valeurs servent à étudier les calculs. Des écarts subsistent, en particulier pour le confort d’été. Aucun des 27 dossiers de marchés publics n’a encore été reproduit de bout en bout.', 'Use these results to study the calculation. Known differences remain, particularly for summer comfort. None of the 27 public tender cases has yet been reproduced end to end.')),
    h('h3', L('Météo du résultat', 'Weather behind these results')))
  if (!report) return detail
  const { location, sources } = report.climate
  detail.append(h('p', location.zone + ' · ' + n(location.altitude, 0) + ' m'),
    h('p', local ? L('Fichiers locaux. Leur origine et leur zone restent à vérifier.', 'Local files. Check their source and region yourself.')
      : station ? L(`Année type de la station ${station.station}, mois retenus : ${station.months.join(', ')}. Année de confort d’été : la même, avec ${station.heatwaveHours} heures de la canicule relevée à partir du ${longDate(station.heatwaveFrom)}. Ce ne sont pas les fichiers réglementaires.`,
        `Typical year of the ${station.station} station, months taken from: ${station.months.join(', ')}. Summer-comfort year: the same, with ${station.heatwaveHours} hours of the heatwave recorded from ${station.heatwaveFrom.slice(0, 10)}. These are not the regulatory files.`) : ''),
    station ? h('p', station.attribution) : null)
  if (station && future !== 'now') {
    const figures = figuresOf(report.climate.location.zone, future)
    detail.lastChild.previousSibling.textContent = L(`${climateNames()[future]}. Fichiers prospectifs « Données climatiques prospectives pour le bâtiment » de l’ADEME, Météo-France, le CSTB et la DHUP (Licence Ouverte 2.0), station ${station.station} : année type (moyenne ${n(figures.meanC, 1)} °C, maximum ${n(figures.maxC, 1)} °C) et année avec canicule (maximum ${n(figures.heatwaveMaxC, 1)} °C). Un seul modèle climatique ; certaines canicules atteignent des températures peu vraisemblables. Colonnes converties, eau froide et position du soleil recalculées. Non réglementaires.`,
      `${climateNames()[future]}. Prospective files “Données climatiques prospectives pour le bâtiment” by ADEME, Météo-France, CSTB and DHUP (Licence Ouverte 2.0), ${station.station} station: typical year (mean ${n(figures.meanC, 1)} °C, peak ${n(figures.maxC, 1)} °C) and year with a heatwave (peak ${n(figures.heatwaveMaxC, 1)} °C). A single climate model; some heatwaves reach temperatures that are hard to believe. Columns converted, cold water and sun position recomputed. Not regulatory.`)
    detail.lastChild.textContent = L('Données ADEME, Météo-France, CSTB, DHUP (Licence Ouverte 2.0). Données modifiées. Pas un calcul réglementaire RE2020.', 'Data ADEME, Météo-France, CSTB, DHUP (Licence Ouverte 2.0). Data modified. Not a regulatory RE2020 calculation.')
  }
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
