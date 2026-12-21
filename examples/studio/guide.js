// The opening card and the note on where the results come from.
import { h, el } from './dom.js'
import { L, n } from './i18n.js'
import { distancesToMaxima } from '../../dist/index.js'
import { state } from './store.js'
import { defaults } from './model.js'

/** True while the visitor looks at the untouched teaching house. */
export const pristine = () => !state.lesson && !state.reference && Object.keys(defaults).every(key => state.inputs[key] === defaults[key])

/**
 * The headline of the page: the verdict in one sentence and the two ways to act on it.
 * On the untouched teaching house it also says what is being judged and why this house fails.
 */
export function intro(levers, experiments) {
  const root = el('welcome')
  if (!state.run) return root.replaceChildren()
  const first = pristine()
  document.body.dataset.intro = String(first)
  const maxima = distancesToMaxima(state.run.report)
  const judged = ['bbio', 'dh', 'cep', ...(state.level > 1 ? ['cepNr'] : [])].map(key => maxima[key]).filter(Boolean)
  const over = judged.filter(item => item.above).length, count = judged.length
  const title = !count ? L('Cette enveloppe n’a pas de plafond à respecter sans date de permis.', 'This shell has no ceiling to respect without a permit date.')
    : first && over === count && count === 3 ? L('Trois plafonds à respecter. Cette maison d’étude les dépasse tous.', 'Three ceilings to respect. This teaching house exceeds them all.')
      : over === 0 ? (count === 1 ? L('Cette maison respecte son plafond.', 'This house respects its ceiling.') : L(`Cette maison respecte ses ${count} plafonds.`, `This house respects all ${count} ceilings.`))
        : count === 1 ? L('Cette maison dépasse son plafond.', 'This house exceeds its ceiling.')
          : over === count ? L(`Cette maison dépasse ses ${count} plafonds.`, `This house exceeds all ${count} ceilings.`)
            : L(`Cette maison dépasse ${over} de ses ${count} plafonds.`, `This house exceeds ${over} of its ${count} ceilings.`)
  root.replaceChildren(h('section.intro', { 'data-tone': !count ? 'plain' : over ? 'over' : 'good' },
    h('div', h('h1', title),
      first ? h('p', L('La RE2020 juge une maison neuve sur ces trois chiffres. Celle-ci, 76 m² chauffés par des panneaux électriques sous une météo inventée, est imparfaite exprès. Changez une seule chose et voyez, calcul à l’appui, ce que cela fait aux trois chiffres.',
        'RE2020 judges a new house on these three figures. This one, 76 m² heated by electric panels under invented weather, is imperfect on purpose. Change one thing and see, with the calculation behind it, what it does to the three figures.')) : null),
    h('div.introActs',
      h('button.primary', { type: 'button', onclick: levers }, L('Que changer ?', 'What to change?')),
      h('button.ghost', { type: 'button', onclick: experiments }, L('Faire une expérience', 'Run an experiment')))))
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
