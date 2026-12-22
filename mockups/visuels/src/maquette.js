// The mock-up page: three figures, three distances, one year under every picture.
import { h, fill, tooltip } from './dom.js'
import { L, n, signed, rich, stamp, language, setLanguage, monthNames, monthStart, dayLabel } from '../../../examples/studio/i18n.js'
import { define, termKeys } from '../../../examples/studio/glossary.js'
import { periods, tally, over, lineName } from '../../../examples/studio/budget.js'
import { open as load, has, options } from './donnees.js'
import { flux } from './flux.js'
import { pistes, saison, chaude } from './courbes.js'
import { reseau, thermometre } from './heure.js'
import { energie, annuel, horaire } from './energie.js'
import { bande, peakOf, parMois, peindre, cles } from './bande.js'
import { titres, courts, groupes, mots, enCours, experiences } from './reglages.js'
import { animate, legal, rowOf, teintes, sum, monthOfDay } from './outils.js'

const $ = id => document.getElementById(id)
const phone = () => matchMedia('(max-width: 760px)').matches
const start = { fig: 'bbio', near: 0, house: 'base', side: 'after', period: 'year', hour: undefined, delta: false, panel: '', exp: '', guess: undefined, sheet: '', rank: 'bbio' }
const state = { ...start }
let sheetShown = '', base, now, picture, strip, stopReplay, pictureKey

// ---- The address keeps the state, so every screen of the mock-up has a link.
const keys = ['fig', 'near', 'house', 'side', 'period', 'hour', 'delta', 'panel', 'exp', 'guess', 'sheet', 'rank']
function readAddress() {
  const query = new URLSearchParams(location.hash.slice(1))
  Object.assign(state, start)
  for (const key of keys) if (query.has(key)) { const v = query.get(key); state[key] = v === 'true' ? true : v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v }
  if (query.has('l')) setLanguage(query.get('l'))
  if (!has(state.house)) state.house = 'base'
}
function writeAddress() {
  const query = new URLSearchParams()
  for (const key of keys) if (state[key] !== start[key] && state[key] !== undefined) query.set(key, state[key])
  query.set('l', language())
  history.pushState(null, '', '#' + query)
}
async function go(patch, silent) {
  stopReplay?.()
  tooltip()
  const wasNear = state.near, wasFig = state.fig
  Object.assign(state, patch)
  if (patch.fig && patch.fig !== wasFig) { if (patch.near === undefined) state.near = 0; if (patch.hour === undefined) state.hour = undefined; state.period = 'year'; if (state.exp !== 'done') { state.exp = ''; state.guess = undefined } }
  if (state.near && state.hour === undefined) state.hour = notable(state.fig)
  if (!silent) writeAddress()
  await draw()
  if (phone() && (patch.fig || patch.near !== undefined && patch.near !== wasNear)) $('scene').scrollIntoView({ block: 'start', behavior: 'smooth' })
}
/** The hour worth opening first: the hottest one for DH, the largest need or purchase otherwise. */
function notable(fig, item = now ?? base) {
  const series = { bbio: item.s.bHeat, dh: item.s.dEx, cep: item.s.eHeat }[fig] ?? item.s.bHeat
  let best = 0
  if (fig === 'cep') { // the coldest day, then its largest heating purchase
    let cold = Infinity, start = 0
    for (let day = 1; day < 364; day++) { const mean = sum(item.s.eOut, rowOf(day, 0), rowOf(day, 0) + 24); if (mean < cold) { cold = mean; start = rowOf(day, 0) } }
    best = start
    for (let i = start; i < start + 24; i++) if (series[i] > series[best]) best = i
    return best
  }
  for (let i = 0; i < 8760; i++) if (series[i] > series[best]) best = i
  return best
}

const names = () => ({ bbio: [L('Besoin du bâti', 'Need of the fabric'), 'Bbio', 'points'], dh: [L('Inconfort d’été', 'Summer discomfort'), 'DH', '°C·h'], cep: [L('Énergie primaire', 'Primary energy'), 'Cep', L('kWhep/m²·an', 'kWhep/m²·yr')] })
const digits = { bbio: 1, dh: 0, cep: 1 }
const shown = () => state.side === 'before' ? base : now
const ref = () => now !== base && state.side !== 'before' ? base : undefined
const over100 = item => ['bbio', 'dh', 'cep'].filter(key => item.figures[key] > item.limits[key])
const changeWords = () => { const [key] = state.house.split(':'), id = state.house.slice(key.length + 1); return { key, title: titres()[key], from: mots(key, enCours('base', key)), to: mots(key, id) } }

// ---- Header, verdict and the three figures
function header() {
  fill($('tete'), h('a.marque', { href: '#', onclick: event => { event.preventDefault(); go({ ...start }) } }, h('b', 'Atelier Th-BCE'), h('span', L('comprendre le calcul RE2020 sur une maison', 'understand the RE2020 calculation on one house'))),
    h('nav', h('a.retourCouverture', { href: 'index.html' }, L('Maquette', 'Mock-up')), h('button.lien', { type: 'button', onclick: () => go({ sheet: 'glossaire' }) }, L('Glossaire', 'Glossary')), h('button.lien', { type: 'button', onclick: () => go({ sheet: 'fichier' }) }, L('Fichiers', 'Files')),
      h('div.seg', { role: 'group', 'aria-label': 'Langue · Language' }, ['fr', 'en'].map(code => h('button', { type: 'button', 'aria-pressed': String(language() === code), onclick: () => { setLanguage(code); picture = undefined; go({}) } }, code.toUpperCase())))))
}
function verdict() {
  const item = shown(), failed = over100(item), { bbio, dh, cep } = { bbio: 'Bbio', dh: 'DH', cep: 'Cep' }
  const nr = item.figures.cepNr > item.limits.cepNr
  const words = [...failed.map(key => ({ bbio, dh, cep })[key]), nr ? 'Cep,nr' : ''].filter(Boolean).join(', ').replace(/, ([^,]+(?:,nr)?)$/, L(' et ', ' and ') + '$1')
  const many = failed.length + nr > 1, title = failed.length || nr ? L(`Cette maison dépasse ${many ? 'ses plafonds' : 'son plafond'} de ${words}`, `This house exceeds its ${words} ceiling${many ? 's' : ''}`) : L('Cette maison passe sous ses trois plafonds', 'This house stays under its three ceilings')
  const changed = now !== base && changeWords()
  fill($('verdict'), h('h1', title),
    changed ? h('div.modif', h('span', changed.key === 'system' ? null : h('b', changed.title), ' ', h('s', changed.from[0]), ' → ', changed.to[0]), h('div.seg', { role: 'group', 'aria-label': L('Maison montrée', 'House shown') }, [['before', L('Avant', 'Before')], ['after', L('Après', 'After')]].map(([side, label]) =>
      h('button', { type: 'button', 'aria-pressed': String((state.side === 'before') === (side === 'before')), onclick: () => go({ side }) }, label))), h('button.lien', { type: 'button', onclick: () => go({ house: 'base', side: 'after', delta: false, exp: '', guess: undefined }) }, L('Annuler', 'Undo')))
      : h('p', L('Exemple à Tours, 76 m². Outil non officiel, sans valeur d’attestation. ', 'Example in Tours, 76 m². Unofficial tool, certifies nothing. '), h('button.lien', { type: 'button', onclick: () => go({ sheet: 'origine' }) }, L('Origine et limites', 'Origin and limits'))))
}
function gauge(key, item, live) {
  const limit = item.limits[key], before = ref()?.figures[key], top = Math.max(limit * 1.25, item.figures[key] * 1.04, (before ?? 0) * 1.04)
  const value = live ?? item.figures[key], pct = v => 100 * Math.min(1, v / top) + '%'
  return h('div.jauge', h('i', { class: value > limit ? 'trop' : '', style: { width: pct(value) } }), before !== undefined ? h('i.avant', { style: { left: pct(before) } }) : null, h('i.plafond', { style: { left: pct(limit) } }))
}
function tabs() {
  const item = shown(), before = ref()
  fill($('onglets'), ['bbio', 'dh', 'cep'].map(key => {
    const [name, short, unit] = names()[key], value = item.figures[key], limit = item.limits[key], d = before ? value - before.figures[key] : 0
    return h('button.onglet', { type: 'button', role: 'tab', id: 'o-' + key, 'aria-selected': String(state.fig === key), onclick: () => go({ fig: key }) },
      h('span.oNom', name, h('small', short)), h('span.oVal', h('b', { id: 'v-' + key }, n(value, digits[key])), before && Math.abs(d) >= 0.5 * 10 ** -digits[key] ? h('em', signed(d, digits[key])) : null),
      gauge(key, item), h('span.oEtat', { class: value > limit ? 'trop' : '' }, h('b', value > limit ? L('Dépasse ', 'Exceeds ') : L('Sous ', 'Under ')), L('le plafond de ', 'the ceiling of ') + n(limit, digits[key]), h('small', ' ' + unit)))
  }), h('button.onglet.quoi', { type: 'button', role: 'tab', 'aria-selected': String(state.fig === 'quoi'), onclick: () => go({ fig: 'quoi', rank: state.fig === 'quoi' ? state.rank : state.fig }) }, h('span.oNom', L('Ce qui compte le plus', 'What matters most')), miniature(), h('span.oEtat', runs() + L(' calculs, classés', ' runs, ranked'))))
}
/** The fourth tab carries a small version of its own picture: the reach of each setting on Bbio. */
const runs = () => 1 + Object.values(options).reduce((acc, list) => acc + list.length - 1, 0)
function miniature() {
  const rows = ranking('bbio').slice(0, 6), top = Math.max(...rows.map(row => row.high)), low = Math.min(...rows.map(row => row.low))
  return h('span.mini', { 'aria-hidden': 'true' }, rows.map(row => h('i', { style: { left: 100 * (row.low - low) / (top - low) + '%', width: 100 * (row.high - row.low) / (top - low) + '%' } })))
}

// ---- The stage
const stageHead = (title, lead, tools) => h('header.sTete', h('div', h('h2', title), h('p', rich(lead))), tools)
function distance() {
  const label = [L('L’année', 'The year'), L('Trois jours', 'Three days'), L('Une heure', 'One hour')]
  return h('div.distance', h('span', L('De plus en plus près', 'Closer and closer')), h('div.seg', { role: 'group', 'aria-label': L('Distance', 'Distance') }, label.map((text, near) => h('button', { type: 'button', 'aria-pressed': String(state.near === near), onclick: () => go({ near }) }, text))))
}
const kwh = v => n(v, 0) + ' kWh'
const windowOf = hour => { const [day] = legal(hour); const first = Math.max(0, Math.min(362, day - 1)); return [first, rowOf(first, 0)] }

function stage() {
  const root = $('image'), item = shown(), before = ref(), narrow = phone(), W = narrow ? 358 : 1100
  root.dataset.fig = state.fig; root.dataset.near = state.near
  const keep = state.fig === 'bbio' && state.near === 0 && picture && pictureKey === language() + narrow
  if (!keep) picture = undefined
  if (state.fig === 'quoi') return fill(root, ...ranked(narrow))
  const step = by => h('button.rond', { type: 'button', 'aria-label': by > 0 ? L('Suivant', 'Next') : L('Précédent', 'Previous'), onclick: () => go({ hour: Math.max(24, Math.min(8735, state.hour + by)) }) }, by > 0 ? '›' : '‹')
  const jumps = list => h('div.sauts', step(state.near === 1 ? -24 : -1), step(state.near === 1 ? 24 : 1), list.map(([label, hour]) => h('button.puce', { type: 'button', 'aria-pressed': String(state.hour === hour), onclick: () => go({ hour }) }, label)))
  if (state.fig === 'bbio' && state.near === 0) {
    const list = [...periods()].reverse(), picked = typeof state.period === 'number' ? [state.period] : list.find(([id]) => id === state.period)[2]
    const paths = tally(item.budget, picked), v = id => paths.find(path => path.id === id).value
    const when = typeof state.period === 'number' ? L('En ' + monthNames()[state.period], 'In ' + monthNames()[state.period]) : state.period === 'year' ? L('En un an', 'In a year') : state.period === 'winter' ? L('D’octobre à avril', 'From October to April') : L('De juin à septembre', 'From June to September')
    const free = ['sun', 'opaque', 'internal'].reduce((acc, id) => acc + Math.max(0, v(id)), 0), hot = v('heating'), cool = -v('cooling')
    const needs = hot >= 1 && cool >= 1 ? L(`il manque **${kwh(hot)}** pour tenir 19 °C l’hiver, et **${kwh(cool)}** sont de trop l’été`, `**${kwh(hot)}** are missing to hold 19 °C in winter, and **${kwh(cool)}** are too much in summer`)
      : hot >= 1 ? L(`il manque **${kwh(hot)}** pour tenir 19 °C`, `**${kwh(hot)}** are missing to hold 19 °C`) : cool >= 1 ? L(`**${kwh(cool)}** sont de trop pour rester à 26 °C`, `**${kwh(cool)}** are too much to stay at 26 °C`) : L('la maison n’a besoin de rien', 'the house needs nothing')
    const lead = L(`${when}, soleil et occupants apportent ${kwh(free)}. ${needs[0].toUpperCase() + needs.slice(1)}. Le Bbio compte ce [[need|besoin]].`, `${when}, sun and occupants bring in ${kwh(free)}. ${needs[0].toUpperCase() + needs.slice(1)}. Bbio counts this [[need|need]].`)
    const tools = h('div.sOutils', distance(), h('div.seg.fin', { role: 'group', 'aria-label': L('Période', 'Period') }, [...list.map(([id, label]) => h('button', { type: 'button', 'aria-pressed': String(state.period === id), onclick: () => go({ period: id }) }, id === 'winter' ? L('Hiver', 'Winter') : id === 'year' ? L('12 mois', '12 months') : label)), typeof state.period === 'number' ? h('button', { type: 'button', 'aria-pressed': 'true' }, monthNames()[state.period]) : null]))
    const head = stageHead(L('D’où vient la chaleur, par où elle part', 'Where heat comes from, where it goes'), lead, tools)
    if (!picture) { picture = flux({ narrow, onPick: key => go({ panel: key, exp: state.exp === 'done' ? 'done' : '' }) }); pictureKey = language() + narrow }
    picture.show(item, picked, before, now !== base ? [state.side === 'before' ? now : base] : [])
    const top = picture.ramp()[0]
    fill(root, head, h('div.cadreImage', picture.svg, h('div.echelle', h('span', narrow ? L('Chaleur perdue par m²', 'Heat lost per m²') : L('Couleur de la maison : chaleur perdue par m²', 'Colour of the house: heat lost per m²')), h('i'), h('span', n(top, 0) + ' kWh/m²'))), total(item))
    return
  }
  if (state.fig === 'dh' && state.near === 0) {
    const chart = saison({ W, H: narrow ? 300 : 352, house: item, before, hour: state.hour ?? notable('dh', item), narrow, onPick: hour => go({ near: 1, hour }) })
    picture = { grow: chart.grow, season: true }
    fill(root, stageHead(L('Quand la maison devient trop chaude', 'When the house gets too hot'), L(`Sans climatisation, avec une canicule. Chaque heure occupée au-dessus de la [[adaptive|limite de confort]] ajoute ses degrés de trop : **${n(item.dh.hours, 0)} heures**, **${n(item.figures.dh, 0)} °C·h**.`, `No air conditioning, with a heatwave. Each occupied hour above the [[adaptive|comfort limit]] adds its excess degrees: **${n(item.dh.hours, 0)} hours**, **${n(item.figures.dh, 0)} °C·h**.`), h('div.sOutils', distance())), h('div.cadreImage', chart.svg), total(item))
    return
  }
  if (state.fig === 'cep' && state.near === 0) {
    const f = annuel(item), others = now !== base ? [annuel(base), annuel(now)] : [], pump = item.inputs.system === 'typical'
    const air = Math.max(0, f.given - f.heat) + Math.max(0, f.charge - f.ecs)
    fill(root, stageHead(L('Ce qui est acheté, ce qui devient chaleur', 'What is bought, what becomes heat'), pump ? L(`La maison achète **${n(item.figures.final, 0)} kWh** d’électricité par an. La pompe à chaleur en tire ${n((f.given + f.charge) / 1000, 0)} kWh de chaleur : le reste, ${n(air / 1000, 0)} kWh, vient de l’air extérieur.`, `The house buys **${n(item.figures.final, 0)} kWh** of electricity a year. The heat pump turns it into ${n((f.given + f.charge) / 1000, 0)} kWh of heat: the rest, ${n(air / 1000, 0)} kWh, comes from the outside air.`)
      : L(`La maison achète **${n(item.figures.final, 0)} kWh** d’électricité par an. Sans pompe à chaleur, un kWh de chaleur coûte un kWh acheté.`, `The house buys **${n(item.figures.final, 0)} kWh** of electricity a year. Without a heat pump, one kWh of heat costs one kWh bought.`), h('div.sOutils', distance())), h('div.cadreImage', energie({ narrow, f, scaleWith: others, pump, before: before && annuel(before) })), total(item))
    return
  }
  const s = item.s, b = before?.s, hour = state.hour, [first, from] = windowOf(hour), v = (key, plus = 0) => r => s[key][r] + plus, w = key => b && (r => b[key][r])
  const open = target => go({ near: 2, hour: target }), H = narrow
  const range = dayLabel(first) + L(' au ', ' to ') + dayLabel(first + 2)
  if (state.near === 1) {
    let chart, title, lead, list
    if (state.fig === 'bbio') {
      const hot = sum(s.bHeat, from, from + 72) / 1000, cool = sum(s.bCool, from, from + 72) / 1000
      title = hot >= cool ? L('Le chauffage comble ce qui manque', 'Heating fills what is missing') : L('Le froid retire ce qui est de trop', 'Cooling removes the excess')
      lead = L(`Du ${range}. En pointillé, la température que la maison prendrait seule à chaque heure. L’écart avec la température tenue est le besoin : ${hot >= cool ? `**${n(hot, 1)} kWh** de chauffage` : `**${n(cool, 1)} kWh** de froid`}.`, `${range}. Dashed: the temperature the house would take on its own at each hour. The gap to the temperature held is the need: ${hot >= cool ? `**${n(hot, 1)} kWh** of heating` : `**${n(cool, 1)} kWh** of cooling`}.`)
      list = [[L('Le plus de chauffage', 'Most heating'), notable('bbio', item)], [L('Le plus de froid', 'Most cooling'), s.bCool.indexOf(Math.max(...s.bCool))]]
      chart = pistes({ W, from, count: 72, hour, onPick: open, narrow: H, lanes: [
        { title: L('Dans la maison', 'In the house'), unit: '°C', height: H ? 130 : 142, lines: [{ name: L('seule', 'on its own'), v: v('bFree'), colour: teintes.gris, dash: true }, { name: L('tenue', 'held'), v: v('bOp'), was: w('bOp'), colour: teintes.ressentie, width: 2.6 }],
          fill: { a: r => s.bFree[r], b: r => s.bOp[r], when: r => s.bHeat[r] > 0 || s.bCool[r] > 0, colour: r => s.bHeat[r] > 0 ? '#e6c6bc' : '#cbdae8' } },
        { title: L('Besoin', 'Need'), unit: 'W', digits: 0, height: H ? 64 : 66, zero: true, stacks: [{ name: L('chauffage', 'heating'), v: v('bHeat'), colour: teintes.chauffage }, { name: L('froid', 'cooling'), v: v('bCool'), colour: teintes.froid }], wasTotal: b && (r => b.bHeat[r] + b.bCool[r]) },
        { title: L('Dehors', 'Outside'), unit: '°C', height: H ? 40 : 40, lines: [{ tip: L('Dehors', 'Outside'), v: v('bOut'), colour: teintes.froid }] },
        { title: L('Soleil entré par les fenêtres', 'Sun through the windows'), unit: 'W', digits: 0, height: H ? 36 : 36, zero: true, stacks: [{ tip: L('Soleil', 'Sun'), v: r => Math.max(0, s.bSun[r]), colour: teintes.soleil }], wasTotal: b && (r => Math.max(0, b.bSun[r])) }] })
    } else if (state.fig === 'dh') {
      const add = sum(s.dEx, from, from + 72), was = b && sum(b.dEx, from, from + 72)
      title = L('La chaleur en trop, heure par heure', 'The excess heat, hour by hour')
      lead = L(`Du ${range}. L’orange est ce que le DH additionne : **${n(add, 0)} °C·h** en trois jours${was !== undefined ? `, contre ${n(was, 0)} avant` : ''}. En gris, les heures non comptées, quand le logement est supposé vide.`, `${range}. Orange is what DH adds up: **${n(add, 0)} °C·h** in three days${was !== undefined ? `, against ${n(was, 0)} before` : ''}. Grey hours are not counted: the dwelling is assumed empty.`)
      list = [[L('L’heure la plus chaude', 'The hottest hour'), notable('dh', base)]]
      chart = pistes({ W, from, count: 72, hour, onPick: open, narrow: H, off: r => s.dCount[r] !== 3, lanes: [
        { title: L('Température', 'Temperature'), unit: '°C', off: true, height: H ? 170 : 196, lines: [{ name: L('dehors', 'outside'), v: v('dOut'), colour: teintes.froid, width: 1.4 }, { name: L('masse', 'mass'), v: v('dMass'), colour: '#7d7297', width: 1.6 }, { name: L('limite', 'limit'), v: v('dLim'), colour: teintes.encre, dash: true }, { name: L('ressentie', 'felt'), v: v('dOp'), was: w('dOp'), colour: teintes.ressentie, width: 2.8 }],
          fill: { a: r => s.dOp[r], b: r => s.dLim[r], when: r => s.dEx[r] > 0, colour: '#e6c0a5' }, note: r => s.dEx[r] > 0 ? '+' + n(s.dEx[r], 1) + ' °C·h' : s.dCount[r] === 3 ? '' : L('Heure non comptée', 'Hour not counted') },
        { title: L('Soleil entré par les fenêtres', 'Sun through the windows'), unit: 'W', digits: 0, height: 42, zero: true, stacks: [{ tip: L('Soleil', 'Sun'), v: v('dSun'), colour: teintes.soleil }], wasTotal: w('dSun') },
        { title: L('Fenêtres ouvertes', 'Open windows'), unit: 'm²', height: 42, zero: true, stacks: [{ tip: L('Ouverture', 'Opening'), v: v('dOpen'), colour: '#8fadc9' }], wasTotal: w('dOpen') }] })
    } else {
      const uses = [['eHeat', L('chauffage', 'heating'), teintes.chaud], ['eWater', L('eau chaude', 'hot water'), teintes.eau], ['eLight', L('éclairage', 'lighting'), teintes.lumiere], ['eVent', L('ventilation', 'ventilation'), teintes.air]]
      const all = r => s.eHeat[r] + s.eWater[r] + s.eLight[r] + s.eVent[r] + s.eDist[r], bought = Array.from({ length: 72 }, (_, i) => all(from + i)).reduce((x, y) => x + y, 0) / 1000, pump = item.inputs.system === 'typical'
      title = L('Quand la maison achète', 'When the house buys')
      lead = pump ? L(`Du ${range} : **${n(bought, 1)} kWh** achetés. Plus il fait froid dehors, plus il faut chauffer, et moins la pompe à chaleur rend par kWh acheté ([[cop|COP]]).`, `${range}: **${n(bought, 1)} kWh** bought. The colder it is outside, the more heat is needed, and the less the heat pump returns per kWh bought ([[cop|COP]]).`)
        : L(`Du ${range} : **${n(bought, 1)} kWh** achetés, sans pompe à chaleur.`, `${range}: **${n(bought, 1)} kWh** bought, without a heat pump.`)
      list = [[L('Le jour le plus froid', 'The coldest day'), notable('cep', base)], [L('Un jour d’été', 'A summer day'), rowOf(200, 8)]]
      chart = pistes({ W, from, count: 72, hour, onPick: open, narrow: H, lanes: [
        { title: L('Acheté', 'Bought'), unit: 'Wh', digits: 0, height: H ? 150 : 170, zero: true, stacks: uses.map(([key, name, colour]) => ({ name, v: v(key), colour })), wasTotal: b && (r => b.eHeat[r] + b.eWater[r] + b.eLight[r] + b.eVent[r] + b.eDist[r]) },
        { title: L('Dehors', 'Outside'), unit: '°C', height: 48, lines: [{ tip: L('Dehors', 'Outside'), v: v('eOut'), colour: teintes.froid }] },
        ...pump ? [{ title: L('Chaleur donnée par kWh acheté (COP)', 'Heat given per kWh bought (COP)'), unit: '', height: 48, zero: true, stacks: [{ tip: 'COP', v: v('eCop'), colour: '#9db6cc' }] }] : []] })
    }
    fill(root, stageHead(title, lead, h('div.sOutils', distance(), jumps(list))), h('div.cadreImage', chart.svg))
    return
  }
  // One hour: its picture on the left, its day on the right.
  const day = rowOf(legal(hour)[0], 0), at = stamp(hour, true).replace(' · ', L(', ', ', ')), choose = target => go({ hour: target }), wide = narrow ? 358 : 400
  let left, right, lead, list, title
  if (state.fig === 'bbio') {
    const need = s.bHeat[hour] > 0 ? (s.bOp[hour - 1] < 17.5 && s.bOp[hour] > 18.9 ? L('Les occupants rentrent, la consigne remonte à 19 °C : ', 'The occupants come home, the setpoint goes back to 19 °C: ') : L(`Pour tenir ${n(s.bOp[hour], 0)} °C : `, `To hold ${n(s.bOp[hour], 0)} °C: `)) + L(`**${n(s.bHeat[hour], 0)} W** de chauffage.`, `**${n(s.bHeat[hour], 0)} W** of heating.`) : s.bCool[hour] > 0 ? L(`Pour rester à 26 °C, il faut retirer **${n(s.bCool[hour], 0)} W**.`, `Staying at 26 °C means removing **${n(s.bCool[hour], 0)} W**.`) : L('**Aucun besoin** : la température reste entre les deux consignes.', '**No need**: the temperature stays between the two setpoints.')
    title = at; lead = L(`Le calcul réduit la maison à [[nodes|trois températures]] reliées entre elles. Seule, elle serait à ${n(s.bFree[hour], 1)} °C. ${need}`, `The calculation reduces the house to [[nodes|three linked temperatures]]. On its own it would be at ${n(s.bFree[hour], 1)} °C. ${need}`)
    list = [[L('Le plus de chauffage', 'Most heating'), notable('bbio', item)], [L('Le plus de froid', 'Most cooling'), s.bCool.indexOf(Math.max(...s.bCool))]]
    left = reseau(item, hour, narrow)
    right = pistes({ W: wide, from: day, count: 24, hour, onPick: choose, narrow: true, lanes: [
      { title: L('Ce jour-là', 'That day'), unit: '°C', height: 130, lines: [{ name: L('dehors', 'outside'), v: v('bOut'), colour: teintes.froid }, { name: L('seule', 'on its own'), v: v('bFree'), colour: teintes.gris, dash: true }, { name: L('tenue', 'held'), v: v('bOp'), was: w('bOp'), colour: teintes.ressentie, width: 2.6 }] },
      { title: L('Besoin', 'Need'), unit: 'W', digits: 0, height: 70, zero: true, stacks: [{ name: L('chauffage', 'heating'), v: v('bHeat'), colour: teintes.chauffage }, { name: L('froid', 'cooling'), v: v('bCool'), colour: teintes.froid }], wasTotal: b && (r => b.bHeat[r] + b.bCool[r]) }] })
  } else if (state.fig === 'dh') {
    const excess = s.dEx[hour], counted = s.dCount[hour] === 3, wind = s.dOpen[hour] > 0.05 ? s.dOut[hour] > s.dAir[hour] ? L(` Les fenêtres sont ouvertes, mais l’air du dehors est plus chaud que celui de la maison : il la réchauffe.`, ` The windows are open, but the air outside is hotter than the air in the house: it warms it up.`) : L(` Les fenêtres ouvertes font entrer ${n(s.dFlow[hour], 0)} m³ d’air plus frais par heure.`, ` The open windows bring in ${n(s.dFlow[hour], 0)} m³ of cooler air per hour.`) : L(' Les fenêtres sont fermées.', ' The windows are closed.')
    title = at; lead = (counted ? excess > 0 ? L(`Cette heure ajoute **${n(excess, 2)} °C·h** au DH.`, `This hour adds **${n(excess, 2)} °C·h** to DH.`) : L('La maison reste sous la limite : cette heure n’ajoute rien.', 'The house stays below the limit: this hour adds nothing.') : L('Cette heure n’est pas comptée : logement supposé vide, ou hors saison.', 'This hour is not counted: the dwelling is assumed empty, or it is out of season.')) + wind
    list = [[L('L’heure la plus chaude', 'The hottest hour'), notable('dh', base)]]
    left = thermometre(item, hour, narrow, before)
    right = pistes({ W: wide, from: day, count: 24, hour, onPick: choose, narrow: true, off: r => s.dCount[r] !== 3, lanes: [
      { title: L('Ce jour-là', 'That day'), unit: '°C', off: true, height: 150, lines: [{ name: L('dehors', 'outside'), v: v('dOut'), colour: teintes.froid, width: 1.4 }, { name: L('limite', 'limit'), v: v('dLim'), colour: teintes.encre, dash: true }, { name: L('ressentie', 'felt'), v: v('dOp'), was: w('dOp'), colour: teintes.ressentie, width: 2.8 }], fill: { a: r => s.dOp[r], b: r => s.dLim[r], when: r => s.dEx[r] > 0, colour: '#e6c0a5' } },
      { title: L('Fenêtres ouvertes', 'Open windows'), unit: 'm²', height: 56, zero: true, stacks: [{ tip: L('Ouverture', 'Opening'), v: v('dOpen'), colour: '#8fadc9' }] }] })
  } else {
    const f = horaire(item, hour), pump = item.inputs.system === 'typical', eaten = f.heat + f.ecs + f.light + f.vent
    title = at; lead = L(`Il fait ${n(s.eOut[hour], 1)} °C dehors. La maison achète **${n(eaten, 0)} Wh** pendant cette heure.`, `It is ${n(s.eOut[hour], 1)} °C outside. The house buys **${n(eaten, 0)} Wh** during this hour.`) + (pump && f.heat > 0 && s.eCop[hour] > 0 ? L(` Pour le chauffage, la pompe à chaleur rend ${n(s.eCop[hour], 1)} kWh par kWh acheté.`, ` For heating, the heat pump returns ${n(s.eCop[hour], 1)} kWh per kWh bought.`) : '')
    if (f.given > f.useful * 1.1 + 50) lead += L(` Les pièces n’en demandent que ${n(f.useful, 0)} Wh : le reste rattrape des heures où la pompe n’a pas suffi.`, ` The rooms only ask for ${n(f.useful, 0)} Wh: the rest catches up on hours when the pump was not enough.`)
    else if (f.useful > f.given * 1.1 + 50) lead += L(` Les pièces demandent ${n(f.useful, 0)} Wh, plus qu’elle ne peut donner : le manque est reporté aux heures suivantes.`, ` The rooms ask for ${n(f.useful, 0)} Wh, more than it can give: the shortfall is carried to the next hours.`)
    list = [[L('Le jour le plus froid', 'The coldest day'), notable('cep', base)], [L('Un jour d’été', 'A summer day'), rowOf(200, 8)]]
    left = energie({ narrow, f, pump, unit: 'Wh' })
    right = undefined
  }
  fill(root, stageHead(title, lead, h('div.sOutils', distance(), jumps(list))), h('div.cadreImage' + (right ? '.deux' : ''), left, right ? right.svg : null))
}

/** Under each yearly picture: the hours added up, against the ceiling. */
function total(item) {
  const limit = item.limits[state.fig], before = ref()?.figures[state.fig], value = item.figures[state.fig]
  let parts, formula, marks = [[limit, L('plafond ', 'ceiling ') + n(limit, digits[state.fig])]]
  if (state.fig === 'bbio') {
    const { heatingNeeds: a, coolingNeeds: b, lightingNeeds: c } = item.needs, p = item.points
    parts = [[p.heating, teintes.chauffage, L('chauffage', 'heating'), `2 × ${n(a, 1)}`], [p.cooling, teintes.froid, L('froid', 'cooling'), `2 × ${n(b, 1)}`], [p.lighting, teintes.soleil, L('éclairage', 'lighting'), `5 × ${n(c, 1)}`]]
    formula = L('Bbio, en points : chaque kWh/m² de chauffage ou de froid compte double, l’éclairage cinq fois', 'Bbio, in points: each kWh/m² of heating or cooling counts double, lighting five times')
  } else if (state.fig === 'dh') {
    const by = parMois('dh', item), best = by.indexOf(Math.max(...by)), rest = value - by[best]
    parts = [[by[best], teintes.chaud, monthNames()[best], n(by[best], 0)], [rest, '#e3c3ab', L('autres mois', 'other months'), n(rest, 0)]]
    formula = L('DH, en °C·h : un degré de trop pendant une heure compte 1', 'DH, in °C·h: one degree too many for one hour counts 1')
    marks = [[item.energy.low, L('confort ', 'comfort ') + n(item.energy.low, 0)], ...marks]
  } else {
    const post = item.energy.posts
    parts = [[post.heating, teintes.chaud, L('chauffage', 'heating'), n(post.heating, 1)], [post.ecs, teintes.eau, L('eau chaude', 'hot water'), n(post.ecs, 1)], [post.lighting, teintes.lumiere, L('éclairage', 'lighting'), n(post.lighting, 1)], [post.ventilationAuxiliary + post.distributionAuxiliary, teintes.air, L('ventilation', 'fans'), n(post.ventilationAuxiliary + post.distributionAuxiliary, 1)], [post.cooling, '#9db6cc', L('forfait d’été', 'summer allowance'), n(post.cooling, 1)]].filter(part => part[0] > 0.05)
    formula = L(`Cep : ${n(item.figures.final, 0)} kWh achetés ÷ ${n(item.area, 0)} m² × ${n(item.energy.factor, 1)}${item.energy.allowance ? `, plus un [[forfait|forfait]] de ${n(post.cooling, 1)} parce que le DH dépasse ${n(item.energy.low, 0)}` : ''}`, `Cep: ${n(item.figures.final, 0)} kWh bought ÷ ${n(item.area, 0)} m² × ${n(item.energy.factor, 1)}${item.energy.allowance ? `, plus an [[forfait|allowance]] of ${n(post.cooling, 1)} because DH exceeds ${n(item.energy.low, 0)}` : ''}`)
    marks = [[item.limits.cepNr, L('plafond Cep,nr ', 'Cep,nr ceiling ') + n(item.limits.cepNr, 1)], [limit, L('Cep ', 'Cep ') + n(limit, 1)]]
  }
  const top = Math.max(limit, value, before ?? 0) * (phone() ? 1.3 : 1.16), pct = x => 100 * x / top + '%', near = marks.map(([x]) => x).find(x => x > value && x - value < top * (phone() ? 0.17 : 0.075)) ?? value
  return h('section.somme', h('p', rich(formula)), h('div.sBarre', { role: 'img', 'aria-label': n(value, digits[state.fig]) + ' / ' + n(limit, digits[state.fig]) },
    h('div.sParts', { id: 'parts', style: { width: pct(value) } }, parts.map(([size, colour, name, calc]) => h('i', { style: { flex: size + ' 0 0', background: colour }, title: name + ' · ' + calc }, size / top > (phone() ? 0.32 : 0.075) ? h('span', name + ' ', h('b', calc)) : size / top > 0.045 ? h('b', phone() ? '' : calc) : null))),
    h('strong', { id: 'cumul', style: { left: pct(near) } }, '= ' + n(value, digits[state.fig])),
    before !== undefined ? h('span.sAvant', { style: { left: pct(before) }, title: L('avant ', 'before ') + n(before, digits[state.fig]) }) : null,
    marks.map(([x, label]) => h('span.sPlafond', { style: { left: pct(x) } }, h('em', label)))))
}

// ---- What matters most: every setting as the stretch its options cover on one figure
function ranking(fig) {
  return Object.entries(options).map(([key, list]) => {
    const dots = list.map(option => ({ id: option.id, value: option.figures[fig], share: option.figures[fig] / option.limits[fig], limit: option.limits[fig] }))
    const shares = dots.map(dot => dot.share)
    return { key, dots, low: Math.min(...shares), high: Math.max(...shares) }
  }).sort((a, b) => (b.high - b.low) - (a.high - a.low))
}
function ranked(narrow) {
  const fig = state.rank === 'quoi' ? 'bbio' : state.rank, rows = ranking(fig).filter(row => row.high - row.low > 0.001), still = ranking(fig).filter(row => row.high - row.low <= 0.001), home = base.figures[fig] / base.limits[fig]
  const top = Math.max(...rows.map(row => row.high)) * 1.04, low = Math.min(...rows.map(row => row.low)) - 0.13 * (Math.max(...rows.map(row => row.high)) - Math.min(...rows.map(row => row.low))), pct = x => 100 * (x - low) / (top - low) + '%'
  const [name, short, unit] = names()[fig]
  const head = stageHead(L(`Ce qui fait bouger le ${short}`, `What moves ${short}`), L(`Un point est la maison d’exemple avec un seul réglage changé, l’année entière recalculée. Plus une ligne est longue, plus ce choix pèse. À gauche, c’est mieux.`, `A dot is the example house with a single setting changed and the whole year calculated again. The longer a line, the more that choice weighs. Left is better.`),
    h('div.sOutils', h('div.distance', h('span', L('Classer selon', 'Rank by')), h('div.seg', ['bbio', 'dh', 'cep'].map(key => h('button', { type: 'button', 'aria-pressed': String(fig === key), onclick: () => go({ rank: key }) }, names()[key][1]))))))
  void name
  return [head, h('div.rang', h('div.rAxe', h('span.rPlafond', { style: { left: pct(1) } }, h('em', L('plafond', 'ceiling'))), h('span.rMaison', { style: { left: pct(home) } }, h('em', L('maison d’exemple ', 'example house ') + n(base.figures[fig], digits[fig])))),
    rows.map(row => h('div.rLigne', h('button.rNom', { type: 'button', onclick: () => go({ panel: row.key }) }, titres()[row.key]),
      h('div.rPiste', h('i.rTrait', { style: { left: pct(row.low), width: 100 * (row.high - row.low) / (top - low) + '%' } }), h('i.rZero', { style: { left: pct(home) } }), h('i.rLimite', { style: { left: pct(1) } }),
        row.dots.map(dot => {
          const [words, value] = mots(row.key, dot.id), mine = enCours('base', row.key) === dot.id, id = row.key + ':' + dot.id
          const extreme = dot.share === row.low ? 'low' : dot.share === row.high ? 'high' : ''
          const text = event => tooltip(event, h('div', h('b', words), h('div', value), h('div', short + ' ', h('b', n(dot.value, digits[fig])), ' ' + unit), h('div.muted', L('plafond ', 'ceiling ') + n(dot.limit, digits[fig]) + (has(id) || mine ? '' : L(' · dessin non capturé dans la maquette', ' · drawing not captured in the mock-up')))))
          return h('button.rPoint', { type: 'button', class: (mine ? 'ici ' : '') + (dot.share > 1 ? 'trop ' : '') + (state.house === id ? 'choisi' : ''), style: { left: pct(dot.share) }, 'aria-label': words + ', ' + short + ' ' + n(dot.value, digits[fig]), onpointermove: text, onpointerleave: event => tooltip(event), onclick: () => has(id) ? go({ house: id, side: 'after', fig, near: 0 }) : go({ panel: row.key }) },
            !narrow && extreme && !mine && row.high - row.low > 0.035 && Math.abs(dot.share - home) > 0.005 && row.dots.find(other => Math.abs(other.share - dot.share) < 0.002) === dot ? h('span', { class: extreme === 'high' && (dot.share - low) / (top - low) > 0.85 ? 'dessus' : extreme }, (same => same > 1 ? same + L(' équipements', ' packages') : words.length > 24 ? words.slice(0, 22) + '…' : words)(row.dots.filter(other => Math.abs(other.share - dot.share) < 0.002).length)) : null)
        })))),
    still.length ? h('p.note', L('Sans effet sur ce chiffre : ', 'No effect on this figure: ') + still.map(row => titres()[row.key].toLowerCase()).join(', ') + '.') : null,
    h('p.note', L('L’échelle est la part du plafond atteinte, car le plafond change avec le lieu. Les équipements forment des lots : un point peut aussi différer par la ventilation ou l’absence de volets.', 'The scale is the share of the ceiling reached, because the ceiling changes with the place. Equipment comes in packages: a dot can also differ by its ventilation or by having no shutters.')))]
}

// ---- The year under the picture
function year() {
  const root = $('annee')
  root.hidden = state.fig === 'quoi'
  if (root.hidden) return
  const item = shown(), before = ref(), max = Math.max(peakOf(state.fig, base), now === base ? 0 : peakOf(state.fig, now))
  const span = state.near === 1 ? [windowOf(state.hour)[0], windowOf(state.hour)[0] + 3] : state.near === 2 ? [legal(state.hour)[0], legal(state.hour)[0] + 1] : state.fig === 'dh' ? chaude(item, before) : typeof state.period === 'number' ? [monthStart(state.period) / 24, (state.period === 11 ? 8760 : monthStart(state.period + 1)) / 24] : undefined
  const actions = [before ? h('div.seg.fin', { role: 'group' }, [[false, L('Cette maison', 'This house')], [true, L('Écart avec avant', 'Change from before')]].map(([delta, label]) => h('button', { type: 'button', 'aria-pressed': String(state.delta === delta), onclick: () => go({ delta }) }, label))) : null,
    state.near === 0 ? h('button.jouer', { type: 'button', onclick: replay }, h('i', '▶'), L('Voir l’année s’additionner', 'Watch the year add up')) : null]
  strip = bande({ figure: state.fig, house: item, before, max, delta: state.delta && Boolean(before), span, spot: state.near ? state.hour : undefined, narrow: phone(), actions, month: state.period,
    onPick: hour => go({ hour, near: Math.max(1, state.near) }), onMonth: state.fig === 'bbio' && state.near === 0 ? m => go({ period: state.period === m ? 'year' : m }) : undefined })
  fill(root, strip.node)
}
/** The figure as a sum: the year is swept once, and the picture, the bar and the figure grow with it. */
function replay() {
  if (state.fig === 'bbio' && state.period !== 'year') { go({ period: 'year' }).then(replay); return }
  stopReplay?.()
  const item = shown(), fig = state.fig, acc = new Float32Array(8761), s = item.s
  for (let i = 0; i < 8760; i++) acc[i + 1] = acc[i] + (fig === 'bbio' ? (2 * s.bHeat[i] + 2 * s.bCool[i] + 5 * s.bLight[i]) : fig === 'dh' ? s.dEx[i] : s.eHeat[i] + s.eWater[i] + s.eLight[i] + s.eVent[i] + s.eDist[i])
  const goal = item.figures[fig], number = $('v-' + fig), parts = $('parts'), cumul = $('cumul'), full = parts?.style.width, bar = document.querySelector('#o-' + fig + ' .jauge > i:first-child'), barFull = bar?.style.width, button = document.querySelector('.jouer')
  document.body.classList.add('rejoue')
  button?.replaceChildren(h('i', '■'), L('Arrêter', 'Stop'))
  if (button) button.onclick = () => stopReplay()
  const cancel = animate(11000, t => {
    const day = Math.min(364.99, 365 * t), at = Math.min(8760, Math.floor(day * 24)), share = t === 1 ? 1 : acc[at] / acc[8760], m = monthOfDay(Math.floor(day))
    strip.sweep(day)
    number.textContent = n(goal * share, digits[fig])
    if (parts) { parts.style.width = parseFloat(full) * share + '%'; cumul.style.left = parts.style.width; cumul.textContent = '= ' + n(goal * share, digits[fig]) }
    if (bar) bar.style.width = parseFloat(barFull) * share + '%'
    if (fig === 'bbio') { const from = monthStart(m) / 24, to = (m === 11 ? 8760 : monthStart(m + 1)) / 24; picture?.grow?.(item, m, (day - from) / (to - from)) } else picture?.grow?.(day)
  }, () => stopReplay())
  stopReplay = () => { cancel(); stopReplay = undefined; document.body.classList.remove('rejoue'); draw() }
}

// ---- Beside the picture: an experiment, then the house itself
function experiment() {
  const fig = state.fig === 'quoi' ? state.rank : state.fig, test = experiences()[fig], [, short] = names()[fig], from = base.figures[fig], limit = base.limits[fig]
  const done = state.exp === 'done' && state.house === test.house, asked = state.exp === 'ask'
  const pct = x => 100 * Math.min(1, x / test.top) + '%'
  const others = h('details.autres', h('summary', L('Les autres expériences', 'The other experiments')), h('ul', [['wall', L('Isoler les murs : des pertes en moins, combien d’économie ?', 'Insulating walls: fewer losses, how much saving?')], ['shutters', L('Des volets : mieux l’été, pas gratuit l’hiver', 'Shutters: better in summer, not free in winter')], ['recovery', L('Récupérer la chaleur de l’air extrait', 'Recovering heat from extract air')], ['pv', L('Le soleil de midi ne paie pas la nuit', 'Midday sun does not pay for the night')], ['wood', L('Le bois : Cep et Cep,nr se séparent', 'Wood: Cep and Cep,nr part ways')], ['airtight', L('Une enveloppe qui fuit', 'A leaky envelope')], ['opening', L('Une baie fermée, une baie ouvrable', 'Fixed or openable windows')], ['active', L('Pourquoi des DH avec une climatisation ?', 'Why DH with air conditioning?')]].map(([, title]) => h('li', title))), h('small', L('Hors maquette : seules les trois expériences des trois chiffres sont jouables ici.', 'Outside the mock-up: only the three experiments of the three figures can be played here.')))
  if (done) {
    const item = now, value = item.figures[fig], guess = state.guess
    return h('section.essai.fait', h('h2', test.title),
      h('div.reponse', h('div.regle', h('i.val', { style: { width: pct(value) }, class: value > limit ? 'trop' : '' }), h('i.lim', { style: { left: pct(limit) } }), h('span.dep', { style: { left: pct(from) } }), guess !== undefined ? h('span.vous', { style: { left: pct(guess) } }) : null),
        h('p', guess !== undefined ? [h('span.cVous', L('Vous aviez dit ', 'You said ')), h('b', n(guess, digits[fig])), ' · '] : null, L('le calcul donne ', 'the calculation gives '), h('b', n(value, digits[fig])), L(', au lieu de ', ', instead of ') + n(from, digits[fig]))),
      h('p.pourquoi', test.why(base, item)),
      state.near === test.look[1].near && state.delta === Boolean(test.look[1].delta) ? null : h('button.principal', { type: 'button', onclick: () => go({ fig, side: 'after', near: test.look[1].near, delta: Boolean(test.look[1].delta), hour: test.look[1].hot ? notable('dh', base) : undefined }) }, test.look[0]),
      h('button.lien', { type: 'button', onclick: () => go({ house: 'base', exp: '', guess: undefined, delta: false, side: 'after' }) }, L('Revenir à la maison de départ', 'Back to the starting house')))
  }
  if (!asked) return h('section.essai', h('small.quoi', L('Une expérience', 'An experiment')), h('h2', test.title), h('p', test.ask), h('button.principal', { type: 'button', onclick: () => go({ exp: 'ask', guess: undefined, house: 'base', side: 'after', delta: false }) }, L('Prédire, puis calculer', 'Predict, then calculate')), others)
  const output = h('output', state.guess === undefined ? n(from, digits[fig]) : n(state.guess, digits[fig])), run = h('button.principal', { type: 'button', disabled: state.guess === undefined, onclick: () => go({ house: test.house, exp: 'done', side: 'after' }) }, L('Calculer l’année', 'Calculate the year'))
  const range = h('input', { type: 'range', min: 0, max: test.top, step: test.step, value: state.guess ?? from, 'aria-label': L('Votre prédiction de ', 'Your prediction of ') + short, oninput: event => { state.guess = event.target.valueAsNumber; output.textContent = n(state.guess, digits[fig]); run.disabled = false } })
  return h('section.essai', h('small.quoi', L('Une expérience', 'An experiment')), h('h2', test.title), h('p', test.ask),
    h('div.pari', h('label', L(`Où sera le ${short} ? Faites glisser.`, `Where will ${short} land? Drag.`), output), h('div.regle.vide', h('i.val', { style: { width: pct(from) } }), h('i.lim', { style: { left: pct(limit) } }), range),
      h('div.reperes', h('span', { style: { left: pct(from) } }, L('aujourd’hui ', 'now ') + n(from, digits[fig])), h('span.l', { style: { left: pct(limit) } }, L('plafond ', 'ceiling ') + n(limit, digits[fig])))),
    run, h('button.lien', { type: 'button', onclick: () => { state.guess = undefined; go({ house: test.house, exp: 'done', side: 'after', guess: undefined }) } }, L('Je ne sais pas, montrez-moi', 'I don’t know, show me')))
}
function settings() {
  const table = titres()
  if (!state.panel) return h('section.maison', h('h2', L('La maison', 'The house')), h('p', L('Changez un réglage : l’année est recalculée.', 'Change a setting: the year is calculated again.')),
    groupes().map(([title, list]) => h('div', h('h3', title), list.map(key => { const id = enCours(state.house, key), [words, value] = mots(key, id), changed = state.house.startsWith(key + ':')
      return h('button.ligne', { type: 'button', class: changed ? 'change' : '', onclick: () => go({ panel: key }) }, h('span', courts()[key] ?? table[key]), h('b', words), h('small', key === 'system' && id !== 'typical' ? '' : value)) }))))
  const key = state.panel, chosen = enCours(state.house, key), fig = state.fig === 'quoi' ? state.rank : state.fig
  return h('section.maison.choix', h('button.retour', { type: 'button', onclick: () => go({ panel: '' }) }, '‹ ' + L('La maison', 'The house')), h('h2', table[key]),
    h('p', L('À droite, ce que chaque choix donne : la maison d’exemple, un seul réglage changé.', 'On the right, what each choice gives: the example house, one setting changed.')),
    h('div.oTete', ['bbio', 'dh', 'cep'].map(k => h('span', { class: k === fig ? 'on' : '' }, names()[k][1]))),
    options[key].map(option => {
      const id = key + ':' + option.id, home = enCours('base', key) === option.id, [words, value] = mots(key, option.id), ready = home || has(id)
      return h('button.option', { type: 'button', role: 'radio', 'aria-checked': String(chosen === option.id), class: ready ? '' : 'absent', title: ready ? '' : L('Chiffres réels. Les dessins de ce choix n’ont pas été capturés dans la maquette.', 'Real figures. The drawings of this choice were not captured in the mock-up.'), onclick: () => ready && go({ house: home ? 'base' : id, side: 'after', exp: '', guess: undefined, delta: home ? false : state.delta }) },
        h('span.oMots', h('b', words), h('small', value)), ['bbio', 'dh', 'cep'].map(k => h('span.oC', { class: (option.figures[k] > option.limits[k] ? 'trop ' : '') + (k === fig ? 'on' : '') }, n(option.figures[k], k === 'dh' ? 0 : 1))))
    }), h('small.pied', h('span.trop', '71'), L(' en rouge : au-dessus du plafond. ', ' in red: above the ceiling. '), L('Choix grisés : chiffres réels, mais dessins absents de la maquette.', 'Greyed choices: real figures, but no drawings in the mock-up.')))
}
function side() {
  const on = phone() && state.panel ? 'maison' : state.sheet === 'essai' || state.sheet === 'maison' ? state.sheet : ''
  document.body.dataset.feuille = phone() ? on : ''
  const close = h('button.fermer', { type: 'button', onclick: () => go({ sheet: '', panel: '' }) }, L('Fermer', 'Close'))
  fill($('cote'), close, !phone() || on === 'essai' ? (state.panel && !phone() ? null : experiment()) : null, !phone() || on === 'maison' ? settings() : null)
  fill($('pied'), h('button', { type: 'button', onclick: () => go({ sheet: 'essai', panel: '' }) }, L('Une expérience', 'An experiment')), h('button', { type: 'button', onclick: () => go({ sheet: 'maison' }) }, L('Changer la maison', 'Change the house')), h('button', { type: 'button', onclick: () => { go({ fig: state.fig === 'quoi' ? state.rank : 'quoi', rank: state.fig === 'quoi' ? state.rank : state.fig }) } }, state.fig === 'quoi' ? L('Les images', 'The pictures') : L('Ce qui compte', 'What matters')))
  if (on && on !== sheetShown) requestAnimationFrame(() => document.querySelector('.cadreImage')?.scrollIntoView({ block: 'start' }))
  sheetShown = on
}

// ---- Under the fold: the same picture as numbers
function numbers() {
  const root = $('calcul'), item = shown(), f = state.fig, i = state.hour, s = item.s, two = v => n(v, 2)
  if (f === 'quoi') return fill(root)
  const eq = (symbols, values) => h('div.eq', h('var', { html: symbols }), h('p', values)), source = text => h('p.source', text), blocks = []
  if (f === 'bbio' && state.near < 2) {
    const c = item.maxima.coefficients, a = item.needs
    blocks.push(h('div', h('h3', L('Le chiffre', 'The figure')), eq('Bbio = 2 × B<sub>ch</sub> + 2 × B<sub>fr</sub> + 5 × B<sub>écl</sub>', `2 × ${n(a.heatingNeeds, 4)} + 2 × ${n(a.coolingNeeds, 4)} + 5 × ${n(a.lightingNeeds, 4)} = ${n(item.figures.bbio, 2)}`), source(L('Arrêté du 4 août 2021, annexe II §5.2.1, éq. 126', 'Order of 4 August 2021, Annexe II §5.2.1, Eq. 126'))),
      h('div', h('h3', L('Son plafond', 'Its ceiling')), eq('Bbio<sub>max</sub> = ' + n(item.maxima.base, 0) + ' × (1 + ΣM)', `${n(item.maxima.base, 0)} × (1 + ${n(Object.values(c).reduce((x, y) => x + (y ?? 0), 0), 4)}) = ${n(item.limits.bbio, 2)}`), source(L('Modulations de lieu, surface, combles, bruit et hauteur. Article R. 172-4', 'Modulations for place, area, attic, noise and height. Article R. 172-4'))),
      h('div.large', h('h3', L('Chaque ligne du bilan de l’année', 'Every line of the year’s balance')), h('div.lignes', tally(item.budget, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]).filter(path => Math.abs(path.value) > 0.5).map(path => h('details', h('summary', path.label, h('b', signed(path.value, 0) + ' kWh')), h('ul', path.lines.map(line => h('li', lineName(line), h('b', signed(path.sign * over(line, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), 0))))))))))
  } else if (f === 'bbio') {
    const { airSurface: a, surfaceMass: b, capacity } = item.model, o = s.bOut[i], x = s.bAir[i], y = s.bSurf[i], z = s.bMass[i]
    blocks.push(h('div.large', h('h3', L('Les trois équilibres de cette heure', 'The three balances of this hour')),
      eq('0 = Φ<sub>i</sub> + H<sub>ei</sub> (θ<sub>e</sub> − θ<sub>i</sub>) + H<sub>is</sub> (θ<sub>s</sub> − θ<sub>i</sub>)', L('Air : ', 'Air: ') + `${n(s.inA[i], 0)} + ${two(s.hEi[i])} × (${two(o)} − ${two(x)}) + ${two(a)} × (${two(y)} − ${two(x)}) ≈ 0`),
      eq('0 = Φ<sub>s</sub> + H<sub>es</sub> (θ<sub>e</sub> − θ<sub>s</sub>) + H<sub>is</sub> (θ<sub>i</sub> − θ<sub>s</sub>) + H<sub>ms</sub> (θ<sub>m</sub> − θ<sub>s</sub>)', L('Surfaces : ', 'Surfaces: ') + `${n(s.inS[i], 0)} + ${two(s.hEs[i])} × (${two(o)} − ${two(y)}) + ${two(a)} × (${two(x)} − ${two(y)}) + ${two(b)} × (${two(z)} − ${two(y)}) ≈ 0`),
      eq('2 (C<sub>m</sub> / 3600) (θ<sub>m</sub> − θ<sub>m,préc</sub>) = Φ<sub>m</sub> + H<sub>em</sub> (θ<sub>e</sub> − θ<sub>m</sub>) + H<sub>ms</sub> (θ<sub>s</sub> − θ<sub>m</sub>)', L('Masse : ', 'Mass: ') + `2 × ${two(capacity / 3600)} × (${two(z)} − ${two(s.bPrev[i])}) ≈ ${n(s.inM[i], 0)} + ${two(s.hEm[i])} × (${two(o)} − ${two(z)}) + ${two(b)} × (${two(y)} − ${two(z)})`),
      source(L('Annexe III, p. 318, éq. 362–370. Valeurs arrondies au centième pour la maquette ; ligne ' + i + ' de l’année météo, ' + i % 24 + ' h TU.', 'Annexe III, p. 318, Eqs. 362–370. Values rounded to hundredths for the mock-up; row ' + i + ' of the weather year, ' + i % 24 + ':00 UTC.'))))
  } else if (f === 'dh') {
    if (state.near === 2) blocks.push(h('div', h('h3', L('Ce que cette heure ajoute', 'What this hour adds')), eq('DH<sub>h</sub> = compté × max(0, θ<sub>op</sub> − θ<sub>limite</sub>) × 1 h', `${s.dCount[i] === 3 ? 1 : 0} × max(0, ${two(s.dOp[i])} − ${two(s.dLim[i])}) = ${two(s.dEx[i])} °C·h`), source(L('Annexe III §13.5.2 et §13.5.3.7–8, éq. 2548–2552', 'Annexe III §13.5.2 and §13.5.3.7–8, Eqs. 2548–2552'))),
      h('div', h('h3', L('Sa limite', 'Its limit')), eq(`${n(0.33, 2)} × θ<sub>rm</sub> + ${n(20.8, 1)}`, `${n(0.33, 2)} × ${two(s.dRoll[i])} + ${n(20.8, 1)} = ${two(0.33 * s.dRoll[i] + 20.8)}` + L(' ; limite retenue : ', '; limit used: ') + two(s.dLim[i]) + ' °C'), source(L('Le jour (7 h–22 h), bornée entre 26 et 28 °C. La nuit, 26 °C.', 'By day (07:00–22:00), kept between 26 and 28 °C. At night, 26 °C.'))))
    else blocks.push(h('div', h('h3', L('Les heures trop chaudes', 'The hours too hot')), h('dl', h('dt', L('à la limite ou au-dessus', 'at or above the limit')), h('dd', n(item.dh.hours, 0) + ' h'), h('dt', L('au moins 1 °C au-dessus', 'at least 1 °C above')), h('dd', n(item.dh.plus1, 0) + ' h'), h('dt', L('au moins 2 °C au-dessus', 'at least 2 °C above')), h('dd', n(item.dh.plus2, 0) + ' h'))),
      h('div', h('h3', L('Ce que l’inconfort ajoute au Cep', 'What discomfort adds to Cep')), eq(`(DH − ${n(item.energy.low, 0)}) × ${n(0.011, 3)} × M`, `(${n(Math.min(item.figures.dh, item.energy.high), 0)} − ${n(item.energy.low, 0)}) × ${n(0.011, 3)} × ${n(item.energy.allowanceMod, 2)} = ${n(item.energy.allowance * item.energy.factor, 2)} kWhep/m²`), source('Annexe III, p. 1385, éq. 2494')))
    blocks.push(h('div', h('h3', L('Une autre météo que le Bbio', 'Not the same weather as Bbio')), h('p', L('Le DH se calcule sur une année qui contient une canicule, sans climatisation. Le même 11 août n’a donc pas les mêmes températures ici et sous le Bbio.', 'DH is calculated on a year that contains a heatwave, without air conditioning. The same 11 August therefore has different temperatures here and under Bbio.'))))
  } else if (state.near === 2) {
    const g = horaire(item, i)
    blocks.push(h('div', h('h3', L('Au compteur, cette heure', 'At the meter, this hour')), h('dl', [[L('chauffage', 'heating'), g.heat], [L('eau chaude', 'hot water'), g.ecs], [L('éclairage', 'lighting'), g.light], [L('ventilation et pompes', 'fans and pumps'), g.vent]].flatMap(([a, b]) => [h('dt', a), h('dd', n(b, 0) + ' Wh')]))), h('div', h('h3', L('Le ballon', 'The tank')), h('dl', h('dt', L('chaleur reçue', 'heat received')), h('dd', n(g.charge, 0) + ' Wh'), h('dt', L('eau puisée', 'water drawn')), h('dd', n(g.water, 0) + ' Wh'), h('dt', L('température en haut', 'temperature at the top')), h('dd', n(s.eTank[i], 1) + ' °C'))))
  } else blocks.push(h('div', h('h3', L('De l’achat au Cep', 'From purchase to Cep')), eq('Cep = E<sub>achetée</sub> / S × f + forfait', `${n(item.figures.final, 1)} / ${n(item.area, 0)} × ${n(item.energy.factor, 1)} + ${n(item.energy.allowance * item.energy.factor, 2)} = ${n(item.figures.cep, 2)}`), source(L('Annexe II §5.2.2, éq. 127–128 et tableau 11', 'Annexe II §5.2.2, Eqs. 127–128 and table 11'))),
    h('div', h('h3', L('Cep et Cep,nr', 'Cep and Cep,nr')), h('dl', h('dt', 'Cep'), h('dd', n(item.figures.cep, 1) + ' / ' + n(item.limits.cep, 1)), h('dt', 'Cep,nr'), h('dd', n(item.figures.cepNr, 1) + ' / ' + n(item.limits.cepNr, 1))), source(L('Le Cep,nr ne compte pas le bois. Ici il n’y en a pas : les deux sont égaux.', 'Cep,nr does not count wood. There is none here: the two are equal.'))),
    h('div', h('h3', L('La chaleur prise à l’air', 'Heat taken from the air')), h('p', L('Obtenue par différence : chaleur fournie moins électricité consommée, auxiliaires de la pompe compris.', 'Obtained by difference: heat supplied minus electricity used, pump auxiliaries included.'))))
  fill(root, h('h2', L('Le calcul derrière l’image', 'The calculation behind the picture')), h('div.blocs', blocks))
}

// ---- Files, glossary, origin: one sheet over the page
function dialog() {
  const root = $('dialogue'), kind = ['fichier', 'glossaire', 'origine'].includes(state.sheet) ? state.sheet : ''
  if (!kind) { if (root.open) root.close(); return }
  const close = h('button.fermer', { type: 'button', onclick: () => go({ sheet: '' }) }, L('Fermer', 'Close'))
  if (kind === 'fichier') {
    const row = (title, note, action) => h('li', h('div', h('b', title), h('small', note)), h('button.second', { type: 'button', title: L('Inactif dans la maquette', 'Inactive in the mock-up') }, action))
    fill(root, close, h('h2', L('Fichiers', 'Files')), h('p', L('Tout ce qui entre et sort passe ici. Rien n’est envoyé : les fichiers sont lus sur cet appareil.', 'Everything that comes in or goes out passes here. Nothing is sent: files are read on this device.')),
      h('h3', L('Ouvrir', 'Open')), h('div.depot', h('b', L('Déposez un fichier, ou ', 'Drop a file, or ')), h('button.principal', { type: 'button', title: L('Inactif dans la maquette', 'Inactive in the mock-up') }, L('choisissez-le', 'choose one')), h('ul', h('li', h('b', '.xml'), L('l’étude RE2020 de votre maison (RSEE) : son Bbio est recalculé', 'the RE2020 study of your house (RSEE): its Bbio is calculated again')), h('li', h('b', '.json'), L('une étude enregistrée ici, ou une maison déclarée', 'a study saved here, or a declared house')), h('li', h('b', '.csv'), L('vos fichiers météo Th-BC et Th-D', 'your Th-BC and Th-D weather files')))),
      h('h3', L('Garder ou envoyer', 'Keep or send')), h('ul.actions', row(L('Un lien vers cette maison', 'A link to this house'), L('la maison, ce que vous avez changé et l’image ouverte', 'the house, what you changed and the open picture'), L('Copier', 'Copy')), row(L('L’étude', 'The study'), L('à rouvrir ici plus tard', 'to open here again later'), L('Enregistrer', 'Save')), row(L('L’image affichée', 'The picture shown'), L('avec ses valeurs, pour un cours ou un client', 'with its values, for a class or a client'), L('Enregistrer', 'Save'))),
      h('h3', L('Pour vérifier', 'To check')), h('ul.actions', row(L('Toutes les valeurs déclarées', 'Every declared value'), 'JSON', L('Enregistrer', 'Save')), row(L('Le rapport annuel et l’heure ouverte', 'The annual report and the open hour'), 'JSON', L('Enregistrer', 'Save'))))
  } else if (kind === 'glossaire') fill(root, close, h('h2', L('Glossaire', 'Glossary')), h('dl.gloss', termKeys.flatMap(key => { const entry = define(key); return entry ? [h('dt', entry.title), h('dd', entry.body)] : [] })))
  else fill(root, close, h('h2', L('Origine et limites', 'Origin and limits')), h('ul.puces', [L('La maison, ses matériaux et ses équipements sont un exemple. Ils ne décrivent aucun projet.', 'The house, its materials and its equipment are an example. They describe no real project.'), L('La météo vient des relevés de Météo-France, station de Tours, 2000–2018. Ce n’est pas le fichier réglementaire, qui ne peut pas être redistribué.', 'The weather comes from Météo-France records, Tours station, 2000–2018. It is not the regulatory file, which may not be redistributed.'), L('Le moteur est indépendant et non officiel. Aucun résultat n’atteste d’une conformité RE2020.', 'The engine is independent and unofficial. No result certifies RE2020 compliance.'), L('La RE2020 juge aussi le carbone, qui n’est pas calculé ici.', 'RE2020 also judges carbon, which is not calculated here.')].map(text => h('li', text))))
  if (!root.open) root.showModal()
}

async function draw() {
  base ??= await load('base')
  now = state.house === 'base' ? base : await load(state.house)
  document.title = L('Atelier Th-BCE · maquette', 'Atelier Th-BCE · mock-up')
  header(); verdict(); tabs(); stage(); year(); side(); numbers(); dialog()
}

// ---- The other idea: the same year three times, one row per figure
async function threeYears() {
  setLanguage('fr')
  base = now = await load('base')
  const captions = { bbio: 'Chauffer quand la maison descend sous 19 °C, rafraîchir quand elle dépasse 26 °C', dh: 'Sans climatisation, avec une canicule : les heures trop chaudes', cep: 'Ce que les équipements achètent, heure par heure' }
  fill($('annees'), ['bbio', 'dh', 'cep'].map(fig => {
    const canvas = h('canvas'), max = peakOf(fig, base), [name, short, unit] = names()[fig]
    peindre(canvas, fig, base, max)
    return h('section', h('div.toile3', h('header', h('h2', name), h('p', captions[fig]), cles(fig, max)), canvas, h('div.mois', monthNames().map((name, m) => h('div', { style: { flex: (m === 11 ? 8760 : monthStart(m + 1)) - monthStart(m) } }, name)))), h('div.chiffre', h('small', short), h('b', n(base.figures[fig], digits[fig])), h('span', unit), gauge(fig, base), h('em', 'sous le plafond de ' + n(base.limits[fig], digits[fig]))))
  }))
}

if (document.body.dataset.page === 'annees') threeYears()
else {
  readAddress()
  addEventListener('popstate', () => { readAddress(); picture = undefined; draw() })
  addEventListener('hashchange', () => { readAddress(); picture = undefined; draw() })
  let width = phone()
  addEventListener('resize', () => { if (phone() !== width) { width = phone(); picture = undefined; draw() } })
  $('dialogue').addEventListener('cancel', () => { state.sheet = '' })
  document.addEventListener('click', event => {
    const term = event.target.closest('[data-term]'), old = document.querySelector('.bulle')
    old?.remove()
    if (!term || old?.dataset.for === term.dataset.term) return
    const entry = define(term.dataset.term), box = term.getBoundingClientRect()
    if (!entry) return
    const bubble = h('div.bulle', { 'data-for': term.dataset.term, role: 'note', style: { left: Math.max(10, Math.min(innerWidth - 350, box.left)) + 'px', top: box.bottom + scrollY + 8 + 'px' } }, h('b', entry.title), h('p', entry.body))
    document.body.append(bubble)
  })
  if (state.near && state.hour === undefined) load('base').then(house => { base = house; now = house; state.hour = notable(state.fig); draw() })
  else draw()
}
