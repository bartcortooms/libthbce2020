// The Th-B heat balance over a year or a month: what brings heat into the rooms and what takes it away.
import { h, fill, narrow } from '../dom.js'
import { L, n, signed, rich, p, monthNames, sci } from '../i18n.js'
import { state } from '../store.js'
import { tally, over, lineName } from '../budget.js'
import { sankey } from '../sankey.js'
import { monthBars, legend } from '../charts.js'
import { needInk as need } from '../color.js'
import { annex } from '../glossary.js'

let month = -1, root

const colours = { heating: '#d9482f', sun: '#f2a600', opaque: '#f47230', internal: '#b23a7f', air: '#519ced', walls: '#2370cd', roof: '#5a6fd8',
  floor: '#6a4ce2', windows: '#84b9f3', bridges: '#8f7be8', bays: '#4f93ab', cooling: '#12a5b8', storage: '#8a94a3' }

function flows(run, months) {
  const paths = tally(run.report.heatBudget, months)
  const before = state.reference && state.reference !== run && state.reference.report.heatBudget ? tally(state.reference.report.heatBudget, months) : undefined
  const left = [], right = []
  for (const path of paths) {
    if (Math.abs(path.value) < 0.5) continue
    const previous = before?.find(item => item.id === path.id).value
    let label = path.label
    // A path can change side: a mass that releases heat is a source, a wall that lets heat in is a gain.
    if (path.id === 'storage') label = path.value > 0 ? L('Déstockage de la masse', 'Release from the mass') : L('Stockage dans la masse', 'Storage in the mass')
    else if (path.sign < 0 && path.value > 0) label += L(' (entrée de chaleur)', ' (heat coming in)')
    const item = { id: path.id, label, value: Math.abs(path.value), colour: colours[path.id], note: path.note, strong: path.id === 'heating' || path.id === 'cooling',
      delta: previous === undefined ? undefined : Math.abs(path.value) - Math.abs(previous) }
    ;(path.value > 0 ? left : right).push(item)
  }
  return { left, right, paths }
}

function draw() {
  const run = state.run, { report } = run
  const names = monthNames()
  const months = month < 0 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [month]
  const budget = report.heatBudget
  const sections = []

  if (report.months?.[0]?.bbio) {
    const values = key => report.months.map(item => item.bbio[key])
    const reference = state.reference && state.reference !== run && state.reference.report.months?.[0]?.bbio
      ? state.reference.report.months.map(item => item.bbio.heatingKWh + item.bbio.coolingKWh + item.bbio.lightingKWh) : undefined
    sections.push(h('section.plate.wide', h('div.plateHead', h('h2', L('Les trois besoins, mois par mois', 'The three needs, month by month')),
      h('button.chip', { type: 'button', 'aria-pressed': String(month < 0), onclick: () => { month = -1; draw() } }, L('Année entière', 'Whole year'))),
    monthBars({ stacks: [{ values: values('heatingKWh'), colour: need.heating, label: L('Chauffage', 'Heating') },
      { values: values('coolingKWh'), colour: need.cooling, label: L('Refroidissement', 'Cooling') },
      { values: values('lightingKWh'), colour: need.lighting, label: L('Éclairage', 'Lighting') }],
    reference, unit: 'kWh', selected: month < 0 ? undefined : month, onPick: picked => { month = month === picked ? -1 : picked; draw() },
    label: L('Besoins mensuels de chauffage, de refroidissement et d’éclairage', 'Monthly heating, cooling and lighting needs') }),
    legend([[need.heating, L('Chauffage', 'Heating')], [need.cooling, L('Refroidissement', 'Cooling')], [need.lighting, L('Éclairage', 'Lighting')]]),
    h('p.hint', L('Cliquez un mois pour voir son bilan de chaleur ci-dessous.', 'Click a month to see its heat balance below.'))))
  }

  if (budget) {
    const { left, right, paths } = flows(run, months)
    const balance = month < 0 ? budget.annual : budget.months[month]
    const title = month < 0 ? L('Le bilan de chaleur de l’année', 'The heat balance of the year') : L('Le bilan de chaleur de ', 'The heat balance of ') + names[month]
    sections.push(h('section.plate.wide', h('h2', title),
      narrow() ? p('Ce qui apporte de la chaleur aux pièces et ce qui l’emporte s’équilibrent à chaque heure : le chauffage et le refroidissement sont ce qu’il faut ajouter pour tenir les consignes.',
        'What brings heat into the rooms and what takes it away balance every hour: heating and cooling are what must be added to hold the setpoints.', 'note')
      : p('À gauche, ce qui apporte de la chaleur aux pièces. À droite, ce qui l’emporte. Les deux côtés s’équilibrent à chaque heure : le chauffage et le refroidissement sont ce qu’il faut ajouter pour tenir les consignes.',
        'On the left, what brings heat into the rooms. On the right, what takes it away. Both sides balance every hour: heating and cooling are what must be added to hold the setpoints.', 'note'),
      sankey({ left, right, centre: L('Les pièces', 'The rooms'), unit: 'kWh', label: title,
        leftTitle: L('Ce qui apporte de la chaleur', 'What brings heat in'), rightTitle: L('Ce qui l’emporte', 'What takes it away') }),
      h('details.more', h('summary', L('Chaque ligne du bilan', 'Every line of the balance')),
        h('div.lines', paths.filter(path => path.lines.length).map(path => h('details', h('summary', h('i.dot', { style: { background: colours[path.id] } }), path.label, h('b', signed(path.value, 0) + ' kWh')),
          h('ul', path.lines.map(line => h('li', h('span', lineName(line)), h('b', signed(path.sign * over(line, months), 0) + ' kWh'),
            h('small', (line.attribution === 'pro-rata' ? L('réparti au prorata', 'split pro rata') : L('direct', 'direct')) + ' · ' + line.citation))))))),
        h('p.note', rich(L(`Convention de signe : positif apporte de la chaleur au groupe. Bilan du solveur sur la période : apports ${n(balance.gainsKWh, 1)} + chauffage ${n(balance.heatingKWh, 1)} − refroidissement ${n(balance.coolingKWh, 1)} − pertes ${n(balance.lossesKWh, 1)} − stockage ${n(balance.storageKWh, 1)} = résidu ${sci(balance.residualKWh)} kWh. La chaleur de l’éclairage est déjà dans les apports internes.`,
          `Sign convention: positive brings heat to the group. Solver balance over the period: gains ${n(balance.gainsKWh, 1)} + heating ${n(balance.heatingKWh, 1)} − cooling ${n(balance.coolingKWh, 1)} − losses ${n(balance.lossesKWh, 1)} − storage ${n(balance.storageKWh, 1)} = residual ${sci(balance.residualKWh)} kWh. Lighting heat is already inside internal gains.`))),
        h('p', annex(318, L('bilan à trois nœuds, éq. 362–370', 'three-node balance, Eqs. 362–370'))))))
  }
  fill(root, ...sections)
}

export function render(target) { root = target; draw() }
