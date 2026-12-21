// The annexes: one hour, the year, the origin of the results, the glossary. Each is folded until it is opened.
import { h } from '../dom.js'
import { L, n, longDate } from '../i18n.js'
import { state } from '../store.js'
import { annexes, opened } from '../sections.js'
import { stationOf, figuresOf } from '../weather.js'
import { climateNames } from '../climates.js'
import { define, termKeys } from '../glossary.js'
import { fold } from '../parts.js'
import * as hour from './hour.js'
import * as year from './year.js'

const repository = 'https://github.com/bartcortooms/libthbce2020/blob/main/docs/'
const paper = (file, text) => h('a', { href: repository + file, target: '_blank', rel: 'noopener' }, text)

function origin() {
  const { report, inputs } = state.run, { location, sources } = report.climate
  const local = inputs.climate === 'csv', zone = location.zone, station = local ? undefined : stationOf(zone), figures = station && inputs.future !== 'now' ? figuresOf(zone, inputs.future) : undefined
  const list = basis => {
    const rows = report.assumptions.filter(item => item.basis === basis)
    return rows.length ? fold('origin-' + basis, basis === 'CALLER_ASSUMPTION' ? L('Les hypothèses de la page', 'The assumptions of the page') : L('Les valeurs déclarées', 'The declared values'), String(rows.length) + L(' · textes de la déclaration, en anglais', ' · texts of the declaration'), () => h('dl.declared', rows.map(row => [h('dt', row.inputPath), h('dd', row.description)]))) : null
  }
  return [
    h('h3', L('Ce que valent ces chiffres', 'What these figures are worth')),
    h('p', L('Ils servent à comprendre un calcul, pas à justifier un projet. Le moteur suit la méthode publiée, mais il n’est pas le moteur officiel et n’a pas été validé par l’administration.', 'They serve to understand a calculation, not to support a project. The engine follows the published method, but it is not the official engine and no authority has validated it.')),
    h('ul.plain',
      h('li', L('Bbio : sur une centaine de maisons construites pour l’essai et calculées avec les années météo conventionnelles, l’écart avec le moteur officiel (2025.E1) est de moins de 1 % pour la plupart et d’environ 3 % au plus. ', 'Bbio: over about a hundred houses made up for the test and computed with the conventional weather years, the gap from the official engine (2025.E1) is within 1% for most and within about 3% for all. '), paper('rsee.md', L('Le détail (en anglais)', 'Details'))),
      h('li', L('DH : des écarts connus subsistent, plus grands que sur le Bbio. ', 'DH: known differences remain, larger than on Bbio. '), paper('validation.md', L('La liste (en anglais)', 'The list'))),
      h('li', L('Aucun des 27 dossiers de marchés publics étudiés n’a encore été reproduit de bout en bout.', 'None of the 27 public tender cases studied has yet been reproduced end to end.'))),
    h('h3', L('La météo', 'The weather')),
    h('p', local ? L('Vos propres fichiers. Leur origine et leur zone restent à vérifier.', 'Your own files. Check their source and region yourself.')
      : figures ? L(`${climateNames()[inputs.future]}. Fichiers « Données climatiques prospectives pour le bâtiment » de l’ADEME, Météo-France, le CSTB et la DHUP, station ${station.station} : année type (moyenne ${n(figures.meanC, 1)} °C, maximum ${n(figures.maxC, 1)} °C) et année avec canicule (maximum ${n(figures.heatwaveMaxC, 1)} °C). Un seul modèle climatique ; certaines canicules atteignent des températures peu vraisemblables. Colonnes converties, eau froide et position du soleil recalculées. Non réglementaires.`,
        `${climateNames()[inputs.future]}. Files “Données climatiques prospectives pour le bâtiment” by ADEME, Météo-France, CSTB and DHUP, ${station.station} station: typical year (mean ${n(figures.meanC, 1)} °C, peak ${n(figures.maxC, 1)} °C) and year with a heatwave (peak ${n(figures.heatwaveMaxC, 1)} °C). A single climate model; some heatwaves reach temperatures that are hard to believe. Columns converted, cold water and sun position recomputed. Not regulatory.`)
        : L(`Année type de la station ${station.station}, mois retenus : ${station.months.join(', ')}. L’année de confort d’été est la même, avec ${station.heatwaveHours} heures de la canicule relevée à partir du ${longDate(station.heatwaveFrom)}. Ce ne sont pas les fichiers réglementaires, qui ne peuvent pas être redistribués : sur le Bbio, l’écart mesuré est de l’ordre de 4 %.`,
          `Typical year of the ${station.station} station, months taken from: ${station.months.join(', ')}. The summer-comfort year is the same, with ${station.heatwaveHours} hours of the heatwave recorded from ${longDate(station.heatwaveFrom)}. These are not the regulatory files, which may not be redistributed: on Bbio, the measured difference is about 4%.`)),
    station ? h('p.small', figures ? L('Données ADEME, Météo-France, CSTB, DHUP (Licence Ouverte 2.0). Données modifiées.', 'Data ADEME, Météo-France, CSTB, DHUP (Licence Ouverte 2.0). Data modified.') : station.attribution) : null,
    h('p.small', zone + ' · ' + n(location.altitude, 0) + ' m', [['Th-BC', sources.thBC], ['Th-D', sources.thD]].filter(item => item[1]).map(([mode, source]) => [h('br'), mode + ' · ' + source.id, source.csvSha256 ? h('code', ' SHA-256 ' + source.csvSha256) : null])),
    h('h3', L('La maison et la méthode', 'The house and the method')),
    h('p', L('Bibliothèque ', 'Library ') + 'libthbce2020 ' + report.version + (report.cep?.detail?.edition?.id ? L(', énergie primaire ', ', primary energy ') + report.cep.detail.edition.id : '') + '. ' + L('Méthode Th-BCE 2020, annexe III de l’arrêté du 4 août 2021.', 'Th-BCE 2020 method, Annexe III of the order of 4 August 2021.')),
    list('CALLER_ASSUMPTION'), list('SOURCE_DECLARATION')
  ]
}

const contents = {
  hour: () => hour.render(),
  year() { const root = h('div'); year.render(root); return root },
  origin,
  glossary: () => h('dl.terms', termKeys.map(term => { const entry = define(term); return [h('dt', { id: 'term-' + term }, entry.title), h('dd', entry.body)] }))
}

export function annex(id) {
  const { mark, title, hint } = annexes().find(item => item.id === id)
  const body = h('div.annexBody')
  const root = h('details', { open: opened.has(id) }, h('summary', h('small', L('Annexe ', 'Annexe ') + mark), h('span', title), h('em', hint)), body)
  const show = () => { if (state.run && !body.childElementCount) body.replaceChildren(...[contents[id]()].flat(Infinity).filter(Boolean)) }
  if (root.open) show()
  root.addEventListener('toggle', () => { if (root.open) { opened.add(id); show() } else opened.delete(id) })
  return root
}
export const followHour = () => { hour.hour(); year.hour() }
