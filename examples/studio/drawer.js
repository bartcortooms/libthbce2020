// The glossary, the note on where the results come from, and the definition beside a dotted word.
import { h, el, fill, clamp } from './dom.js'
import { L, n, longDate } from './i18n.js'
import { state } from './store.js'
import { define, termKeys } from './glossary.js'
import { stationOf, figuresOf } from './weather.js'
import { climateNames } from './climates.js'

let redraw
/** A native modal dialog keeps the keyboard inside it, closes on Escape and gives the focus back. */
function open(title, content) {
  hideTerm()
  const root = el('drawer')
  redraw = () => fill(root, h('header', h('h2', title()), h('button.ghost', { type: 'button', onclick: () => root.close() }, L('Fermer', 'Close'))), content())
  redraw()
  root.onclick = event => { if (event.target === root) root.close() }
  // Escape first closes a definition opened inside the dialog.
  root.oncancel = event => { if (closeTerm()) event.preventDefault() }
  if (!root.open) root.showModal()
}
export function refreshDrawer() { if (el('drawer').open) redraw?.() }

export const openOrigin = () => open(() => L('Origine des résultats et limites', 'Where the results come from, and limits'), evidence)
export function openGlossary(key) {
  open(() => L('Glossaire', 'Glossary'), () => [h('p', L('Les mots de la RE2020, dans l’ordre où on les rencontre.', 'The words of RE2020, in the order you meet them.')),
    h('dl', termKeys.map(term => { const entry = define(term); return [h('dt', { id: 'term-' + term, class: term === key ? 'here' : undefined }, entry.title), h('dd', entry.body)] }))])
  if (key) el('term-' + key)?.scrollIntoView({ block: 'center' })
}

function evidence() {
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

// A dotted word opens its definition beside it, without leaving the page.
let pop
function hideTerm() {
  pop?.remove()
  pop = undefined
}
function showTerm(anchor, key) {
  const again = pop?.anchor === anchor
  hideTerm()
  const entry = define(key)
  if (again || !entry) return
  pop = h('div.defPop', { role: 'status' }, h('strong', entry.title), h('p', entry.body),
    h('button.link', { type: 'button', onclick: () => openGlossary(key) }, L('Tout le glossaire', 'Whole glossary')))
  pop.anchor = anchor
  // An open dialog sits above everything else in the page, so its definitions live inside it.
  ;(anchor.closest('dialog') ?? document.body).append(pop)
  const box = anchor.getBoundingClientRect(), size = pop.getBoundingClientRect()
  const below = box.bottom + 8 + size.height < innerHeight || box.top < size.height + 16
  pop.style.left = clamp(box.left, 12, Math.max(12, innerWidth - size.width - 12)) + 'px'
  pop.style.top = (below ? box.bottom + 8 : box.top - size.height - 8) + 'px'
}
document.addEventListener('click', event => {
  const term = event.target.closest?.('.term[data-term]')
  if (term) showTerm(term, term.dataset.term)
  else if (pop && !pop.contains(event.target)) hideTerm()
})
document.addEventListener('scroll', event => { if (pop && !pop.contains(event.target)) hideTerm() }, { capture: true, passive: true })
/** Close the definition if one is open, and say whether there was one. */
export function closeTerm() {
  const { anchor } = pop ?? {}
  hideTerm()
  anchor?.focus?.()
  return Boolean(anchor)
}
