// Start with the unrounded report. The compact hourly curves only locate a peak.
import { explain } from '../../dist/index.js'
import { h } from './dom.js'
import { L, n, signed, monthNames, stamp, sci } from './i18n.js'
import { state, peak, selectHour, setView, play } from './store.js'
import { tally, lineName, over } from './budget.js'

const perArea = () => L('kWh/m²·an', 'kWh/m²·yr')
const primary = () => L('kWhep/m²·an', 'kWhep/m²·yr')
const row = (label, value) => h('div.traceRow', h('span', label), h('b', value))
const note = text => h('p.traceNote', text)
const fold = (label, value, ...body) => h('details.traceFold',
  h('summary', h('span', label), h('b', value)), h('div.traceBody', body))

function jump(close, view, text, hour) {
  return h('button.traceJump', { type: 'button', onclick: () => {
    close()
    if (hour !== undefined) {
      if (state.playing) play(false)
      selectHour(hour)
    }
    setView(view)
  } }, h('span', text), h('span', { 'aria-hidden': 'true' }, '→'))
}

function peakLink(close, mode, series, view) {
  const hour = peak(mode, series)
  // The hour view belongs to the method level.
  return hour === undefined || (view === 'hour' && state.level === 1) ? null : jump(close, view,
    L('Voir la pointe du ', 'Inspect peak on ') + stamp(hour), hour)
}

// explain() supplies the rounded operands and result in en-GB. Only localise
// their display, keeping the arithmetic and precision of the explanation.
function substitution(text) {
  return L(text.replace(/\d[\d,]*(?:\.\d+)?/g, token => n(Number(token.replaceAll(',', '')), 4))
    .replace('/year', '/an'), text)
}

function heatBudget(budget) {
  const names = monthNames()
  const select = h('select', { 'aria-label': L('Période du bilan', 'Heat balance period') },
    h('option', { value: 'year' }, L('Année entière', 'Whole year')),
    names.map((name, i) => h('option', { value: String(i) }, name)))
  const content = h('div.traceBudget')
  function display() {
    const year = select.value === 'year'
    const indices = year ? budget.months.map((_, i) => i) : [Number(select.value)]
    const balance = year ? budget.annual : budget.months[indices[0]]
    const entries = tally(budget, indices).filter(item => item.lines.length)
    content.replaceChildren(
      note(L('Un signe positif indique de la chaleur reçue par les pièces. La chaleur de l’éclairage fait déjà partie des apports internes.',
        'Positive values bring heat into the rooms. Internal gains already include heat from lighting.')),
      ...entries.map(path => {
        const value = signed(path.value, 2) + ' kWh'
        if (path.lines.length === 1) return row(path.label, value)
        return fold(path.label, value, path.lines.map(line => {
          const label = lineName(line)
          const share = line.attribution === 'pro-rata' ? L(' · au prorata', ' · pro rata') : ''
          return row((label === line.component ? path.label : label) + share, signed(path.sign * over(line, indices), 2) + ' kWh')
        }))
      }),
      row(L('Résidu du bilan', 'Balance residual'), sci(balance.residualKWh, 2) + ' kWh'),
      note(L('Apports + chauffage − refroidissement − pertes − stockage = résidu.',
        'Gains + heating − cooling − losses − storage = residual.')))
  }
  select.addEventListener('change', display)
  display()
  return fold(L('Bilan de chaleur', 'Heat balance'), 'kWh', select, content)
}

function bbio(report, close) {
  const { referenceSurface: area, annualEnergy, components, weightedComponents } = report.bbio.detail
  // Annexe II §5.2.1, Eq. 126. Use the actual weighted score even for zero demand.
  const parts = [
    ['heating', L('Chauffage', 'Heating'), 2],
    ['cooling', L('Refroidissement', 'Cooling'), 2],
    ['lighting', L('Éclairage', 'Lighting'), 5]
  ]
  const sections = parts.map(([key, label, factor]) => {
    const energy = annualEnergy[key] / 1000
    const need = components[key + 'Needs']
    const points = weightedComponents[key]
    return fold(h('span', { 'data-part': key }, label), n(points, 3) + ' pts',
      row(L('Besoin annuel', 'Annual need'), n(energy, 3) + ' kWh'),
      row('÷ ' + n(area.value, 3) + ' m²', n(need, 4) + ' ' + perArea()),
      row('× ' + factor, n(points, 4) + ' points'),
      peakLink(close, 'bbio', key, 'hour'))
  })
  const largest = parts.reduce((a, b) => weightedComponents[b[0]] > weightedComponents[a[0]] ? b : a)
  sections[parts.indexOf(largest)].open = true
  return [
    note(L('Th-B calcule les besoins avec des équipements conventionnels. Même sans climatiseur, il peut y avoir un besoin de froid.',
      'Th-B uses conventional equipment. A home without air conditioning can still have a cooling need.')),
    row(L('Surface de référence', 'Reference area') + ' · ' + area.basis, n(area.value, 3) + ' m²'),
    h('div.traceGroup', sections),
    report.heatBudget ? heatBudget(report.heatBudget) : null,
    jump(close, 'balance', L('Voir les trois besoins mois par mois', 'Compare monthly needs'))
  ]
}

function discomfort(report, close) {
  const d = report.dh.detail
  const names = monthNames()
  return [
    note(L('Seules les heures occupées de la période adaptative comptent. À la limite de confort, l’heure ajoute zéro degré-heure.',
      'Only occupied hours in the adaptive period count. An hour exactly at the comfort limit adds zero degree-hours.')),
    row(L('À la limite ou au-dessus', 'At or above the limit'), n(d.hoursAtOrAboveComfort) + ' h'),
    row(L('Au moins 1 °C au-dessus', 'At least 1 °C above'), n(d.hoursAtOrAboveComfortPlusOneDegree) + ' h'),
    row(L('Au moins 2 °C au-dessus', 'At least 2 °C above'), n(d.hoursAtOrAboveComfortPlusTwoDegrees, 0) + ' h'),
    h('div.traceGroup', report.months.map(month => {
      const label = names[month.month - 1]
      const value = n(month.dh, 2) + ' °C·h'
      const top = month.comfort?.peak
      if (!top) return row(label, value)
      const spell = month.comfort.longestEpisode
      return fold(label, value,
        note(L('Plus grand dépassement horaire', 'Largest hourly excess')),
        h('div.traceMath', '(' + n(top.operativeC, 3) + ' − ' + n(top.correctedComfortC, 3) + ') °C × 1 h ≈ ' +
          n(top.excessK, 3) + ' °C·h'),
        jump(close, 'summer', stamp(top.hour), top.hour),
        spell ? [note(L('Plus longue séquence du mois', 'Longest uninterrupted spell this month')),
          row((spell.lastHour - spell.firstHour + 1) + ' h', n(spell.degreeHours, 2) + ' °C·h'),
          jump(close, 'summer', stamp(spell.firstHour) + ' → ' + stamp(spell.lastHour), spell.firstHour)] : null)
    })),
    jump(close, 'summer', L('Explorer le confort d’été', 'Explore summer comfort'))
  ]
}

function energy(report, key, close) {
  const d = report[key].detail
  const names = { electricity: L('Réseau électrique', 'Grid electricity'), naturalGas: L('Gaz naturel', 'Natural gas'), wood: L('Bois', 'Wood') }
  const uses = { heating: L('Chauffage', 'Heating'), cooling: L('Refroidissement', 'Cooling'),
    lighting: L('Éclairage', 'Lighting'), ecs: L('Eau chaude sanitaire', 'Domestic hot water'),
    ventilationAuxiliary: L('Auxiliaires de ventilation', 'Ventilation auxiliaries'),
    distributionAuxiliary: L('Auxiliaires de distribution', 'Distribution auxiliaries'),
    occupantMobility: L('Déplacements des occupants', 'Occupant mobility') }
  const physical = key === 'finalEnergy'
  const unit = physical ? 'kWh' : primary()
  const carriers = physical ? { electricity: d.annual.electricity,
    naturalGas: d.annual.gas ?? d.annual.standaloneGas ?? d.annual.sharedGas, wood: d.annual.wood } : d.byCarrier
  const sections = Object.entries(carriers).filter(([, item]) => item).map(([id, item]) => {
    const total = physical ? item.totalImported / 1000 : item.total
    const posts = physical ? item.imported : item.byPost
    return fold(names[id], n(total, 3) + ' ' + unit,
      physical ? null : h('div.traceMath', n(d.regulatoryFinal.byCarrier[id].totalImported, 4) + ' ' +
        perArea() + ' × ' + n(item.factor, 3) + ' ≈ ' + n(total, 4) + ' ' + unit),
      Object.entries(posts).map(([post, value]) => row(uses[post] ?? post, n(physical ? value / 1000 : value, 3) + ' ' + unit)))
  })
  return [
    physical ? [
      row(L('Usages réglementés', 'Regulated consumption'), n(d.consumedKWh, 2) + ' kWh'),
      row(L('Dont production locale', 'From on-site production'), n(d.regulatedSelfConsumptionKWh, 2) + ' kWh'),
      note(L('Les achats excluent les appareils ménagers. Les exportations ne réduisent pas les achats.',
        'Purchases exclude household appliances. Exports give no credit against imports.'))
    ] : [
      row(L('Surface de référence', 'Reference area'), n(d.referenceSurface.value, 3) + ' m²'),
      row(L('Édition', 'Edition'), d.edition.id),
      'status' in d.coolingForfait ? note(L('Groupe climatisé, sans forfait de refroidissement.', 'Cooled group with no cooling allowance.')) :
        row(L('Forfait de froid inclus dans l’électricité', 'Cooling allowance included in electricity'), n(d.coolingForfait.finalKwhPerM2, 4) + ' ' + perArea())
    ],
    h('div.traceGroup', sections),
    physical ? peakLink(close, 'energy', 'imports', 'energy') : null,
    jump(close, 'energy', L('Explorer les consommations', 'Explore energy use'))
  ]
}

/** The drawer supplies its own heading and close button. */
export function traceContent(key, close) {
  const report = state.run?.report
  const explanation = report && explain(report, key)
  if (!explanation) return [note(L('Cet indicateur est indisponible pour cette étude.', 'This indicator is unavailable for this study.'))]
  const formula = {
    bbio: L('2 × chauffage + 2 × froid + 5 × éclairage', '2 × heating + 2 × cooling + 5 × lighting'),
    dh: L('Σ max(0, température opérative − limite corrigée) × 1 h', 'Σ max(0, operative temperature − corrected limit) × 1 h'),
    finalEnergy: L('Électricité du réseau + gaz naturel + bois', explanation.formula),
    cep: L('Σ (achats réglementaires par m² × coefficient du vecteur)', explanation.formula),
    cepNr: L('Σ (achats réglementaires par m² × coefficient du vecteur)', explanation.formula)
  }
  const basis = key === 'dh' ? report.dh.detail.calculationBasis : report[key].detail.rawDh?.calculationBasis
  const mode = key === 'bbio' ? 'Th-B' : key === 'dh' ? 'Th-D' : 'Th-C'
  return [h('div.trace',
    h('div.traceEquation', h('span', mode), h('var', formula[key]), h('div.traceMath', substitution(explanation.substitution))),
    basis?.kind === 'OFFICIAL_ENGINE_COMPATIBILITY' ? note(L('Profil de comparaison Th-D · ', 'Th-D comparison profile · ') + basis.profile) : null,
    key === 'bbio' ? bbio(report, close) : key === 'dh' ? discomfort(report, close) : energy(report, key, close),
    h('div.traceSources', h('b', L('Références de calcul', 'Method references')),
      explanation.sources.map(source => h('div', L(source.replaceAll(' and ', ' et ').replace('equation', 'équation').replace('table ', 'tableau '), source)))),
    note(L('Les valeurs affichées sont arrondies. Le calcul conserve toute la précision.', 'Displayed values are rounded. The calculation uses full precision.')))]
}
