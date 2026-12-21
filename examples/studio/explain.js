// Beside the sheet: what the chosen cell means, how its number was obtained, and what moved it.
import { explain as libraryExplain } from '../../dist/index.js'
import { h, el, fill } from './dom.js'
import { L, n, signed, rich, p, monthNames, stamp, longDate } from './i18n.js'
import { state, against, setFocus, setDetail, selectHour } from './store.js'
import { figures, figureOf, rootOf, valueIn, yearly, postNames, carriers, imports, hottest, posts, show } from './rows.js'
import { indicators, fullName, computed, verdict } from './indicators.js'
import { whyNodes } from './reasons.js'
import { lineName, over } from './budget.js'
import { monthBars, legend } from './charts.js'
import { uses, needInk } from './color.js'
import { annex } from './glossary.js'
import { caveats } from './settings.js'
import { statement } from './rsee.js'
import { nameOf } from './sheet.js'

const year = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const perArea = () => L('kWh/m²·an', 'kWh/m²·yr')
const ways = (delta, digits, neutral) => Math.abs(delta) < 0.5 * 10 ** -digits ? 'same' : neutral ? 'plain' : delta < 0 ? 'down' : 'up'

// explain() supplies the rounded operands and result in en-GB. Only their display is localised,
// keeping the arithmetic and precision of the explanation.
const substitution = text => L(text.replace(/\d[\d,]*(?:\.\d+)?/g, token => n(Number(token.replaceAll(',', '')), 4)).replace('/year', '/an'), text)

const formula = (...lines) => h('div.formula', lines.filter(Boolean).map((line, i) => i ? h('div.numbers', line) : h('var', line)))
const reference = text => h('p.reference', text)
const row = (label, value) => h('div.pair', h('span', label), h('b', value))

/** Labelled bars on one scale, each with its value and, against another house, its difference. */
function bars(items, digits, unit) {
  const top = Math.max(1e-9, ...items.flatMap(item => [Math.abs(item.value), Math.abs(item.before ?? 0)]))
  return h('ul.bars', items.map(item => h('li', h('span', item.label), h('span.bar', { 'aria-hidden': 'true' },
    h('i', { style: { width: (100 * Math.max(0, item.value) / top) + '%', background: item.colour } }), item.before === undefined ? null : h('u', { style: { left: (100 * Math.max(0, item.before) / top) + '%' } })),
  h('b', n(item.value, digits) + (unit ? ' ' + unit : '')),
  item.before === undefined ? null : h('em', { 'data-way': ways(item.value - item.before, digits, item.neutral) }, ways(item.value - item.before, digits) === 'same' ? '=' : signed(item.value - item.before, digits)))))
}

/** The parts of an indicator that moved, largest first, as one sentence built from the two runs. */
function moved(id, item, other) {
  const all = figures(), whole = all.find(line => line.id === id)
  const delta = valueIn(whole, item) - valueIn(whole, other)
  if (!Number.isFinite(delta)) return null
  const parts = all.filter(line => line.parent === id && line.unit === whole.unit && line.id !== 'cepNr')
    .map(line => ({ line, delta: (valueIn(line, item) ?? 0) - (valueIn(line, other) ?? 0) }))
    .filter(part => Math.abs(part.delta) >= 0.5 * 10 ** -whole.digits).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
  const word = line => line.label.split(',')[0].toLowerCase()
  const still = Math.abs(delta) < 0.5 * 10 ** -whole.digits
  return h('p.moved', L('Par rapport à « ', 'Compared with “') + nameOf(other) + L(' » : ', '”: '), h('b', { 'data-way': ways(delta, whole.digits) }, still ? L('inchangé', 'unchanged') : signed(delta, whole.digits) + ' ' + whole.unit),
    parts.length ? [L(', dont ', ', of which '), parts.slice(0, 3).map((part, i, list) => [i ? i === list.length - 1 ? L(' et ', ' and ') : ', ' : '', word(part.line) + ' ' + signed(part.delta, whole.digits)])] : null, '.')
}

/** Where the heat went differently: the likely causes, each one a line of the sheet. */
function causes(item, other) {
  if (!yearly(item.run) || !yearly(other.run)) return null
  const lines = figures().filter(line => line.path).map(line => ({ line, delta: valueIn(line, item) - valueIn(line, other) }))
    .filter(part => Math.abs(part.delta) >= 5).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 4)
  if (!lines.length) return null
  return h('section', h('h3', L('Ce qui a le plus bougé dans la chaleur de l’année', 'What moved most in the heat of the year')),
    h('ul.causes', lines.map(({ line, delta }) => h('li', h('button.link', { type: 'button', onclick: () => {
      state.open.add('bbio').add(line.parent)
      setFocus(line.id, item.id)
    } }, line.label), h('span', line.parent === 'lost' ? L('chaleur perdue', 'heat lost') : L('chaleur reçue', 'heat received')), h('b', signed(delta, 0) + ' kWh')))))
}

const link = (view, text, note, hour) => h('li', h('button', { type: 'button', onclick: () => {
  if (hour !== undefined) selectHour(hour)
  setDetail(view)
} }, h('strong', text), h('small', note)))
function further(...links) { return h('section', h('h3', L('Voir de plus près', 'Look closer')), h('ul.further', links.filter(Boolean))) }
const follow = () => link('follow', L('Suivre un jour, heure par heure', 'Follow a day, hour by hour'), L('de la cause à l’effet, une courbe par maison', 'from cause to effect, one curve per house'))
const heatView = () => link('heat', L('Où part la chaleur', 'Where the heat goes'), L('paroi par paroi, mois par mois', 'element by element, month by month'))
const yearView = () => link('year', L('Toute l’année d’un coup d’œil', 'The whole year at a glance'), L('8 760 heures, une grandeur au choix', '8,760 hours, any quantity'))
const hourView = hour => link('hour', L('Une heure, nœud par nœud', 'One hour, node by node'), L('les équations avec leurs nombres', 'the equations with their numbers'), hour)

function months(run, other, key) {
  const list = key ? [key] : ['heating', 'cooling', 'lighting']
  if (!run.report.months?.[0]?.bbio) return null
  const names = { heating: L('chauffage', 'heating'), cooling: L('froid', 'cooling'), lighting: L('éclairage', 'lighting') }
  const read = (source, need) => source.report.months.map(month => month.bbio[need + 'KWh'])
  const stacks = list.map(need => ({ values: read(run, need), colour: needInk[need], label: names[need] }))
  return h('figure', h('figcaption', L('Mois par mois, en kWh', 'Month by month, in kWh')),
    monthBars({ stacks, unit: 'kWh', slim: el('panel').clientWidth < 520, height: 170, reference: other?.report.months?.[0]?.bbio ? year.map(month => list.reduce((sum, need) => sum + read(other, need)[month], 0)) : undefined, label: L('Besoins par mois', 'Needs per month') }),
    legend([...stacks.map(stack => [stack.colour, stack.label]), ...(other ? [['#6b7684', L('la première maison', 'the first house'), 'outline']] : [])]))
}

// ---- The three indicators ---------------------------------------------------------------------

function ceiling(report, house) {
  const full = report.limits?.maxima, shell = report.limits?.bbio
  let base, raw, terms, edition, date
  if (computed(full) && full.value.bbio) {
    const { coefficients: c } = full.value.bbio
    ;({ base, raw } = full.value.bbio)
    ;({ edition, permitDepositDate: date } = full.value)
    terms = [['M_géo', c.geo], ['M_combles', c.combles], ['M_surf,moy', c.surfaceMoy], ['M_surf,tot', c.surfaceTot], ['M_bruit', c.bruit], ['M_hsp', c.hsp]]
  } else if (computed(shell)) {
    const { details, coefficients: c } = shell.value
    base = details.baseValue
    raw = base * (1 + Object.values(c).reduce((a, b) => a + (b ?? 0), 0))
    ;({ edition, permitDepositDate: date } = shell.value)
    terms = [['M_géo', c.geographic], ['M_combles', c.combles], ['M_surf,moy', c.surfaceMoy], ['M_surf,tot', c.surfaceTot], ['M_bruit', c.noise], ['M_hsp', c.hsp]]
  } else return null
  terms = terms.filter(([, value]) => value !== undefined)
  return h('details', h('summary', L('D’où vient le plafond de ', 'Where the ceiling of ') + n(raw, 1) + L('', ' comes from')),
    h('div.formula', h('var', { html: 'Bbio<sub>max</sub> = Bbio<sub>max,moyen</sub> × (1 + ' + terms.map(([name]) => name.replace(/_(.+)/, '<sub>$1</sub>')).join(' + ') + ')' }),
      h('div.numbers', n(base, 0) + ' × (1 + ' + terms.map(([, value]) => n(value, 4)).join(' + ') + ') = ' + n(raw, 2))),
    p(`Le plafond dépend du lieu (zone ${(house.site ?? house.building?.location)?.climateZone}), de l’altitude, de la surface et du bruit. Édition ${edition ?? '–'}${date ? ', permis déposé le ' + longDate(date) : ''}.`,
      `The ceiling depends on the place (zone ${(house.site ?? house.building?.location)?.climateZone}), the altitude, the area and noise. Edition ${edition ?? '–'}${date ? ', permit filed on ' + longDate(date) : ''}.`, 'ui'),
    reference(L('Code de la construction, article R. 172-4', 'Building code, article R. 172-4')))
}

function sources(key, run) {
  const explained = libraryExplain(run.report, key)
  return explained.sources.map(source => reference(L(source.replaceAll(' and ', ' et ').replace('equation', 'équation').replace('table ', 'tableau '), source)))
}

function bbio(item, other) {
  const { run } = item, { report } = run, d = report.bbio.detail
  const before = other?.run && computed(other.run.report.bbio) ? other.run.report.bbio.detail : undefined
  return [
    p('Avant de parler de pompe à chaleur, la RE2020 regarde le bâti seul : combien faut-il de chauffage, de froid et de lumière pour y vivre ? Le [[bbio|Bbio]] additionne ces trois [[need|besoins]] en points. Moins il y en a, mieux c’est.',
      'Before any heat pump, RE2020 looks at the building alone: how much heating, cooling and light does it take to live there? [[bbio|Bbio]] adds up these three [[need|needs]] in points. Fewer is better.'),
    other?.run ? moved('bbio', item, other) : null,
    bars([['heating', L('Chauffage', 'Heating')], ['cooling', L('Froid', 'Cooling')], ['lighting', L('Éclairage', 'Lighting')]].map(([key, label]) =>
      ({ label, value: d.weightedComponents[key], before: before?.weightedComponents[key], colour: needInk[key] })), 1, 'pts'),
    formula(L('2 × chauffage + 2 × froid + 5 × éclairage, en kWh par m² et par an', '2 × heating + 2 × cooling + 5 × lighting, in kWh per m² per year'), substitution(libraryExplain(report, 'bbio').substitution)),
    sources('bbio', run),
    months(run, other?.run), other?.run ? causes(item, other) : null,
    further(follow(), heatView(), yearView(), hourView()),
    ceiling(report, run.house),
    p('Le calcul [[thb|Th-B]] utilise des équipements conventionnels : même sans climatiseur, il peut y avoir un besoin de froid.', 'The [[thb|Th-B]] calculation uses conventional equipment: even without an air conditioner there can be a cooling need.', 'ui')
  ]
}

function dh(item, other) {
  const { run } = item, { report } = run, { detail, value } = report.dh, names = monthNames()
  const limit = verdict(run).maxima.dh, before = other?.run && computed(other.run.report.dh) ? other.run : undefined
  const zone = !limit ? null : limit.above ? L('Au-dessus de 1 250, l’exigence n’est pas respectée : c’est le cas ici.', 'Above 1,250 the requirement is not met: that is the case here.')
    : value <= 350 ? L('Sous 350, la réglementation juge l’été confortable : c’est le cas ici.', 'Below 350 the regulation deems the summer comfortable: that is the case here.')
      : L('Entre 350 et 1 250, la maison est admise mais l’été reste chaud : c’est le cas ici. Sans climatisation, un forfait de froid s’ajoute alors au Cep.', 'Between 350 and 1,250 the house is allowed but the summer stays hot: that is the case here. Without air conditioning, a cooling allowance is then added to Cep.')
  const peak = hottest(run)
  return [
    p('Combien fait-il trop chaud l’été, sans climatisation ? Chaque heure occupée au-dessus de la limite de [[adaptive|confort]] ajoute ses degrés de trop : une heure à 2 °C au-dessus compte 2 °C·h. L’année utilisée contient une canicule.',
      'How much too hot does it get in summer, without air conditioning? Each occupied hour above the [[adaptive|comfort]] limit adds its excess degrees: one hour 2 °C above counts 2 °C·h. The year used contains a heatwave.'),
    zone ? h('p', zone) : null,
    before ? moved('dh', item, other) : null,
    h('div', row(L('Heures au-dessus de la limite', 'Hours above the limit'), n(detail.hoursAtOrAboveComfort, 0) + ' h'), peak === undefined ? null : row(L('Heure comptée la plus chaude', 'Hottest hour counted'), n(run.curves.comfort.operative[peak], 1) + ' °C · ' + stamp(peak))),
    formula(L('Σ max(0, température ressentie − limite) × 1 h', 'Σ max(0, felt temperature − limit) × 1 h'), substitution(libraryExplain(report, 'dh').substitution)),
    p('Les douze nombres sont les degrés-heures de janvier à décembre.', 'The twelve numbers are the degree-hours from January to December.', 'ui'),
    sources('dh', run),
    report.dh.detail.calculationBasis?.kind === 'OFFICIAL_ENGINE_COMPATIBILITY' ? p('Profil de comparaison Th-D · ' + detail.calculationBasis.profile, 'Th-D comparison profile · ' + detail.calculationBasis.profile, 'ui') : null,
    h('figure', h('figcaption', L('Mois par mois, en °C·h', 'Month by month, in °C·h')), monthBars({ stacks: [{ values: report.months.map(month => month.dh), colour: '#f47230', label: 'DH' }], unit: '°C·h', slim: el('panel').clientWidth < 520, height: 150,
      reference: before?.report.months.map(month => month.dh), label: L('Degrés-heures par mois', 'Degree-hours per month') })),
    further(follow(), link('summer', L('La saison chaude, jour par jour', 'The warm season, day by day'), L('puis trois jours à la loupe', 'then three days under the lens')), yearView()),
    h('details', h('summary', L('Les plus longs épisodes', 'The longest hot spells')), report.months.filter(month => month.comfort?.longestEpisode).map(month => {
      const spell = month.comfort.longestEpisode
      return h('div.pair', h('span', names[month.month - 1]), h('button.link', { type: 'button', onclick: () => { selectHour(spell.firstHour); setDetail('summer') } }, stamp(spell.firstHour)), h('b', (spell.lastHour - spell.firstHour + 1) + ' h · ' + n(spell.degreeHours, 1) + ' °C·h'))
    }))
  ]
}

function allowance(report) {
  const forfait = report.cep.detail.coolingForfait
  if (!(forfait?.finalKwhPerM2 > 0)) return null
  const { factor } = report.cep.detail.byCarrier.electricity
  return p(`Le refroidissement compté ici n’est pas consommé. C’est le [[forfait|forfait]] ajouté quand les DH dépassent ${n(forfait.lowerThreshold, 0)} : (${n(forfait.cappedGroupDh, 0)} − ${n(forfait.lowerThreshold, 0)}) × 0,011 × ${n(forfait.climateAltitudeModulation, 2)} ≈ ${n(forfait.finalKwhPerM2 * factor, 2)} kWhep/m²·an.`,
    `The cooling counted here is not consumed. It is the [[forfait|allowance]] added when DH exceeds ${n(forfait.lowerThreshold, 0)}: (${n(forfait.cappedGroupDh, 0)} − ${n(forfait.lowerThreshold, 0)}) × 0.011 × ${n(forfait.climateAltitudeModulation, 2)} ≈ ${n(forfait.finalKwhPerM2 * factor, 2)} kWhep/m²·yr.`, 'ui')
}

function primary(key, item, other) {
  const { run } = item, { report } = run, d = report[key].detail, names = postNames(), sourcesOf = carriers()
  const line = post => figureOf('cep.' + post)
  const before = other?.run && computed(other.run.report[key]) ? other.run : undefined
  const read = (source, post) => Object.values(source.report[key].detail.byCarrier).reduce((sum, entry) => sum + (entry.byPost[post] ?? 0), 0)
  const shown = posts.filter(post => read(run, post) > 0.05 || before && read(before, post) > 0.05)
  return [
    key === 'cep' ? p('Ce que la maison achète pour se chauffer, chauffer l’eau, s’éclairer et ventiler, compté à la source : [[cep|l’énergie primaire]] ajoute ce qu’il a fallu dépenser pour produire et transporter cette énergie. L’électroménager n’y est pas.',
      'What the house buys for heating, hot water, light and ventilation, counted at the source: [[cep|primary energy]] adds what it took to produce and carry that energy. Appliances are not included.')
      : p('Le même calcul que le Cep, mais l’énergie renouvelable achetée compte pour zéro : le bois a ici un coefficient de 0. Le [[cepnr|Cep,nr]] a son propre plafond.', 'The same calculation as Cep, but purchased renewable energy counts for zero: wood has a factor of 0 here. [[cepnr|Cep,nr]] has its own ceiling.'),
    before && key === 'cep' ? moved('cep', item, other) : null,
    bars(shown.map(post => ({ label: names[post], value: read(run, post), before: before && read(before, post), colour: uses[post] ?? line(post)?.colour })), 1),
    h('table.grid', h('caption', L('Achats par m², puis coefficient de chaque énergie', 'Purchases per m², then the factor of each carrier')),
      h('tbody', Object.entries(d.byCarrier).filter(([, entry]) => entry.total > 0 || entry.factor === 0).map(([carrier, entry]) => h('tr', h('th', { scope: 'row' }, sourcesOf[carrier] ?? carrier),
        h('td', n(d.regulatoryFinal.byCarrier[carrier].totalImported, 2) + ' ' + perArea()), h('td', '× ' + n(entry.factor, 2)), h('td', h('b', n(entry.total, 2))))),
      h('tr.sum', h('th', { scope: 'row', colSpan: 3 }, indicators()[key].short + ', ' + indicators()[key].unit), h('td', h('b', n(report[key].value, 2)))))),
    allowance(report), sources(key, run),
    row(L('Surface de référence', 'Reference area'), n(d.referenceSurface.value, 2) + ' m² SHAB'), row(L('Édition des coefficients', 'Edition of the factors'), d.edition.id),
    before ? causes(item, other) : null,
    further(link('energy', L('Du besoin à l’énergie achetée', 'From the need to the energy bought'), L('la chaîne du chauffage, de l’eau chaude, du photovoltaïque', 'the chain of heating, hot water and photovoltaics')), follow(), yearView())
  ]
}

function final(item, other) {
  const { run } = item, a = run.report.finalEnergy.detail, names = carriers()
  return [
    p('Ce qui passe au compteur dans l’année pour les usages réglementés : chauffage, eau chaude, éclairage, ventilation. Ce n’est pas une facture : l’électroménager, les tarifs et les habitudes de la famille n’y sont pas.', 'What crosses the meter over the year for the regulated uses: heating, hot water, light, ventilation. It is not a bill: appliances, tariffs and the family’s habits are not in it.'),
    other?.run && computed(other.run.report.finalEnergy) ? moved('finalEnergy', item, other) : null,
    formula(L('Électricité du réseau + gaz naturel + bois', 'Grid electricity + natural gas + wood'), substitution(libraryExplain(run.report, 'finalEnergy').substitution)),
    Object.entries(imports(a.annual)).filter(([, entry]) => entry).map(([carrier, entry]) => row(names[carrier], n(entry.totalImported / 1000, 1) + ' kWh')),
    a.regulatedSelfConsumptionKWh > 0 ? row(L('Produit sur place et consommé, en plus', 'Produced on site and used, in addition'), n(a.regulatedSelfConsumptionKWh, 1) + ' kWh') : null,
    p('Une production exportée ne réduit pas les achats.', 'Exported production does not reduce purchases.', 'ui'),
    further(link('energy', L('Du besoin à l’énergie achetée', 'From the need to the energy bought'), L('usage par usage, mois par mois', 'use by use, month by month')), yearView())
  ]
}

// ---- The lines under them ---------------------------------------------------------------------

function part(line, item, other) {
  const { run } = item, { report } = run, { id, key, path, post } = line
  if (key) {
    const d = report.bbio.detail, area = d.referenceSurface.value, energy = d.annualEnergy[key] / 1000, need = d.components[key + 'Needs'], factor = key === 'lighting' ? 5 : 2
    const name = { heating: L('chauffage', 'heating'), cooling: L('refroidissement', 'cooling'), lighting: L('éclairage', 'lighting') }[key]
    return [
      key === 'heating' ? p('La chaleur à fournir pour tenir 19 °C quand la maison est occupée, une fois déduits le soleil et la chaleur des occupants.', 'The heat to supply to hold 19 °C when the house is occupied, once the sun and the occupants’ heat are deducted.')
        : key === 'cooling' ? p('La chaleur à évacuer pour ne pas dépasser la limite d’été, avec un refroidissement conventionnel, même si la maison n’a pas de climatiseur.', 'The heat to remove so as not to exceed the summer limit, with conventional cooling, even if the house has no air conditioner.')
          : p('L’électricité d’un éclairage conventionnel, là où la lumière du jour ne suffit pas.', 'The electricity of conventional lighting, where daylight is not enough.'),
      formula(L(`besoin de l’année ÷ surface habitable, puis × ${factor}`, `need over the year ÷ living area, then × ${factor}`),
        `${n(energy, 3)} kWh ÷ ${n(area, 2)} m² = ${n(need, 4)} ${perArea()}`, `${factor} × ${n(need, 4)} = ${n(d.weightedComponents[key], 4)} points`),
      p(`Le besoin de l’année est la somme des 8 760 puissances horaires de ${name} du calcul Th-B.`, `The need over the year is the sum of the 8,760 hourly ${name} powers of the Th-B calculation.`, 'ui'),
      sources('bbio', run), months(run, other?.run, key), key !== 'lighting' && other?.run ? causes(item, other) : null,
      key === 'lighting' ? further(yearView()) : further(follow(), heatView(), hourView(peakOf(run, key)))
    ]
  }
  if (id === 'lost' || id === 'gained' || path) {
    const budget = yearly(run), balance = report.heatBudget.annual
    if (!path) return [
      id === 'lost' ? p('Tout ce que la maison laisse sortir en un an, hiver et été ensemble. Perdre de la chaleur coûte en hiver et soulage en été : une ligne plus basse n’est donc pas toujours une bonne nouvelle.', 'Everything the house lets out in a year, winter and summer together. Losing heat costs in winter and relieves in summer: a lower line is therefore not always good news.')
        : p('Ce que le soleil et la vie dans la maison apportent sans chauffage. Le ciel froid peut rendre négative la part des parois opaques.', 'What the sun and life in the house bring without heating. The cold sky can make the opaque elements’ share negative.'),
      p('Les pertes, le chauffage, le froid et les apports s’équilibrent à chaque heure :', 'Losses, heating, cooling and gains balance every hour:', 'ui'),
      formula(L('apports + chauffage − froid − pertes − stockage = résidu', 'gains + heating − cooling − losses − storage = residual'),
        `${n(balance.gainsKWh, 1)} + ${n(balance.heatingKWh, 1)} − ${n(balance.coolingKWh, 1)} − ${n(balance.lossesKWh, 1)} − ${n(balance.storageKWh, 1)} ≈ ${n(balance.residualKWh, 3)} kWh`),
      p('Cette ligne est la somme des lignes en dessous. Le bilan du solveur peut ranger autrement les échanges avec le ciel et les vitrages.', 'This line is the sum of the lines below it. The solver’s balance may sort exchanges with the sky and the glazing differently.', 'ui'),
      reference(annex(318, L('bilan à trois nœuds, éq. 362–370', 'three-node balance, Eqs. 362–370'))), further(heatView(), follow())]
    const entry = budget.get(path), gained = line.parent === 'gained', sign = gained ? 1 : -1
    const was = other?.run && yearly(other.run)?.get(path)
    return [
      path === 'air' ? p('L’air neuf de la ventilation, les fuites de l’enveloppe et les fenêtres ouvertes les nuits d’été.', 'Fresh air from ventilation, leaks through the envelope and windows opened on summer nights.') : null,
      was ? h('p.moved', L('Par rapport à « ', 'Compared with “') + nameOf(other) + L(' » : ', '”: '), h('b', signed(sign * (entry.value - was.value), 0) + ' kWh'), '.') : null,
      h('div', entry.lines.map(part => row(lineName(part) + (part.attribution === 'pro-rata' ? L(' · au prorata', ' · pro rata') : ''), n(sign * entry.sign * over(part, year), 1) + ' kWh'))),
      entry.lines.some(part => part.attribution === 'pro-rata') ? p('Au prorata : les pertes des parois sont réparties selon leur conductance.', 'Pro rata: losses through the elements are split by conductance.', 'ui') : null,
      [...new Set(entry.lines.map(part => part.citation))].filter(Boolean).map(reference),
      further(heatView(), follow())]
  }
  if (line.parent === 'dh') return [
    id === 'dh.peak' ? p('La plus haute température ressentie pendant une heure occupée de la saison de confort. Elle combine l’air et les parois.', 'The highest felt temperature during an occupied hour of the comfort season. It combines the air and the surfaces.')
      : id === 'dh.outdoor' ? p('Le maximum de l’année météo d’été, qui contient une canicule. Ce n’est pas une prévision.', 'The peak of the summer weather year, which contains a heatwave. It is not a forecast.')
        : p('Nombre d’heures occupées, dans la saison de confort, où la température ressentie atteint la limite ou la dépasse.', 'Number of occupied hours, in the comfort season, when the felt temperature reaches or exceeds the limit.'),
    id === 'dh.peak' && hottest(run) !== undefined ? row(L('Cette heure', 'That hour'), stamp(hottest(run))) : null, sources('dh', run), further(follow(), link('summer', L('La saison chaude, jour par jour', 'The warm season, day by day'), L('puis trois jours à la loupe', 'then three days under the lens')))]
  if (post) {
    const d = report.cep.detail, names = carriers()
    const lines = Object.entries(d.byCarrier).filter(([, entry]) => entry.byPost[post])
    return [
      post === 'ecs' ? p('L’[[ecs|eau chaude]] des robinets et des douches. Elle ne dépend pas de l’isolation.', '[[ecs|Hot water]] for taps and showers. It does not depend on insulation.') : null,
      line.id.endsWith('.bought') ? p('Ce que le compteur enregistre pour cet usage, avant le coefficient d’énergie primaire.', 'What the meter records for this use, before the primary energy factor.')
        : [formula(L('achats de cet usage par m² × coefficient de l’énergie', 'purchases for this use per m² × factor of the carrier'), ...lines.map(([carrier, entry]) =>
          `${names[carrier]} : ${n(d.regulatoryFinal.byCarrier[carrier].importedByPost[post], 3)} × ${n(entry.factor, 2)} = ${n(entry.byPost[post], 3)} ${line.unit}`)), post === 'cooling' ? allowance(report) : null, sources('cep', run)],
      further(link('energy', L('Du besoin à l’énergie achetée', 'From the need to the energy bought'), L('usage par usage, mois par mois', 'use by use, month by month')), follow())]
  }
  return final(item, other)
}

function peakOf(run, key) {
  const series = run.curves.bbio?.[key]
  if (!series) return undefined
  let best = 0
  for (let hour = 1; hour < 8760; hour++) if (series[hour] > series[best]) best = hour
  return best
}

/** Why a run failed. The one message a reader's own weather file commonly raises is said in the page's language. */
function failure(message) {
  const rows = /must contain one header and 8760 hourly rows, got (\d+)/.exec(message)
  return rows ? h('p.warn', { role: 'alert' }, L(`Un fichier météo doit contenir une ligne de titres et 8 760 lignes horaires ; celui-ci a ${rows[1]} lignes en tout.`, `A weather file must hold one header line and 8,760 hourly lines; this one has ${rows[1]} lines in all.`))
    : [h('pre.error', { role: 'alert' }, message), h('p.ui', L('Ce message est donné tel quel : la bibliothèque de calcul écrit les siens en anglais.', 'This message is shown as the calculation library gives it.'))]
}

/** The explanation of one figure in one column. */
export function figurePanel(id, item) {
  const line = figureOf(id), value = valueIn(line, item), other = against(item)
  const box = h('div.explain')
  const kicker = h('p.kicker', (line.figure ? fullName(line) : line.label) + ' · ' + nameOf(item))
  if (item.kind === 'file') {
    fill(box, kicker, h('h2', value === undefined ? L('Non lu', 'Not read') : show(line, value) + ' ' + line.unit),
    h('p', value === undefined ? L('Le fichier ne donne pas ce chiffre, ou l’import ne le lit pas. Seuls le Bbio et ses trois besoins sont repris.', 'The file does not give this figure, or the import does not read it. Only Bbio and its three needs are read.')
      : L('Ce chiffre est écrit dans le fichier par le logiciel qui a fait l’étude. Il n’est pas recalculé.', 'This figure was written in the file by the software that made the study. It is not recalculated.')),
    value === undefined ? null : h('p.rseeStatement', statement(item.study, state.base.inputs.climate === 'csv')),
    h('button.ghost', { type: 'button', onclick: () => setFocus('@study', item.id) }, L('Ce qui a été lu dans le fichier', 'What was read from the file')))
    return box
  }
  const { run } = item
  if (!run) {
    fill(box, kicker, item.status === 'error'
      ? [h('h2', L('Cette maison n’a pas pu être calculée', 'This house could not be calculated')), h('p', L('La déclaration ou la météo ne convient pas au calcul. Le message ci-dessous dit pourquoi.', 'The declaration or the weather does not suit the calculation. The message below says why.')),
        failure(item.error),
        item.inputs.example === 'custom' ? h('button.ghost', { type: 'button', onclick: () => setFocus('@json', item.id) }, L('Corriger la déclaration', 'Correct the declaration')) : null]
      : item.status === 'files' ? [h('h2', L('Quels fichiers météo ?', 'Which weather files?')), h('button.primary', { type: 'button', onclick: () => setFocus('@weather', item.id) }, L('Choisir les fichiers', 'Choose the files'))]
        : [h('h2', L('L’année est en cours de calcul', 'The year is being calculated')), h('p', L('La maison est simulée heure par heure : 8 760 heures pour ses besoins, puis pour l’été, puis pour ses équipements. Quelques secondes.', 'The house is simulated hour by hour: 8,760 hours for its needs, then for summer, then for its equipment. A few seconds.'))])
    return box
  }
  if (value === undefined) {
    const root = rootOf(id)
    fill(box, kicker, h('h2', L('Pas de valeur', 'No value')), line.figure || !run.report[root] || !computed(run.report[root]) ? whyNodes(run.report[line.figure ? id : root], run.shell) : h('p', L('Cette ligne n’a pas de valeur pour cette maison.', 'This line has no value for this house.')))
    return box
  }
  const body = id === 'bbio' ? bbio(item, other) : id === 'dh' ? dh(item, other) : id === 'cep' || id === 'cepNr' ? primary(id, item, other) : id === 'finalEnergy' ? final(item, other) : part(line, item, other)
  const notes = line.figure && other?.run && other.kind === 'house' ? caveats(other.run, run) : []
  const limit = line.figure ? verdict(run).maxima[id] : undefined
  fill(box, kicker, h('h2', show(line, value) + ' ' + line.unit, limit ? h('span', { 'data-tone': limit.above ? 'over' : 'good' }, limit.above ? L(' · au-dessus du plafond de ', ' · above the ceiling of ') : L(' · sous le plafond de ', ' · under the ceiling of '), n(limit.maximum, line.digits)) : null), body, notes.map(note => h('p.ui', rich(note))))
  return box
}
