// Chapter 1. Bbio: how three needs become one score, and the heat balance behind them.
import { h, fill } from '../dom.js'
import { L, n, rich, p, monthNames, sci, longDate, signed } from '../i18n.js'
import { state, reference } from '../store.js'
import { tally, over, lineName } from '../budget.js'
import { sankey } from '../sankey.js'
import { monthBars, legend } from '../charts.js'
import { computed, figure } from '../indicators.js'
import { annex } from '../glossary.js'
import { traceContent } from '../trace.js'
import { heading, row, note, fold, plate, jump, move, missing, standing } from '../parts.js'
import { losses } from './losses.js'

let month = -1

const colours = { heating: '#d9482f', sun: '#f2a600', opaque: '#f47230', internal: '#b23a7f', air: '#519ced', walls: '#2370cd', roof: '#5a6fd8',
  floor: '#6a4ce2', windows: '#84b9f3', bridges: '#8f7be8', bays: '#4f93ab', cooling: '#12a5b8', storage: '#8a94a3' }
const need = { heating: '#d9482f', cooling: '#257de0', lighting: '#f2a600' }

function flows(run, months) {
  const paths = tally(run.report.heatBudget, months)
  const before = reference()?.report.heatBudget ? tally(reference().report.heatBudget, months) : undefined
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

/** The score as a sum: each need, its weight, its points and its share of the bar. */
function sum(run, was) {
  const read = item => { const { components: c, weightedComponents: w } = item.report.bbio.detail; return [[c.heatingNeeds, w.heating], [c.coolingNeeds, w.cooling], [c.lightingNeeds, w.lighting]] }
  const now = read(run), then = was && computed(was.report.bbio) ? read(was) : undefined
  const names = [[L('Chauffage', 'Heating'), 2, need.heating], [L('Refroidissement', 'Cooling'), 2, need.cooling], [L('Éclairage', 'Lighting'), 5, need.lighting]]
  const top = Math.max(1e-9, ...now.map(item => item[1]), ...(then ?? []).map(item => item[1]))
  return h('ul.bars.sum', names.map(([name, factor, colour], index) => h('li', h('span', name, h('small', `${factor} × ${n(now[index][0], 1)} kWh/m²`)),
    h('span.track', h('i', { style: { width: (100 * now[index][1] / top) + '%', background: colour } }), then ? h('b', { style: { left: (100 * then[index][1] / top) + '%' } }) : null),
    h('span.amount', n(now[index][1], 1), h('small', ' points')), then ? h('small.gap', move(now[index][1] - then[index][1], 1)) : null)))
}

function monthly(run, was) {
  const root = h('div')
  const draw = () => {
    const { report } = run, values = key => report.months.map(item => item.bbio[key]), names = monthNames()
    const months = month < 0 ? [...Array(12).keys()] : [month], budget = report.heatBudget
    const parts = [[need.heating, L('Chauffage', 'Heating'), 'heatingKWh'], [need.cooling, L('Refroidissement', 'Cooling'), 'coolingKWh'], [need.lighting, L('Éclairage', 'Lighting'), 'lightingKWh']]
    fill(root, monthBars({ stacks: parts.map(([colour, label, key]) => ({ values: values(key), colour, label })), reference: was?.report.months?.[0]?.bbio ? was.report.months.map(item => item.bbio.heatingKWh + item.bbio.coolingKWh + item.bbio.lightingKWh) : undefined,
      unit: 'kWh', selected: month < 0 ? undefined : month, onPick: picked => { month = month === picked ? -1 : picked; draw() }, label: L('Besoins mensuels de chauffage, de refroidissement et d’éclairage', 'Monthly heating, cooling and lighting needs') }),
    legend(parts), was ? h('p.small', L('La barre vide, à droite de chaque mois, est la maison de départ.', 'The empty bar, to the right of each month, is the starting house.')) : null,
    budget ? balance(run, budget, months, month < 0 ? L('Le bilan de chaleur de l’année', 'The heat balance of the year') : L('Le bilan de chaleur de ', 'The heat balance of ') + names[month], draw) : null)
  }
  draw()
  return root
}

function balance(run, budget, months, title, redraw) {
  const { left, right, paths } = flows(run, months), total = month < 0 ? budget.annual : budget.months[month]
  return h('div.balance', h('div.figureHead', h('h4', title), month < 0 ? h('span.small', L('Cliquez un mois pour voir le sien.', 'Click a month to see its own.')) : h('button.link', { type: 'button', onclick: () => { month = -1; redraw() } }, L('Année entière', 'Whole year'))),
    h('p', L('Ce qui apporte de la chaleur aux pièces et ce qui l’emporte s’équilibrent à chaque heure. Le chauffage et le refroidissement sont ce qu’il faut ajouter pour tenir les consignes.', 'What brings heat into the rooms and what takes it away balance every hour. Heating and cooling are what must be added to hold the setpoints.')),
    sankey({ left, right, centre: L('Les pièces', 'The rooms'), unit: 'kWh', label: title, leftTitle: L('Ce qui apporte de la chaleur', 'What brings heat in'), rightTitle: L('Ce qui l’emporte', 'What takes it away') }),
    h('div.lines', paths.filter(path => path.lines.length).map(path => h('details', h('summary', h('i.dot', { style: { background: colours[path.id] } }), h('span', path.label), h('b', signed(path.value, 0) + ' kWh')),
      h('ul', path.lines.map(line => h('li', h('span', lineName(line)), h('b', signed(path.sign * over(line, months), 0) + ' kWh'), h('small', (line.attribution === 'pro-rata' ? L('réparti au prorata des conductances', 'split in proportion to conductances') : L('direct', 'direct')) + ' · ' + line.citation))))))),
    p(`Positif : apporte de la chaleur. Bilan du solveur : apports ${n(total.gainsKWh, 1)} + chauffage ${n(total.heatingKWh, 1)} − refroidissement ${n(total.coolingKWh, 1)} − pertes ${n(total.lossesKWh, 1)} − stockage ${n(total.storageKWh, 1)} = résidu ${sci(total.residualKWh)} kWh. La chaleur de l’éclairage est déjà dans les apports internes.`,
      `Positive: brings heat in. Solver balance: gains ${n(total.gainsKWh, 1)} + heating ${n(total.heatingKWh, 1)} − cooling ${n(total.coolingKWh, 1)} − losses ${n(total.lossesKWh, 1)} − storage ${n(total.storageKWh, 1)} = residual ${sci(total.residualKWh)} kWh. Lighting heat is already inside internal gains.`, 'small'),
    h('p.small', annex(318, L('bilan à trois nœuds, éq. 362–370', 'three-node balance, Eqs. 362–370'))))
}

function ceiling(run, limit) {
  const terms = limit.terms.filter(([, value]) => value !== undefined), area = n(run.report.bbio.detail.referenceSurface.value, 0), zone = (run.house.site ?? run.house.building?.location)?.climateZone ?? ''
  return [h('p.eq', h('var', { html: 'Bbio<sub>max</sub> = Bbio<sub>max,moyen</sub> × (1 + ' + terms.map(([name]) => name.replace(/_(.+)/, '<sub>$1</sub>')).join(' + ') + ')' })),
    h('p.eq.num', n(limit.base, 0) + ' × (1 + ' + terms.map(([, value]) => n(value, 4)).join(' + ') + ') = ' + n(limit.raw, 2)),
    p(`Édition ${limit.edition ?? '–'}${limit.date ? ', permis déposé le ' + longDate(limit.date) : ''}, pour ${area} m² en zone ${zone}. Une modulation nulle ne change rien.`,
      `Edition ${limit.edition ?? '–'}${limit.date ? ', permit filed on ' + longDate(limit.date) : ''}, for ${area} m² in zone ${zone}. A zero modulation changes nothing.`),
    h('p.small', L('Arrêté du 4 août 2021, annexe II §5.2.1, équation 126 ; article R. 172-4 pour les plafonds.', 'Order of 4 August 2021, Annexe II §5.2.1, equation 126; article R. 172-4 for the ceilings.'))]
}

export function chapter() {
  const { run } = state, { report } = run, was = reference(), item = figure(run, 'bbio')
  const head = heading(L('Chapitre 1 · Bbio', 'Chapter 1 · Bbio'), L('Ce que la maison demande', 'What the house asks for'))
  if (!item) return row([head, missing(report.bbio)])
  const { weightedComponents: w } = report.bbio.detail, limit = limitOf(report), old = figure(was, 'bbio')
  const largest = [['heating', L('le chauffage', 'heating')], ['cooling', L('le refroidissement', 'cooling')], ['lighting', L('l’éclairage', 'lighting')]].reduce((a, b) => w[b[0]] > w[a[0]] ? b : a)
  const share = item.value > 0 ? n(100 * w[largest[0]] / item.value, 0) : undefined
  return row([head,
    h('p', rich(L(`Avant de parler d’équipement, la RE2020 regarde le bâti seul : combien de chauffage, de froid et de lumière faut-il pour y vivre ? Le [[bbio|Bbio]] additionne ces trois [[need|besoins]] en points. Ici **${n(item.value, 1)} points**`,
      `Before any equipment, RE2020 looks at the building alone: how much heating, cooling and light does it take to live there? [[bbio|Bbio]] adds these three [[need|needs]] up in points. Here **${n(item.value, 1)} points**`)), old ? [' ', h('s', n(old.value, 1))] : null,
    share ? L(`, dont ${share} % pour ${largest[1]}. `, `, ${share}% of it for ${largest[1]}. `) : '. ', standing(item), '.'),
    sum(run, was),
    report.heatBudget ? plate('losses', L('Par où la chaleur s’échappe', 'Where the heat escapes'), L('murs, fenêtres, air', 'walls, windows, air'), losses) : null,
    report.months?.[0]?.bbio ? fold('bbio-months', L('Mois par mois, et le bilan de chaleur complet', 'Month by month, and the full heat balance'), '', () => monthly(run, was)) : null,
    limit ? fold('bbio-ceiling', L('D’où vient le plafond', 'Where the ceiling comes from'), n(limit.raw, 1) + ' points', () => ceiling(run, limit)) : null,
    fold('bbio-trace', L('Refaire le calcul du Bbio', 'Work the Bbio out again'), L('les opérandes et les références', 'the operands and the references'), () => traceContent('bbio')),
    state.inputs.example === 'custom' ? null : h('p.next', jump('compare', L('Ce qui ferait baisser le Bbio', 'What would lower Bbio')))],
  [note(L('Pourquoi des points ?', 'Why points?'), L('Le chauffage et le froid comptent double, l’éclairage cinq fois. Le Bbio n’est donc pas une énergie mais une note : 1 kWh/m² de chauffage en moins rapporte 2 points.', 'Heating and cooling count double, lighting five times. So Bbio is a score, not an energy: 1 kWh/m² less heating earns 2 points.')),
    note(L('Du froid sans climatiseur ?', 'Cooling without an air conditioner?'), L('Oui : le calcul [[thb|Th-B]] suppose des équipements conventionnels, les mêmes pour toutes les maisons. Il mesure ce que le bâti demande, pas ce que vous installez.', 'Yes: the [[thb|Th-B]] calculation assumes conventional equipment, the same for every house. It measures what the building asks for, not what you install.'))])
}
