// What matters most: every setting drawn as the stretch its choices cover on one figure, the longest first.
// Each point is the house on screen with one setting changed and its whole year calculated again.
import { h, tooltip } from './dom.ts'
import { L, n } from './i18n.ts'
import { state, go, change, draw, emit } from './store.ts'
import { request } from './worker.ts'
import { questionList } from './asking.ts'
import { phone, touch } from './screen.ts'
import { ranked, choices, titles, signature } from './options.ts'
import { defaults, families } from './model.ts'
import { figuresFor, runSeries, cancelSeries, series } from './results.ts'
import { figuresOf, mains, names, digits, tightest } from './figures.ts'
import type { Choice, Offered } from './options.ts'
import type { Figure, Figures, Inputs, Nearest, System, WeatherFiles } from './types.ts'
import type { Child } from './dom.ts'

/** One choice on the line of its setting. `share` places it on the scale. */
interface Dot extends Choice {
  value: number
  near: Nearest
  over: boolean
  share: number
}
/** A setting with its choices, or with those of one family of equipment, which has a name of its own. */
interface Row {
  key: Offered
  dots: Dot[]
  low: number
  high: number
  id?: string
  label?: string
}
/** A house with its figures, as the ranking starts from it. */
interface Home {
  inputs: Inputs
  files: WeatherFiles
  home: Figures
}

const variants = (keys: Offered[], inputs: Inputs) =>
  keys.flatMap(key => choices(key, inputs).map(item => ({ ...inputs, ...item.patch })))
/** The runs behind the ranking of this house, and how many are still missing. */
export function coverage(inputs = state.run?.inputs ?? state.inputs, files = state.run?.files ?? state.files) {
  const all = variants(ranked(inputs), inputs)
  return { total: all.length, missing: all.filter(item => !figuresFor(item, files)).length }
}
export const calculate = (name: Offered | 'all', inputs: Inputs, files: WeatherFiles) =>
  runSeries(name, variants(name === 'all' ? ranked(inputs) : [name], inputs), files, request, () => emit('figures'))
// The house whose ranking is being calculated, the one the reader stopped, and the last ranking that was complete.
let running = '',
  stopped = '',
  whole: Home | undefined
const stopSeries = () => {
  if (series.name === 'all') stopped = running
  cancelSeries()
  draw()
}
function start(inputs: Inputs, files: WeatherFiles) {
  running = signature(inputs, files)
  stopped = ''
  return calculate('all', inputs, files)
}
/** An open ranking completes itself, once the house on screen is calculated and no other series is running. */
function complete(inputs: Inputs, files: WeatherFiles) {
  const name = signature(inputs, files)
  if (state.busy || stopped === name || (series.busy && (series.name !== 'all' || running === name))) return
  // After this drawing, not during it: starting a series draws its progress.
  setTimeout(() => {
    if (
      state.fig === 'what' &&
      !state.busy &&
      state.run &&
      signature(state.run.inputs, state.run.files) === name &&
      !(series.busy && running === name)
    )
      start(inputs, files)
  })
}

/** One line per setting. The scale is the share of the ceiling, or of the house itself where there is no ceiling. */
export function rows(fig: Figure, inputs: Inputs, files: WeatherFiles, home: Figures): Row[] {
  const own = home.values[fig]
  return ranked(inputs)
    .map(key => {
      const dots = choices(key, inputs)
          .map(item => {
            const figures = figuresFor({ ...inputs, ...item.patch }, files),
              value = figures?.values[fig]
            if (value === undefined) return
            const near = tightest(figures!, fig)
            return { ...item, value, near, over: near.over, share: near.share ?? value / own! }
          })
          .filter(Boolean) as Dot[],
        shares = dots.map(dot => dot.share)
      return { key, dots, low: Math.min(...shares), high: Math.max(...shares) }
    })
    .filter(row => row.dots.length > 1)
    .sort((a, b) => b.high - b.low - (a.high - a.low))
}
/** The setting that weighs most on a figure, which is the first line of its ranking. */
export function heaviest(fig: Figure, inputs: Inputs, files: WeatherFiles, home: Figures) {
  const [first] = home.values[fig] === undefined ? [] : rows(fig, inputs, files, home)
  return first && first.high - first.low > 0.001 ? first.key : undefined
}
const progress = () =>
  h(
    'div.series',
    { role: 'status' },
    h('progress', { max: series.total, value: series.done }),
    h('span', L(`${series.done} sur ${series.total} calculs`, `${series.done} of ${series.total} calculations`)),
    h('button.second', { type: 'button', onclick: stopSeries }, L('Arrêter', 'Stop'))
  )
export { progress as seriesProgress }

/** The equipment packages cover far more than the other settings, so for Cep they are drawn by energy on their own scale. */
export function byFamily(row: Row, inputs: Inputs): Row[] {
  return families()
    .map(([id, label, members]): Row => {
      const dots = row.dots.filter(
          dot => members.includes(dot.id as System) || (dot.now && members.includes(inputs.system))
        ),
        shares = dots.map(dot => dot.share)
      return { key: 'system', id, label, dots, low: Math.min(...shares), high: Math.max(...shares) }
    })
    .filter(family => family.dots.length)
}

/** Lines on one scale, with the house and the ceiling across them. */
function chart(
  list: Row[],
  { fig, home, inputs, narrow }: { fig: Figure; home: Figures; inputs: Inputs; narrow: boolean }
) {
  // A finger cannot tell one dot from the next, so there the line opens its choices by name, and nothing changes yet.
  const byName = narrow || touch()
  const meta = names()[fig],
    d = digits[fig],
    name = titles(inputs),
    near = tightest(home, fig),
    homeShare = near.share ?? 1,
    ceiling = near.limit !== undefined
  const highest = Math.max(homeShare, ...list.map(row => row.high)),
    lowest = Math.min(homeShare, ...list.map(row => row.low)),
    room = highest - lowest || 1
  const top = highest + room * 0.05,
    low = lowest - room * (narrow ? 0.04 : 0.13),
    part = (share: number) => (share - low) / (top - low),
    at = (share: number) => 100 * part(share) + '%',
    inView = (share: number) => share > low && share < top
  // Where there is room for it: on a phone the two names stand on two lines, each on the side that holds it.
  const side = (share: number, right: boolean) =>
    part(share) < (narrow ? 0.5 : 0.85) && (narrow || right) ? 'right' : ''
  const tone = (dot: Dot) =>
    dot.now ? 'here' : dot.share < homeShare - 1e-6 ? 'less' : dot.share > homeShare + 1e-6 ? 'more' : 'same'
  const track = (row: Row) =>
    h(
      'div.rankTrack',
      h('i.reach', { style: { left: at(row.low), width: (100 * (row.high - row.low)) / (top - low) + '%' } }),
      h('i.homeLine', { style: { left: at(homeShare) } }),
      ceiling && inView(1) ? h('i.limitLine', { style: { left: at(1) } }) : null,
      row.dots.map(dot => {
        const [words, value] = dot.words,
          { near } = dot,
          second = near.key !== fig,
          twins = row.dots.filter(other => Math.abs(other.share - dot.share) < 0.002),
          extreme = dot.share === row.low ? 'low' : dot.share === row.high ? 'high' : ''
        const limit = second
          ? 'Cep,nr ' + n(near.value, d) + L(', plafond ', ', ceiling ') + n(near.limit, d)
          : L('plafond ', 'ceiling ') + n(near.limit, d)
        const info = (event: PointerEvent) =>
          tooltip(
            event,
            h(
              'div',
              h('b', words),
              h('div', value),
              h('div', meta.short + ' ', h('b', n(dot.value, d)), ' ' + meta.unit),
              near.limit === undefined ? null : h('div.muted', limit),
              h(
                'div.muted',
                dot.now ? L('La maison affichée', 'The house on screen') : L('Cliquez pour choisir', 'Click to choose')
              )
            )
          )
        const apart = row.id ? true : row.high - row.low > room * 0.05 && Math.abs(dot.share - homeShare) > room * 0.01
        const labelled = !narrow && extreme && !dot.now && apart && twins[0] === dot,
          most = row.id ? 40 : 26
        const place =
          extreme === 'high' && part(dot.share) > (row.id ? 0.7 : 0.83)
            ? 'above'
            : row.id && extreme === 'low' && part(dot.share) < 0.32
              ? 'above start'
              : extreme
        return h(
          byName ? 'i.dot' : 'button.dot',
          byName
            ? { class: tone(dot), style: { left: at(dot.share) } }
            : {
                type: 'button',
                class: tone(dot),
                style: { left: at(dot.share) },
                'aria-label':
                  (row.label ?? name[row.key]) +
                  ', ' +
                  words +
                  ', ' +
                  meta.short +
                  ' ' +
                  n(dot.value, d) +
                  (dot.over
                    ? second
                      ? L(', au-dessus du plafond Cep,nr', ', above the Cep,nr ceiling')
                      : L(', au-dessus du plafond', ', above the ceiling')
                    : ''),
                onpointermove: info,
                onpointerleave: event => tooltip(event),
                onclick: () => {
                  tooltip()
                  if (!dot.now) change(dot.patch)
                }
              },
          labelled
            ? h(
                'span',
                { class: place },
                twins.length > 1
                  ? twins.length + L(' choix', ' choices')
                  : words.length > most
                    ? words.slice(0, most - 2) + '…'
                    : words
              )
            : null
        )
      })
    )
  return h(
    'div.rank',
    ceiling && 1 < top ? h('div.beyondZone', h('i', { style: { left: at(Math.max(1, low)) } })) : null,
    h(
      'div.rankAxis',
      ceiling && inView(1)
        ? h(
            'span.rankCeiling',
            { class: side(1, homeShare < 1), style: { left: at(1) } },
            h('em', L('plafond', 'ceiling'))
          )
        : null,
      h(
        'span.rankHome',
        {
          class: [
            side(homeShare, homeShare >= 1 || !inView(1)),
            Math.abs(homeShare - 1) / (top - low) < 0.17 ? 'raised' : ''
          ].join(' '),
          style: { left: at(homeShare) }
        },
        h('em', L('cette maison ', 'this house ') + n(home.values[fig], d))
      )
    ),
    list.map(row => {
      const open = () => go({ panel: row.key, sheet: phone() ? 'house' : '' }),
        label = row.label ?? name[row.key]
      return byName
        ? h(
            'button.rankRow.whole',
            { type: 'button', 'data-key': 'line-' + (row.id ?? row.key), onclick: open },
            h(
              'span.rankName',
              label,
              h(
                'span.rankMore',
                L(`${row.dots.length} choix ›`, `${row.dots.length} choice${row.dots.length > 1 ? 's' : ''} ›`)
              )
            ),
            track(row)
          )
        : h('div.rankRow', h('button.rankName', { type: 'button', onclick: open }, label), track(row))
    })
  )
}

/** In the place of the ranking of a house that has nothing to rank: what can be asked of it. `only` is its one setting. */
function askable(only: Offered | undefined) {
  return [
    h('h2.askable', L('Ce que vous pouvez demander à cette maison', 'What you can ask of this house')),
    h(
      'p.lead',
      L(
        'Elle vient d’un fichier : ses murs, ses fenêtres et ses équipements ne se règlent pas ici. Il n’y a donc pas de choix à classer.',
        'It comes from a file: its walls, windows and equipment cannot be set here. So there are no choices to rank.'
      )
    ),
    h(
      'div.askable',
      h('h3', L('Son bilan', 'Its balance')),
      h(
        'ul',
        [
          h(
            'button.link',
            { type: 'button', onclick: () => go({ fig: 'bbio', near: 0, period: 'year' }) },
            L('D’où vient sa chaleur, par où elle part', 'Where its heat comes from, where it goes')
          ),
          only
            ? h(
                'button.link',
                { type: 'button', onclick: () => go({ panel: only, sheet: phone() ? 'house' : '' }) },
                only === 'future'
                  ? L('Ce qu’elle devient dans un climat plus chaud', 'What becomes of it in a warmer climate')
                  : titles()[only]
              )
            : null
        ].map(item => item && h('li', item))
      ),
      h('h2.askable', L('Et si…', 'What if…')),
      questionList()
    )
  ]
}

export function ranking(narrow: boolean) {
  const { run } = state,
    meta = names()
  if (!run)
    return [
      h(
        'div.absent',
        h('h2', L('Ce qui compte le plus', 'What matters most')),
        h(
          'p',
          L(
            'Le classement s’affiche dès que la première année est calculée.',
            'The ranking appears as soon as the first year is calculated.'
          )
        )
      )
    ]
  const { inputs, files } = run,
    own = figuresOf(run.report),
    figures = mains.filter(key => own.values[key] !== undefined),
    fig = figures.includes(state.rank) ? state.rank : figures[0],
    { short } = meta[fig]
  const { missing, total } = coverage(inputs, files),
    now = { inputs, files, home: own }
  // Each figure has another answer, so all of them stand here before one ranking is read.
  const answer = (key: Figure) => {
    const top = missing ? undefined : heaviest(key, inputs, files, own)
    return top ? titles(inputs)[top] : missing ? L('calcul en cours', 'being calculated') : '–'
  }
  const tools =
    figures.length > 1 && total > 1
      ? h(
          'section.weighs',
          h('h2', L('Ce qui compte le plus', 'What matters most')),
          h(
            'div.answers',
            { role: 'group', 'aria-label': L('Ce qui compte le plus, par chiffre', 'What matters most, by figure') },
            figures.map(key =>
              h(
                'button',
                {
                  type: 'button',
                  'data-key': 'rank-' + key,
                  'aria-pressed': String(fig === key),
                  onclick: () => go({ rank: key })
                },
                h('span', L('sur ', 'on ') + meta[key].on, ' ', h('small', meta[key].short)),
                h('b', answer(key))
              )
            )
          )
        )
      : null
  const head = h(
    'header.stageHead',
    h(
      'div',
      h('h2', L(`Ce qui pèse sur ${meta[fig].on} (${short})`, `What weighs on ${meta[fig].on} (${short})`)),
      h(
        'p',
        L(
          'Un point est la maison affichée avec un seul réglage changé, l’année entière recalculée. Plus une ligne est longue, plus ce choix pèse. À gauche, c’est mieux.',
          'A dot is the house on screen with a single setting changed and the whole year calculated again. The longer a line, the more that choice weighs. Left is better.'
        ) + (narrow ? L(' Touchez une ligne pour voir ses choix.', ' Tap a line to see its choices.') : '')
      )
    )
  )
  // One setting is no ranking. The page says why, and what can be asked of this house.
  const keys = ranked(inputs)
  if (keys.length < 2) return askable(keys[0])
  if (missing) complete(inputs, files)
  else whole = now
  // Until the new ranking is complete the last complete one stays in its place, faded and named for what it is.
  const first = { inputs: defaults, files: {}, home: figuresFor(defaults, {})! },
    last = whole ?? (first.home && !coverage(defaults, {}).missing ? first : undefined)
  const kept = missing && last?.home.values[fig] !== undefined ? last : undefined,
    from = kept ?? now
  const list = rows(fig, from.inputs, from.files, from.home),
    flat = (row: Row) => row.high - row.low <= 0.001,
    moving = list.filter(row => !flat(row)),
    still = list.filter(flat)
  const ask = !missing
    ? null
    : h(
        'div.askSeries',
        h(
          'p',
          kept
            ? L(
                'Le classement de cette maison se prépare. Ci-dessous, celui d’une maison précédente.',
                'The ranking of this house is on its way. Below is that of an earlier house.'
              )
            : L('Le classement de cette maison se prépare.', 'The ranking of this house is on its way.')
        ),
        series.busy && series.name === 'all'
          ? progress()
          : stopped === signature(inputs, files)
            ? h(
                'button.primary',
                { type: 'button', onclick: () => start(inputs, files) },
                L(`Reprendre les ${missing} calculs`, `Resume the ${missing} calculations`)
              )
            : null
      )
  if (!moving.length) return [tools, head, ask]
  const options = { fig, home: from.home, inputs: from.inputs, narrow },
    ceiling = tightest(from.home, fig).limit !== undefined
  const system = moving.find(row => row.key === 'system'),
    others = moving.filter(row => row !== system),
    split = fig === 'cep' && system && others.length > 0
  const parts: Child[] = !split
    ? [chart(moving, options)]
    : (
        [
          [
            L('Chauffage et eau chaude, par énergie', 'Heating and hot water, by energy'),
            byFamily(system, from.inputs)
          ],
          [L('Les autres réglages, sur une échelle agrandie', 'The other settings, on a magnified scale'), others]
        ] as [title: string, part: Row[]][]
      )
        .sort(([, a], [, b]) => Math.max(...b.map(row => row.high)) - Math.max(...a.map(row => row.high)))
        .map(([title, part]) => [h('h3.rankPart', title), chart(part, options)])
  return [
    tools,
    head,
    ask,
    h(
      'div',
      { class: kept ? 'rankKept' : '', inert: Boolean(kept) },
      h(
        'ul.keys.rankKeys',
        [
          [
            'ring',
            kept ? L('cette maison précédente', 'that earlier house') : L('la maison affichée', 'the house on screen')
          ],
          ['less', L('mieux', 'better')],
          ['more', L('moins bien', 'worse')],
          ...(ceiling && moving.some(row => row.high > 1)
            ? [['beyond', L('au-dessus du plafond', 'above the ceiling')]]
            : [])
        ].map(([cls, label]) => h('li', h('i.' + cls), label))
      ),
      parts,
      still.length
        ? h(
            'p.note',
            L('Sans effet sur ce chiffre : ', 'No effect on this figure: ') +
              still.map(row => titles(from.inputs)[row.key].toLowerCase()).join(', ') +
              '.'
          )
        : null,
      h(
        'p.note',
        ceiling
          ? L(
              'L’échelle est la part du plafond atteinte, car le plafond change avec le lieu. ',
              'The scale is the share of the ceiling reached, because the ceiling changes with the place. '
            )
          : L(
              'Sans plafond, l’échelle compare chaque variante à cette maison. ',
              'With no ceiling, the scale compares each variant with this house. '
            ),
        ceiling && fig === 'cep'
          ? L(
              'Le Cep a deux plafonds, le sien et celui du Cep,nr : chaque point est placé selon le plus serré des deux. ',
              'Cep has two ceilings, its own and that of Cep,nr: each dot is placed by the tighter of the two. '
            )
          : '',
        system
          ? L(
              'Les équipements forment des lots : un point peut aussi différer par la ventilation ou l’absence de volets.',
              'Equipment comes in packages: a dot can also differ by its ventilation or by having no shutters.'
            )
          : ''
      )
    )
  ]
}
