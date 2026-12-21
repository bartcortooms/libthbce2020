// The whole year at once. Pick a quantity, read its daily and seasonal rhythm, click an hour to explain it.
import { h, tooltip, fill } from '../dom.js'
import { L, n, signed, months, monthStart, stamp, auto } from '../i18n.js'
import { state, selectHour, setView, on } from '../store.js'
import { paintCarpet, hourAt, extent } from '../carpet.js'
import { heat, cold, diverging, temperature, css } from '../color.js'
import { monthBars } from '../charts.js'

let choice = 'bbio.heating', delta = false, root

const catalogue = () => [
  ['Th-B', L('Besoins, équipement conventionnel', 'Needs, conventional equipment'), [
    ['bbio.outdoor', L('Température extérieure', 'Outdoor temperature'), '°C', 'temp', L('L’année conventionnelle : nuits froides en haut et en bas de chaque colonne, après-midi au milieu.', 'The conventional year: cold nights at the top and bottom of each column, afternoons in the middle.')],
    ['bbio.heating', L('Besoin de chauffage', 'Heating need'), 'W', 'heat', L('Le chauffage se concentre la nuit et le matin d’hiver. Les après-midi ensoleillés d’hiver restent sombres : le soleil suffit.', 'Heating concentrates on winter nights and mornings. Sunny winter afternoons stay dark: the sun is enough.')],
    ['bbio.cooling', L('Besoin de refroidissement', 'Cooling need'), 'W', 'cold', L('Le besoin de froid suit le soleil avec retard : il culmine en fin d’après-midi, quand la masse a fini de se charger.', 'The cooling need follows the sun with a delay: it peaks late in the afternoon, once the mass has charged.')],
    ['bbio.free', L('Température sans chauffage ni froid', 'Temperature without heating or cooling'), '°C', 'temp', L('Ce que la maison ferait seule, heure par heure, à partir de son état réel. L’écart à la consigne est le besoin.', 'What the house would do on its own, hour by hour, from its actual state. The gap to the setpoint is the need.')],
    ['bbio.operative', L('Température opérative régulée', 'Controlled operative temperature'), '°C', 'temp', L('Entre 19 et 26 °C en occupation : le calcul des besoins tient la consigne par construction.', 'Between 19 and 26 °C when occupied: the needs calculation holds the setpoint by construction.')],
    ['bbio.solar', L('Apports solaires', 'Solar gains'), 'W', 'heat', L('La forme du jour au fil des saisons : étroite en hiver, large en été.', 'The shape of daylight through the seasons: narrow in winter, wide in summer.')],
    ['bbio.internal', L('Apports internes', 'Internal gains'), 'W', 'heat', L('Le scénario conventionnel d’occupation : le même rythme toute l’année, semaine après semaine.', 'The conventional occupancy scenario: the same rhythm all year, week after week.')],
    ['bbio.transmission', L('Pertes par les parois', 'Losses through the envelope'), 'W', 'signed', L('Positif : la chaleur sort. Négatif, en bleu : elle entre, les jours où il fait plus chaud dehors.', 'Positive: heat leaves. Negative, in blue: it enters, on days when it is hotter outside.')],
    ['bbio.ventilation', L('Pertes par renouvellement d’air', 'Losses through air renewal'), 'W', 'signed', L('L’air neuf coûte cher en hiver et devient un allié les nuits d’été, quand les fenêtres s’ouvrent.', 'Fresh air is costly in winter and becomes an ally on summer nights, when windows open.')],
    ['bbio.storage', L('Stockage dans la masse', 'Storage in the mass'), 'W', 'signed', L('Positif : la masse se charge. Négatif : elle restitue. C’est l’inertie à l’œuvre, chaque jour.', 'Positive: the mass charges. Negative: it gives back. This is thermal inertia at work, every day.')],
    ['bbio.mass', L('Température de la masse', 'Mass temperature'), '°C', 'temp', L('Lente et lissée : la mémoire thermique que le calcul transmet d’une heure à la suivante.', 'Slow and smooth: the thermal memory the calculation carries from one hour to the next.')]
  ]],
  ['Th-D', L('Été, sans refroidissement actif', 'Summer, without active cooling'), [
    ['comfort.operative', L('Température ressentie', 'Felt temperature'), '°C', 'temp', L('L’année météo Th-D est plus chaude. La maison n’est pas climatisée : la température monte librement.', 'The Th-D weather year is hotter. The house is not cooled: temperature rises freely.')],
    ['comfort.excess', L('Inconfort compté', 'Counted discomfort'), '°C·h', 'heat', L('Chaque cellule allumée est une heure occupée au-dessus de la limite. Leur somme donne les DH.', 'Each lit cell is an occupied hour above the limit. Their sum gives DH.')],
    ['comfort.outdoor', L('Température extérieure Th-D', 'Th-D outdoor temperature'), '°C', 'temp', L('À comparer avec l’année Th-B : la séquence chaude de l’été est plus marquée.', 'Compare with the Th-B year: the hot spell in summer is more pronounced.')],
    ['comfort.opening', L('Ouverture des fenêtres', 'Window opening'), 'm²', 'cold', L('Les occupants conventionnels ouvrent quand il fait plus frais dehors que dedans.', 'Conventional occupants open the windows when it is cooler outside than inside.')]
  ]],
  ['Th-C', L('Équipements installés', 'Installed equipment'), [
    ['energy.imports', L('Énergie achetée, tous vecteurs', 'Purchased energy, all carriers'), 'Wh', 'heat', L('Ce qui passe au compteur chaque heure, pour les usages réglementés.', 'What crosses the meter each hour, for the regulated uses.')],
    ['energy.electricity', L('Électricité du réseau', 'Grid electricity'), 'Wh', 'heat', L('Après autoconsommation. Avec du photovoltaïque, le milieu de journée s’éteint.', 'After self-consumption. With PV, the middle of the day goes dark.')],
    ['energy.gas', L('Gaz', 'Gas'), 'Wh', 'heat', ''], ['energy.wood', L('Bois', 'Wood'), 'Wh', 'heat', ''],
    ['energy.heating', L('Chaleur utile de chauffage', 'Useful heating'), 'Wh', 'heat', L('La chaleur réellement demandée par les pièces, avec les consignes et l’émetteur installés.', 'The heat the rooms actually ask for, with the installed setpoints and emitter.')],
    ['energy.water', L('Puisage d’eau chaude', 'Hot water draw'), 'Wh', 'heat', L('Deux bandes horizontales : le matin et le soir, tous les jours de l’année.', 'Two horizontal bands: morning and evening, every day of the year.')],
    ['energy.charge', L('Charge du ballon', 'Tank charge'), 'Wh', 'heat', L('Le ballon se recharge après les puisages, pas pendant : comparez avec le puisage d’eau chaude.', 'The tank recharges after the draws, not during them: compare with the hot water draw.')],
    ['energy.tank', L('Température haute du ballon', 'Tank top temperature'), '°C', 'tank', ''],
    ['energy.compressor', L('Électricité de la pompe à chaleur', 'Heat pump electricity'), 'Wh', 'heat', ''],
    ['energy.cop', L('COP horaire', 'Hourly COP'), '', 'cold', L('Plus clair : meilleur rendement. Il se dégrade les nuits froides, quand on en a le plus besoin.', 'Lighter: better efficiency. It degrades on cold nights, when it is needed most.')],
    ['energy.production', L('Production photovoltaïque', 'PV production'), 'Wh', 'heat', ''],
    ['energy.exported', L('Export photovoltaïque', 'PV export'), 'Wh', 'heat', L('Ce que la maison ne sait pas utiliser sur le moment.', 'What the house cannot use at that moment.')]
  ]]
]

// The essentials level offers the handful of series a newcomer can read without the method.
const essentials = ['bbio.outdoor', 'bbio.heating', 'bbio.cooling', 'bbio.free', 'comfort.operative', 'comfort.excess', 'energy.imports']
// Their names in plain words. The method's name and the unit stay in each button's tooltip and in the scale.
const plainNames = () => ({
  'bbio.outdoor': L('Température dehors', 'Outdoor temperature'), 'bbio.heating': L('Chauffage nécessaire', 'Heating needed'),
  'bbio.cooling': L('Refroidissement nécessaire', 'Cooling needed'), 'bbio.free': L('Intérieur sans chauffage ni climatisation', 'Indoors with no heating or cooling'),
  'comfort.operative': L('Température ressentie', 'Felt temperature'), 'comfort.excess': L('Heures trop chaudes', 'Hours too hot'),
  'energy.imports': L('Énergie achetée', 'Energy bought')
})
const plainGroups = () => ({ 'Th-B': L('Hiver et besoins', 'Winter and needs'), 'Th-D': L('Été sans climatisation', 'Summer without air conditioning'), 'Th-C': L('Énergie', 'Energy') })

const read = (run, key) => { const [mode, name] = key.split('.'); return run?.curves[mode]?.[name] }

function draw() {
  const run = state.run
  const groups = catalogue().map(([tag, title, items]) => [tag, title, items.filter(item => read(run, item[0]) && (state.level > 1 || essentials.includes(item[0]) || item[0] === choice))]).filter(group => group[2].length)
  const all = groups.flatMap(group => group[2])
  if (!all.some(item => item[0] === choice)) choice = all[0][0]
  const easy = state.level === 1, names = plainNames()
  const nameOf = item => easy ? names[item[0]] ?? item[1] : item[1]
  const chosen = all.find(item => item[0] === choice)
  const [key, , unit, kind, reading] = chosen, label = nameOf(chosen)
  const series = read(run, key)
  const before = state.reference && state.reference !== run ? read(state.reference, key) : undefined
  const showDelta = delta && Boolean(before)
  const isTemp = kind === 'temp' || kind === 'tank'

  let colour, low, high, values = series
  if (showDelta) {
    values = Float32Array.from(series, (value, hour) => value - before[hour])
    const [a, b] = extent(values)
    high = Math.max(1e-6, Math.abs(a), Math.abs(b)); low = -high
    colour = value => diverging(value / high)
  } else if (kind === 'temp') { low = -5; high = 35; colour = value => temperature(value) }
  else if (kind === 'tank') { low = 10; high = 65; colour = value => temperature(value, 10, 65) }
  else if (kind === 'signed') {
    const [a, b] = extent(series)
    high = Math.max(1e-6, Math.abs(a), Math.abs(b)); low = -high
    colour = value => diverging(value / high)
  } else {
    low = 0; high = Math.max(1e-6, extent(series)[1])
    const scale = kind === 'cold' ? cold : heat
    colour = value => scale(value > 0 ? 0.14 + 0.86 * value / high : 0)
  }

  const canvas = h('canvas', { tabindex: 0, role: 'img', 'aria-label': label + L(' : une colonne par jour, une ligne par heure', ': one column per day, one row per hour') })
  paintCarpet(canvas, values, colour)
  const cross = h('i.cross'), picked = h('b')
  const place = () => {
    picked.textContent = stamp(state.hour) + L(' : ', ': ') + auto(series[state.hour]) + (unit ? ' ' + unit : '')
    cross.style.left = (100 * (Math.floor(state.hour / 24) + 0.5) / 365) + '%'
    cross.style.top = (100 * (state.hour % 24 + 0.5) / 24) + '%'
  }
  place()
  canvas.addEventListener('pointermove', event => {
    const hour = hourAt(canvas, event)
    tooltip(event, h('div', h('b', stamp(hour)), h('br'), label + ' ', h('b', (showDelta ? 'Δ ' + signed(values[hour], 1) : auto(series[hour])) + ' ' + unit),
      before && !showDelta ? h('div.muted', L('Référence ', 'Reference ') + auto(before[hour]) + ' ' + unit) : null))
  })
  canvas.addEventListener('pointerleave', event => tooltip(event))
  canvas.addEventListener('click', event => selectHour(hourAt(canvas, event)))
  canvas.addEventListener('keydown', event => {
    const step = { ArrowLeft: -24, ArrowRight: 24, ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (step !== undefined) { event.preventDefault(); selectHour(state.hour + step) }
  })

  const stops = showDelta || kind === 'signed' ? [-1, -0.5, 0, 0.5, 1].map(t => css(diverging(t)))
    : isTemp ? [0, 0.25, 0.5, 0.75, 1].map(t => css(diverging(2 * t - 1)))
      : [0, 0.14, 0.4, 0.6, 0.8, 1].map(t => css((kind === 'cold' ? cold : heat)(t)))
  const ramp = h('div.ramp', h('span', (showDelta ? signed(low, 0) : n(low, 0)) + ' ' + unit), h('i', { style: { background: 'linear-gradient(90deg,' + stops.join(',') + ')' } }),
    h('span', (showDelta ? signed(high, 0) : n(high, high < 10 ? 1 : 0)) + ' ' + unit))

  // Month aggregates come from the same hourly curve, so the bars and the carpet always agree.
  const aggregate = source => Array.from({ length: 12 }, (_, month) => {
    let sum = 0
    const from = monthStart(month), to = month === 11 ? 8760 : monthStart(month + 1)
    for (let hour = from; hour < to; hour++) sum += source[hour]
    return isTemp || key === 'energy.cop' || key === 'comfort.opening' ? sum / (to - from) : unit === '°C·h' ? sum : sum / 1000
  })
  const monthly = aggregate(series), monthlyBefore = before ? aggregate(before) : undefined
  const monthUnit = isTemp ? '°C' : unit === '°C·h' ? '°C·h' : unit === 'W' || unit === 'Wh' ? 'kWh' : unit
  const mean = isTemp || key === 'energy.cop' || key === 'comfort.opening'
  const plain = kind !== 'signed' && monthly.every(value => value >= 0)
  const barColour = kind === 'cold' ? '#519ced' : isTemp ? '#8a94a3' : '#f47230'

  let total = 0, peak = 0
  for (let hour = 0; hour < 8760; hour++) { total += series[hour]; if (series[hour] > series[peak]) peak = hour }
  let active = 0
  for (const value of series) if (value > 0) active++
  const facts = h('dl.facts.lv2',
    mean ? [h('dt', L('Moyenne annuelle', 'Annual mean')), h('dd', n(total / 8760, 1) + ' ' + unit)]
      : [h('dt', L('Total annuel', 'Annual total')), h('dd', unit === '°C·h' ? n(total, 0) + ' °C·h' : n(total / 1000, 0) + ' kWh')],
    h('dt', L('Maximum', 'Maximum')), h('dd', auto(series[peak]) + ' ' + unit + ' · ', h('button.link', { type: 'button', onclick: () => selectHour(peak) }, stamp(peak))),
    !isTemp && kind !== 'signed' ? [h('dt', L('Heures non nulles', 'Non-zero hours')), h('dd', n(active, 0) + ' h')] : null,
    monthlyBefore && !mean ? [h('dt', L('Écart annuel', 'Annual difference')), h('dd', signed((total - before.reduce((a, b) => a + b, 0)) / (unit === '°C·h' ? 1 : 1000), 0) + ' ' + monthUnit)] : null)

  // The maps a newcomer can read are buttons in plain sight. The method's longer list stays in a menu.
  const visible = item => easy || essentials.includes(item[0])
  const pick = h('div.carpetPick', groups.map(([tag, title, items]) => {
    const shown = items.filter(visible)
    return shown.length ? h('div.chips', { role: 'group', 'aria-label': title }, h("small", easy ? plainGroups()[tag] : tag),
      shown.map(item => h('button.chip', { type: 'button', 'aria-pressed': String(item[0] === choice), title: item[1] + (item[2] ? ', ' + item[2] : ''),
        onclick: () => { choice = item[0]; draw() } }, nameOf(item)))) : null
  }))
  const others = groups.map(([tag, title, items]) => [tag, title, items.filter(item => !visible(item))]).filter(group => group[2].length)
  const select = others.length ? h('select', { 'aria-label': L('Autres grandeurs', 'Other quantities'), onchange: event => { choice = event.target.value; draw() } },
    h('option', { value: '', disabled: true, selected: visible(chosen) }, L('Autres grandeurs…', 'Other quantities…')),
    others.map(([tag, title, items]) => h('optgroup', { label: tag + ' · ' + title }, items.map(item => h('option', { value: item[0], selected: item[0] === choice }, item[1] + (item[2] ? ' · ' + item[2] : ''))))))
    : null
  const where = key.startsWith('bbio') ? 'hour' : key.startsWith('comfort') ? 'summer' : 'energy'

  fill(root,
    h('header.vHead', h('div', h('h1', L('8 760 heures d’un seul regard', '8,760 hours at a glance')),
      h('p.lede', L('Chaque colonne est un jour, de janvier à décembre. Chaque ligne est une heure, de minuit en haut à 23 h en bas.',
        'Each column is a day, from January to December. Each row is an hour, from midnight at the top to 23:00 at the bottom.'),
      h('span.lv2', L(' Les lignes suivent le temps universel de l’année météo.', ' Rows follow the universal time of the weather year.'))))),
    h('section.plate',
      pick,
      h('div.carpetBar', select,
        before ? h('label.check', h('input', { type: 'checkbox', checked: delta, onchange: event => { delta = event.target.checked; draw() } }), L('Écart avec la maison de départ', 'Difference from the starting house')) : null,
        ramp),
      h('div.carpet', h('div.hours', ['0 h', '6 h', '12 h', '18 h'].map((text, index) => h('span', { style: { top: (25 * index) + '%' } }, text))),
        h('div.field2', h('div.cv', canvas, cross), h('div.monthTicks', months().map((name, month) => h('span', { style: { left: (100 * monthStart(month) / 8760) + '%' } }, name))))),
      reading ? h('p.note.reading', reading) : null,
      h('p.hint', L('Heure choisie : ', 'Selected hour: '), picked, L('. Cliquez une cellule pour en changer, puis ', '. Click a cell to change it, then '),
        h('button.link', { type: 'button', onclick: () => setView(where) }, L('ouvrez la vue qui l’explique', 'open the view that explains it')), '.'),
      facts),
    h('section.plate.wide', h('h2', label + (mean ? L(' · moyenne par mois', ' · monthly mean') : L(' · par mois', ' · per month'))),
      plain ? monthBars({ stacks: [{ values: monthly, colour: barColour, label: L('Actuel', 'Current') }], reference: monthlyBefore, unit: monthUnit, digits: mean ? 1 : 0,
        label, selected: undefined, onPick: month => selectHour(monthStart(month) + 14 * 24 + 12) })
        : h('p.note', L('Cette grandeur change de signe : lisez-la sur la carte, où le bleu marque les valeurs négatives.', 'This quantity changes sign: read it on the map, where blue marks negative values.')),
      monthlyBefore && plain ? h('p.hint', h('i.swatch.ref'), L('Barre claire : maison de départ.', 'Pale bar: starting house.')) : null))
  draw.place = place
}

// An experiment opens the carpet on the series it is about, as a difference from its reference.
on('lessonView', lesson => { if (lesson.show) { choice = lesson.show; delta = true } })

export function render(target) { root = target; draw() }
export function hour() { draw.place?.() }
