// What matters most: every setting drawn as the stretch its choices cover on one figure, the longest first.
// Each point is the house on screen with one setting changed and its whole year calculated again.
import { h, tooltip } from './dom.js'
import { L, n } from './i18n.js'
import { state, go, change, draw, emit, request } from './store.js'
import { ranked, choices, titles } from './options.js'
import { figuresFor, runSeries, cancelSeries, series } from './results.js'
import { figuresOf, mains, names, digits } from './figures.js'

const variants = (keys, inputs) => keys.flatMap(key => choices(key, inputs).map(item => ({ ...inputs, ...item.patch })))
/** The runs behind the ranking of this house, and how many are still missing. */
export function coverage(inputs = state.run?.inputs ?? state.inputs, files = state.run?.files ?? state.files) {
  const all = variants(ranked(inputs), inputs)
  return { total: all.length, missing: all.filter(item => !figuresFor(item, files)).length }
}
export const calculate = (name, inputs, files) => runSeries(name, variants(name === 'all' ? ranked(inputs) : [name], inputs), files, request, () => emit('figures'))
const stopSeries = () => { cancelSeries(); draw() }

/** One line per setting. The scale is the share of the ceiling, or of the house itself where there is no ceiling. */
export function rows(fig, inputs, files, home) {
  const own = home.values[fig]
  return ranked(inputs).map(key => {
    const dots = choices(key, inputs).map(item => {
      const figures = figuresFor({ ...inputs, ...item.patch }, files), value = figures?.values[fig], limit = figures?.limits[fig]
      return value === undefined ? undefined : { ...item, value, limit, over: figures.over[fig], share: value / (limit ?? own) }
    }).filter(Boolean), shares = dots.map(dot => dot.share)
    return { key, dots, low: Math.min(...shares), high: Math.max(...shares) }
  }).filter(row => row.dots.length > 1).sort((a, b) => (b.high - b.low) - (a.high - a.low))
}
const progress = () => h('div.series', { role: 'status' }, h('progress', { max: series.total, value: series.done }), h('span', L(`${series.done} sur ${series.total} années calculées`, `${series.done} of ${series.total} years calculated`)), h('button.second', { type: 'button', onclick: stopSeries }, L('Arrêter', 'Stop')))
export { progress as seriesProgress }

export function ranking(narrow) {
  const { run } = state, meta = names(), fig = state.rank
  if (!run) return [h('div.absent', h('h2', L('Ce qui compte le plus', 'What matters most')), h('p', L('Le classement s’affiche dès que la première année est calculée.', 'The ranking appears as soon as the first year is calculated.')))]
  const { inputs, files } = run, home = figuresOf(run.report), figures = mains.filter(key => home.values[key] !== undefined), shown = figures.includes(fig) ? fig : figures[0], short = meta[shown].short
  const list = rows(shown, inputs, files, home), { missing, total } = coverage(inputs, files), flat = row => row.high - row.low <= 0.001, moving = list.filter(row => !flat(row)), still = list.filter(flat)
  const running = series.busy && series.name === 'all'
  const tools = figures.length > 1 ? h('div.distance', h('span', L('Classer selon', 'Rank by')), h('div.seg', { role: 'group', 'aria-label': L('Classer selon', 'Rank by') }, figures.map(key => h('button', { type: 'button', 'aria-pressed': String(shown === key), onclick: () => go({ rank: key }) }, meta[key].short)))) : null
  const head = h('header.stageHead', h('div', h('h2', L(`Ce qui fait bouger le ${short}`, `What moves ${short}`)), h('p', L('Un point est la maison affichée avec un seul réglage changé, l’année entière recalculée. Plus une ligne est longue, plus ce choix pèse. À gauche, c’est mieux.', 'A dot is the house on screen with a single setting changed and the whole year calculated again. The longer a line, the more that choice weighs. Left is better.'))), tools)
  const ask = !missing ? null : h('div.askSeries', running ? progress() : [h('p', L(`Pour cette maison, ${missing} variantes sur ${total} n’ont pas encore été calculées.`, `For this house, ${missing} variants out of ${total} have not been calculated yet.`)),
    h('button.primary', { type: 'button', onclick: () => calculate('all', inputs, files) }, L(`Calculer ces ${missing} années`, `Calculate these ${missing} years`))])
  if (total < 2) return [head, h('p.note', L('Cette maison vient d’un fichier : ses parois, ses fenêtres et ses équipements ne se règlent pas ici, il n’y a donc rien à classer.', 'This house comes from a file: its fabric, windows and equipment cannot be set here, so there is nothing to rank.'))]
  if (!moving.length) return [head, ask]
  const homeShare = home.values[shown] / (home.limits[shown] ?? home.values[shown]), ceiling = home.limits[shown] !== undefined
  const highest = Math.max(homeShare, ...moving.map(row => row.high)), lowest = Math.min(homeShare, ...moving.map(row => row.low)), room = highest - lowest
  const top = highest + room * 0.05, low = lowest - room * (narrow ? 0.04 : 0.13), at = share => 100 * (share - low) / (top - low) + '%', inView = share => share > low && share < top
  // Where there is room for it: on a phone the two names stand on two lines, each on the side that holds it.
  const side = (share, right) => ((share - low) / (top - low) < (narrow ? 0.5 : 0.85) && (narrow || right)) ? 'right' : ''
  const name = titles(inputs)
  return [head, ask,
    h('ul.keys.rankKeys', [['ring', L('la maison affichée', 'the house on screen')], ['less', L('moins, donc mieux', 'lower, so better')], ['more', L('plus, donc moins bien', 'higher, so worse')], ...ceiling && 1 < top ? [['beyond', L('au-dessus du plafond', 'above the ceiling')]] : []].map(([cls, label]) => h('li', h('i.' + cls), label))),
    h('div.rank', ceiling && 1 < top ? h('div.beyondZone', h('i', { style: { left: at(Math.max(1, low)) } })) : null,
      h('div.rankAxis', ceiling && inView(1) ? h('span.rankCeiling', { class: side(1, homeShare < 1), style: { left: at(1) } }, h('em', L('plafond', 'ceiling'))) : null, h('span.rankHome', { class: [side(homeShare, homeShare >= 1 || !inView(1)), Math.abs(homeShare - 1) / (top - low) < 0.17 ? 'raised' : ''].join(' '), style: { left: at(homeShare) } }, h('em', L('cette maison ', 'this house ') + n(home.values[shown], digits[shown])))),
      moving.map(row => h('div.rankRow', h('button.rankName', { type: 'button', onclick: () => go({ panel: row.key, sheet: narrow ? 'house' : '' }) }, name[row.key]),
        h('div.rankTrack', h('i.reach', { style: { left: at(row.low), width: 100 * (row.high - row.low) / (top - low) + '%' } }), h('i.homeLine', { style: { left: at(homeShare) } }), ceiling && inView(1) ? h('i.limitLine', { style: { left: at(1) } }) : null,
          row.dots.map(dot => {
            const [words, value] = dot.words, twins = row.dots.filter(other => Math.abs(other.share - dot.share) < 0.002), extreme = dot.share === row.low ? 'low' : dot.share === row.high ? 'high' : ''
            const info = event => tooltip(event, h('div', h('b', words), h('div', value), h('div', short + ' ', h('b', n(dot.value, digits[shown])), ' ' + meta[shown].unit), dot.limit === undefined ? null : h('div.muted', L('plafond ', 'ceiling ') + n(dot.limit, digits[shown])), h('div.muted', dot.now ? L('La maison affichée', 'The house on screen') : L('Cliquez pour choisir', 'Click to choose'))))
            const labelled = !narrow && extreme && !dot.now && row.high - row.low > room * 0.05 && Math.abs(dot.share - homeShare) > room * 0.01 && twins[0] === dot
            return h('button.dot', { type: 'button', class: dot.now ? 'here' : dot.share < homeShare - 1e-6 ? 'less' : dot.share > homeShare + 1e-6 ? 'more' : 'same', style: { left: at(dot.share) }, 'aria-label': name[row.key] + ', ' + words + ', ' + short + ' ' + n(dot.value, digits[shown]) + (dot.over ? L(', au-dessus du plafond', ', above the ceiling') : ''), onpointermove: info, onpointerleave: event => tooltip(event),
              onclick: () => { tooltip(); if (!dot.now) change(dot.patch) } },
            labelled ? h('span', { class: extreme === 'high' && (dot.share - low) / (top - low) > 0.83 ? 'above' : extreme }, twins.length > 1 ? twins.length + L(' choix', ' choices') : words.length > 26 ? words.slice(0, 24) + '…' : words) : null)
          }))))),
    still.length ? h('p.note', L('Sans effet sur ce chiffre : ', 'No effect on this figure: ') + still.map(row => name[row.key].toLowerCase()).join(', ') + '.') : null,
    h('p.note', (ceiling ? L('L’échelle est la part du plafond atteinte, car le plafond change avec le lieu. ', 'The scale is the share of the ceiling reached, because the ceiling changes with the place. ') : L('Sans plafond, l’échelle compare chaque variante à cette maison. ', 'With no ceiling, the scale compares each variant with this house. ')) + (list.some(row => row.key === 'system') ? L('Les équipements forment des lots : un point peut aussi différer par la ventilation ou l’absence de volets.', 'Equipment comes in packages: a dot can also differ by its ventilation or by having no shutters.') : ''))]
}
