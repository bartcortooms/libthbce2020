// The Th-B heat balance and how three needs become one Bbio score.
import { whyNodes } from '../reasons.js'
import { h, fill, narrow } from '../dom.js'
import { L, n, signed, rich, p, monthNames, sci, longDate } from '../i18n.js'
import { state } from '../store.js'
import { tally, over, lineName } from '../budget.js'
import { sankey } from '../sankey.js'
import { monthBars, legend } from '../charts.js'
import { computed } from '../chrome.js'
import { annex } from '../glossary.js'

let month = -1, root

const colours = { heating: '#d9482f', sun: '#f2a600', opaque: '#f47230', internal: '#b23a7f', air: '#519ced', walls: '#2370cd', roof: '#5a6fd8',
  floor: '#6a4ce2', windows: '#84b9f3', bridges: '#8f7be8', bays: '#4f93ab', cooling: '#12a5b8', storage: '#8a94a3' }
const need = { heating: '#d9482f', cooling: '#257de0', lighting: '#f2a600' }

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

function limitOf(report) {
  const full = report.limits?.maxima
  if (computed(full) && full.value.bbio) {
    const { base, raw, coefficients: c } = full.value.bbio
    return { base, raw, edition: full.value.edition, date: full.value.permitDepositDate,
      terms: [['M_géo', c.geo], ['M_combles', c.combles], ['M_surf,moy', c.surfaceMoy], ['M_surf,tot', c.surfaceTot], ['M_bruit', c.bruit], ['M_hsp', c.hsp]] }
  }
  const shell = report.limits?.bbio
  if (computed(shell)) {
    const { details, coefficients: c } = shell.value
    const sumOf = Object.values(c).reduce((a, b) => a + (b ?? 0), 0)
    return { base: details.baseValue, raw: details.baseValue * (1 + sumOf), edition: shell.value.edition, date: shell.value.permitDepositDate,
      terms: [['M_géo', c.geographic], ['M_combles', c.combles], ['M_surf,moy', c.surfaceMoy], ['M_surf,tot', c.surfaceTot], ['M_bruit', c.noise], ['M_hsp', c.hsp]] }
  }
  return undefined
}

function draw() {
  const run = state.run, { report } = run
  const names = monthNames()
  const months = month < 0 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [month]
  const budget = report.heatBudget
  const sections = []

  const bbio = report.bbio
  if (computed(bbio)) {
    const d = bbio.detail, c = d.components, w = d.weightedComponents
    const limit = limitOf(report)
    const before = state.reference && state.reference !== run && computed(state.reference.report.bbio) ? state.reference.report.bbio : undefined
    const scale = Math.max(bbio.value, limit?.raw ?? 0, before?.value ?? 0) * 1.08
    const parts = [[L('Chauffage', 'Heating'), c.heatingNeeds, 2, w.heating, need.heating, before?.detail.components.heatingNeeds],
      [L('Refroidissement', 'Cooling'), c.coolingNeeds, 2, w.cooling, need.cooling, before?.detail.components.coolingNeeds],
      [L('Éclairage', 'Lighting'), c.lightingNeeds, 5, w.lighting, need.lighting, before?.detail.components.lightingNeeds]]
    const verdict = limit ? (bbio.value > limit.raw
      ? L(`Le plafond est **${n(limit.raw, 1)} points** : il est dépassé de ${n(bbio.value - limit.raw, 1)} points.`, `The ceiling is **${n(limit.raw, 1)} points**: ${n(bbio.value - limit.raw, 1)} points too many.`)
      : L(`Le plafond est **${n(limit.raw, 1)} points** : il reste ${n(limit.raw - bbio.value, 1)} points de marge.`, `The ceiling is **${n(limit.raw, 1)} points**: ${n(limit.raw - bbio.value, 1)} points to spare.`)) : ''
    sections.push(h('header.vHead', h('div', h('h1', L('De quoi le Bbio est-il fait ?', 'What is Bbio made of?')),
      h('p.lede', rich(L(`Le [[bbio|Bbio]] additionne trois [[need|besoins]] du bâti, calculés avec des équipements conventionnels. Le chauffage et le froid comptent double, l’éclairage cinq fois. ${verdict}`,
        `[[bbio|Bbio]] adds up three [[need|needs]] of the fabric, computed with conventional equipment. Heating and cooling count double, lighting five times. ${verdict}`))))),
    h('section.plate',
      h('div.bbioSum', parts.flatMap(([label, value, factor, points, colour, was], index) => [
        index ? h('span.op', '+') : null,
        h('div.term3', h('small', h('i.dot', { style: { background: colour } }), label), h('div', h('b', String(factor)), h('span.op', '×'), h('strong', n(value, 1))),
          h('small', L('kWh/m²·an', 'kWh/m²·yr') + (was !== undefined ? ' · Δ ' + signed(value - was, 1) : '')), h('em', '= ' + n(points, 1) + ' pts'))]),
      h('span.op', '='), h('div.term3.total', h('small', 'Bbio'), h('div', h('strong', n(bbio.value, 1))), h('small', 'points'),
        before ? h('em', 'Δ ' + signed(bbio.value - before.value, 1)) : h('em', ' '))),
      h('div.bbioBar', { role: 'img', 'aria-label': 'Bbio ' + n(bbio.value, 1) },
        parts.map(([label, , , points, colour]) => h('i', { style: { width: (100 * points / scale) + '%', background: colour }, title: label + ' · ' + n(points, 1) + ' points' })),
        limit ? h('span.maxMark', { style: { left: (100 * limit.raw / scale) + '%' } }, h('b', L('plafond Bbio', 'ceiling Bbio'), h('sub', 'max'), ' ' + n(limit.raw, 1))) : null,
        before ? h('span.refMark', { style: { left: (100 * before.value / scale) + '%' }, title: L('Référence ', 'Reference ') + n(before.value, 1) }) : null),
      h('p.note.lv1only', rich(L('Baisser le chauffage de 1 kWh/m² rapporte 2 points.',
        'Cutting heating by 1 kWh/m² earns 2 points.'))),
      h('div.lv2.method',
        p(`Besoins rapportés à **${n(d.referenceSurface.value, 0)} m²** de [[shab|SHAB]] : ${n(d.annualEnergy.heating / 1000, 0)} kWh de chauffage, ${n(d.annualEnergy.cooling / 1000, 0)} kWh de froid et ${n(d.annualEnergy.lighting / 1000, 0)} kWh d’éclairage par an.`,
          `Needs per **${n(d.referenceSurface.value, 0)} m²** of [[shab|SHAB]]: ${n(d.annualEnergy.heating / 1000, 0)} kWh of heating, ${n(d.annualEnergy.cooling / 1000, 0)} kWh of cooling and ${n(d.annualEnergy.lighting / 1000, 0)} kWh of lighting per year.`, 'note'),
        limit ? h('div.lv3', h('h3', L('D’où vient le plafond', 'Where the ceiling comes from')),
          h('p.eq', h('var', { html: 'Bbio<sub>max</sub> = Bbio<sub>max,moyen</sub> × (1 + ' + limit.terms.filter(([, value]) => value !== undefined).map(([name]) => name.replace(/_(.+)/, '<sub>$1</sub>')).join(' + ') + ')' })),
          h('p.eq', h('var', n(limit.base, 0) + ' × (1 + ' + limit.terms.filter(([, value]) => value !== undefined).map(([, value]) => n(value, 4)).join(' + ') + ') = ' + n(limit.raw, 2))),
          p(`Édition ${limit.edition ?? '–'}${limit.date ? ', permis déposé le ' + longDate(limit.date) : ''}. Les modulations nulles ne changent pas le plafond de cette maison de ${n(d.referenceSurface.value, 0)} m² en zone ${(run.house.site ?? run.house.building?.location)?.climateZone ?? ''}.`,
            `Edition ${limit.edition ?? '–'}${limit.date ? ', permit filed on ' + longDate(limit.date) : ''}. Zero modulations leave the ceiling unchanged for this ${n(d.referenceSurface.value, 0)} m² house in zone ${(run.house.site ?? run.house.building?.location)?.climateZone ?? ''}.`, 'note'),
          h('p.note', L('Sources : arrêté du 4 août 2021, annexe II §5.2.1, équation 126 ; article R. 172-4 pour les plafonds.', 'Sources: order of 4 August 2021, Annexe II §5.2.1, equation 126; article R. 172-4 for the ceilings.'))) : null)))
  } else {
    sections.push(h('header.vHead', h('div', h('h1', L('De quoi le Bbio est-il fait ?', 'What is Bbio made of?')),
      whyNodes(bbio))))
  }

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
      h('div.lv2', h('h3', L('Chaque ligne du bilan', 'Every line of the balance')),
        h('div.lines', paths.filter(path => path.lines.length).map(path => h('details', h('summary', h('i.dot', { style: { background: colours[path.id] } }), path.label, h('b', signed(path.value, 0) + ' kWh')),
          h('ul', path.lines.map(line => h('li', h('span', lineName(line)), h('b', signed(path.sign * over(line, months), 0) + ' kWh'),
            h('small.lv3', (line.attribution === 'pro-rata' ? L('réparti au prorata', 'split pro rata') : L('direct', 'direct')) + ' · ' + line.citation))))))),
        h('p.note.lv3', rich(L(`Convention de signe : positif apporte de la chaleur au groupe. Bilan du solveur sur la période : apports ${n(balance.gainsKWh, 1)} + chauffage ${n(balance.heatingKWh, 1)} − refroidissement ${n(balance.coolingKWh, 1)} − pertes ${n(balance.lossesKWh, 1)} − stockage ${n(balance.storageKWh, 1)} = résidu ${sci(balance.residualKWh)} kWh. La chaleur de l’éclairage est déjà dans les apports internes.`,
          `Sign convention: positive brings heat to the group. Solver balance over the period: gains ${n(balance.gainsKWh, 1)} + heating ${n(balance.heatingKWh, 1)} − cooling ${n(balance.coolingKWh, 1)} − losses ${n(balance.lossesKWh, 1)} − storage ${n(balance.storageKWh, 1)} = residual ${sci(balance.residualKWh)} kWh. Lighting heat is already inside internal gains.`))),
        h('p.lv3', annex(318, L('bilan à trois nœuds, éq. 362–370', 'three-node balance, Eqs. 362–370'))))))
  }
  fill(root, ...sections)
}

export function render(target) { root = target; draw() }
