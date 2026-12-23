// Beside the picture: the house and its settings. On a phone they open as a sheet from the bottom bar, as the questions do.
import { h, el, fill } from './dom.ts'
import { L, n, fixed, upper } from './i18n.ts'
import { state, go, change, onScreen, reference } from './store.ts'
import { groups, titles, shorts, choices, exacts, wordsFor } from './options.ts'
import { mains, names, digits, tightest } from './figures.ts'
import { figuresFor, series } from './results.ts'
import { calculate, seriesProgress } from './rank.ts'
import { questionList } from './asking.ts'
import { comparedBox } from './rsee.ts'
import { nameOf } from './houses.ts'
import { phone } from './screen.ts'
import { families, inFamily, isSection, largestBay, onTwoStoreys } from './model.ts'
import { changesBetween } from './changes.ts'
import { guestName } from './questions.ts'
import type { Choice, Offered } from './options.ts'
import type { Figure, Figures, Future, Inputs, Setting, System } from './types.ts'

// ---- The house: every setting with its value, then one setting with its choices
/** The settings that are set in the panel of another one. */
const within: Partial<Record<Setting, Offered>> = { side: 'open', protectedU: 'shutters' }
function row(key: Offered, names: Record<Offered, string>, inputs: Inputs) {
  const [words, value] = wordsFor(key, inputs),
    was = reference()?.inputs ?? state.before?.inputs,
    changed = was && changesBetween(was, inputs).some(item => (within[item.key] ?? item.key) === key)
  return h(
    'button.setting',
    { type: 'button', 'data-key': 'set-' + key, class: changed ? 'changed' : '', onclick: () => go({ panel: key }) },
    h('span', shorts()[key] ?? names[key]),
    h('b', words),
    h('small', key === 'system' ? '' : key === 'future' ? value.split(', ')[0] : value)
  )
}
function house() {
  const { inputs } = state,
    names = titles(inputs),
    custom = inputs.example === 'custom',
    guest = Boolean(state.asked?.guest || state.aside?.guest),
    open = onScreen(),
    study = guest ? null : comparedBox(open),
    // Another type of house would take the place of the study: it is chosen on the visitor's own.
    settings = groups(inputs).filter(([, list]) => !(study && list.includes('example')))
  return h(
    'section.house',
    h(
      'h2',
      guest
        ? upper(guestName(state.aside!.inputs))
        : study
          ? L('La maison de l’étude', 'The house of the study')
          : L('La maison', 'The house')
    ),
    guest
      ? h(
          'p',
          open.origin === 'own'
            ? L('Celle de la question. La vôtre est gardée de côté.', 'The one of the question. Yours is kept aside.')
            : [
                L('Celle de la question. ', 'The one of the question. '),
                nameOf(open),
                L(' est gardée de côté.', ' is kept aside.')
              ]
        )
      : (study ??
          h(
            'p',
            custom
              ? L(
                  'Cette maison vient d’une déclaration : ses valeurs se changent dans le texte.',
                  'This house comes from a declaration: its values are changed in the text.'
                )
              : L('Changez un réglage : l’année est recalculée.', 'Change a setting: the year is calculated again.')
          )),
    custom && !study
      ? h(
          'button.second',
          { type: 'button', onclick: () => go({ sheet: 'json' }) },
          L('Voir et modifier la déclaration', 'See and edit the declaration')
        )
      : null,
    inputs.climate === 'csv'
      ? h(
          'p.fileNote',
          L('Météo : ', 'Weather: '),
          state.files.bc
            ? [L('votre fichier ', 'your file '), h('span.fileName', state.files.bc.name), '. ']
            : L('vos fichiers. ', 'your files. '),
          h('button.link', { type: 'button', onclick: () => go({ sheet: 'weather' }) }, L('Changer…', 'Change…')),
          ' · ',
          h(
            'button.link',
            { type: 'button', onclick: () => change({ climate: 'open' }) },
            L('Reprendre la météo fournie', 'Use the bundled weather again')
          )
        )
      : null,
    settings.map(([title, list]) =>
      h(
        'div',
        h('h3', title),
        list.map(key => row(key, names, inputs))
      )
    ),
    study
      ? [
          h('h3', L('Aller plus loin', 'Going further')),
          h(
            'button.link.block',
            { type: 'button', onclick: () => go({ sheet: 'json' }) },
            L('Voir et modifier sa déclaration', 'See and edit its declaration')
          )
        ]
      : null
  )
}
/** Every package says what it is made of, and not only the one in use. */
let described = false
/** The arrows go from choice to choice, and Enter or the space bar takes one: each is a year to calculate. */
function walk(event: KeyboardEvent) {
  const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key as 'ArrowUp']
  if (!by) return
  event.preventDefault()
  const all = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="radio"]')],
    next = all[(all.indexOf(document.activeElement as HTMLElement) + by + all.length) % all.length]
  for (const item of all) item.tabIndex = item === next ? 0 : -1
  next.focus()
}
/** What another type of house changes and what it keeps, before one is chosen. */
function withShape(inputs: Inputs) {
  if (inputs.example === 'custom')
    return L(
      'Une maison de la liste prend la place de votre déclaration, avec les équipements de l’exemple.',
      'A house of the list takes the place of your declaration, with the equipment of the example.'
    )
  const floors = !isSection(inputs.example)
  return [
    L(
      'Une autre maison apporte son plan, ses autres fenêtres et l’isolation de son sol. Le reste ne change pas : lieu, isolation, volets, équipements.',
      'Another house brings its plan, its other windows and the insulation of its floor. The rest stays: place, insulation, shutters, equipment.'
    ),
    floors && onTwoStoreys(inputs.system),
    floors &&
      inputs.bay > largestBay('attic') &&
      L(
        `La baie du séjour y est ramenée à ${largestBay('attic')} m².`,
        `Its living-room window is reduced to ${largestBay('attic')} m².`
      ),
    L('L’enveloppe seule se calcule sans équipements.', 'The shell is calculated without equipment.')
  ]
    .filter(Boolean)
    .join(' ')
}
function panel(key: Offered) {
  const { inputs, files } = state,
    name = titles(inputs)[key],
    list = choices(key, inputs),
    shown = key === 'filing' ? [] : mains
  const figures = list.map(item => figuresFor({ ...inputs, ...item.patch }, files)),
    missing = figures.filter(item => !item).length,
    fig = state.fig === 'what' ? state.rank : state.fig
  const known = shown.length > 0 && figures.some(Boolean),
    running = series.busy && series.name === key
  const cell = (item: Figures | undefined, k: Figure) => {
    const value = item?.values[k]
    return h(
      'span.cell',
      {
        class: (item && tightest(item, k).over ? 'over ' : '') + (k === fig ? 'on' : ''),
        title:
          !item || !tightest(item, k).over
            ? ''
            : tightest(item, k).key === 'cepNr'
              ? L('au-dessus du plafond Cep,nr', 'above the Cep,nr ceiling')
              : L('au-dessus du plafond', 'above the ceiling')
      },
      value === undefined ? '–' : fixed(value, digits[k])
    )
  }
  // The ceilings change with the place: 58 can be too much in one and 66 allowed in another.
  const ceilings = known && key === 'zone'
  const ceiling = (item: Figures | undefined, k: Figure) => {
    const limit = item && tightest(item, k).limit
    return h('small.cell.max', limit === undefined ? '' : n(limit, digits[k]))
  }
  // Two future years in a row where the warmer climate gives the lower DH, when these figures show it.
  const degrees: Partial<Record<Future, string>> = { '2c': '+2 °C', '27c': L('+2,7 °C', '+2.7 °C'), '4c': '+4 °C' },
    dhOf = (i: number) => figures[i]?.values.dh ?? NaN,
    pair = list.findIndex(
      (item, i) => key === 'future' && (item.patch.future ?? inputs.future) !== 'now' && dhOf(i + 1) < dhOf(i)
    ),
    cooler = pair < 0 ? undefined : [pair, pair + 1].map(i => degrees[list[i].patch.future ?? inputs.future])
  const exact = exacts(key, inputs),
    first = Math.max(
      0,
      list.findIndex(item => item.now)
    )
  const option = (item: Choice, i: number, short?: string, family?: string) => {
    const [words, value] = item.words,
      data = figures[i]
    return h(
      'button.option',
      {
        type: 'button',
        role: 'radio',
        'data-key': key + item.id,
        class: !known ? 'bare' : ceilings ? 'limits' : '',
        tabindex: i === first ? 0 : -1,
        'aria-checked': String(item.now),
        title: short ? words + '. ' + value : undefined,
        'aria-label': [
          ...(short ? [family, short] : []),
          words,
          value,
          ...(known && data
            ? shown
                .filter(k => data.values[k] !== undefined)
                .map(
                  k =>
                    names()[k].short +
                    ' ' +
                    n(data.values[k], digits[k]) +
                    (ceilings ? L(', plafond ', ', ceiling ') + n(tightest(data, k).limit, digits[k]) : '')
                )
            : [])
        ].join(', '),
        onclick: () => {
          if (!item.now) change(item.patch)
        }
      },
      h(
        'span.optionWords',
        h('b', short ?? words),
        !short ? h('small', value) : item.now || described ? h('small', words + '. ' + value) : null
      ),
      known ? shown.map(k => cell(data, k)) : null,
      ceilings ? shown.map(k => ceiling(data, k)) : null
    )
  }
  // The packages are many: they stand under the energy they use, one line each.
  const grouped = () =>
    families().map(([id, family, packages]) =>
      h(
        'div.family',
        { role: 'group', 'aria-label': family, 'data-family': id },
        h('h3', { 'aria-hidden': 'true' }, family),
        packages.map(name => {
          const i = list.findIndex(item => item.id === name)
          return i < 0 ? null : option(list[i], i, inFamily()[name as System], family)
        })
      )
    )
  return h(
    'section.house.choose',
    h('button.back', { type: 'button', onclick: () => go({ panel: '' }) }, '‹ ' + L('La maison', 'The house')),
    h('h2', name),
    key === 'example' ? h('p', withShape(inputs)) : null,
    key === 'future'
      ? h(
          'p',
          L(
            'Le climat change la météo du calcul. Les plafonds restent ceux d’aujourd’hui.',
            'The climate changes the weather of the calculation. The ceilings stay those of today.'
          ),
          ' ',
          L(
            'L’année d’aujourd’hui et celles de demain viennent de sources différentes, et celles de demain d’un seul modèle : ce sont des ordres de grandeur.',
            'Today’s year and the future ones come from different sources, and the future ones from a single model: these are orders of magnitude.'
          ),
          cooler
            ? L(
                ` Ici, ${cooler[1]} donne même moins de DH que ${cooler[0]}.`,
                ` Here ${cooler[1]} even gives less DH than ${cooler[0]}.`
              )
            : ''
        )
      : null,
    key === 'turn'
      ? h(
          'p',
          L(
            'La maison tourne sur son terrain, plan et fenêtres compris.',
            'The house turns on its plot, plan and windows included.'
          )
        )
      : null,
    key === 'filing'
      ? h(
          'p',
          L(
            'Une enveloppe seule n’a pas de plafond sans la date du permis de construire.',
            'A shell has no ceiling without the date of its building permit.'
          )
        )
      : null,
    key === 'system'
      ? h(
          'button.link.describe',
          {
            type: 'button',
            'data-key': 'describe',
            'aria-pressed': String(described),
            onclick: () => {
              described = !described
              renderSide()
            }
          },
          described
            ? L('Ne décrire que le choix fait', 'Describe the chosen one only')
            : L('Décrire chaque équipement', 'Describe every package')
        )
      : null,
    known
      ? [
          h(
            'p',
            L(
              'À droite, ce que chaque choix donne pour cette maison.',
              'On the right, what each choice gives for this house.'
            ),
            ceilings
              ? L(
                  ' Dessous, le plafond, qui change avec le lieu. Celui du Cep est le plus serré de ses deux plafonds.',
                  ' Below it, the ceiling, which changes with the place. That of Cep is the tighter of its two ceilings.'
                )
              : ''
          ),
          h(
            'div.cellHead',
            { 'aria-hidden': 'true' },
            shown.map(k => h('span', { class: k === fig ? 'on' : '' }, names()[k].short))
          )
        ]
      : null,
    list.length
      ? h(
          'div',
          { role: 'radiogroup', 'aria-label': name, onkeydown: walk },
          key === 'system' ? grouped() : list.map((item, i) => option(item, i))
        )
      : null,
    key === 'future'
      ? h(
          'button.second.wide',
          { type: 'button', onclick: () => go({ sheet: 'weather' }) },
          L('Vos années météo…', 'Your weather years…')
        )
      : null,
    known && figures.some(item => item && shown.some(k => tightest(item, k).over))
      ? h(
          'small.foot',
          h('span.over', L('En rouge', 'In red')),
          L(' : au-dessus du plafond', ': above the ceiling'),
          figures.some(item => item?.over.cepNr)
            ? L(' (pour le Cep, le sien ou celui du Cep,nr).', ' (for Cep, its own or that of Cep,nr).')
            : '.'
        )
      : null,
    shown.length && missing
      ? running
        ? seriesProgress()
        : h(
            'button.second.wide',
            { type: 'button', disabled: state.busy, onclick: () => calculate(key, inputs, files) },
            L(
              `Calculer l’effet de chaque choix (${missing} calcul${missing > 1 ? 's' : ''})`,
              `Calculate the effect of each choice (${missing} calculation${missing > 1 ? 's' : ''})`
            )
          )
      : null,
    exact.length
      ? h(
          'div.exact',
          h('h3', L('Valeur exacte', 'Exact value')),
          exact.map(([field, min, max, step, unit, places, label]) => {
            const id = 'exact-' + field,
              output = h('output', { for: id }, n(inputs[field], places) + ' ' + unit)
            return h(
              'div',
              h('label', { for: id }, label),
              output,
              h('input', {
                id,
                type: 'range',
                min,
                max,
                step,
                value: inputs[field],
                oninput: event => {
                  output.textContent = n(event.target.valueAsNumber, places) + ' ' + unit
                },
                onchange: event => change({ [field]: event.target.valueAsNumber })
              })
            )
          })
        )
      : null,
    key === 'filing'
      ? h(
          'div.exact',
          h('label', { for: 'exact-filing' }, L('Dépôt du permis', 'Permit filed on')),
          h('input#exact-filing', {
            type: 'date',
            min: '2022-01-01',
            value: inputs.filing,
            onchange: event => {
              const { value } = event.target
              if (value === '' || value >= '2022-01-01') change({ filing: value })
            }
          }),
          inputs.filing
            ? h(
                'button.link',
                { type: 'button', onclick: () => change({ filing: '' }) },
                L('Retirer la date', 'Remove the date')
              )
            : null
        )
      : null
  )
}

let last = '',
  lastOpen = '',
  cameFrom = 0,
  listAt = 0
export function renderSide() {
  const small = phone(),
    sheet = ['ask', 'house'].includes(state.sheet) ? state.sheet : '',
    open = small ? sheet : '',
    root = el('aside')
  document.body.dataset.sheet = open
  if (state.panel && ![...groups(state.inputs).flatMap(([, keys]) => keys), 'example'].includes(state.panel))
    state.panel = ''
  const at = root.scrollTop
  root.hidden = small && !open
  root.setAttribute('aria-label', open === 'ask' ? L('Questions', 'Questions') : L('Réglages', 'Settings'))
  fill(
    root,
    h('button.close', { type: 'button', onclick: () => go({ sheet: '', panel: '' }) }, L('Fermer', 'Close')),
    open === 'ask'
      ? h('section.askList', h('h2', L('Et si…', 'What if…')), questionList())
      : state.panel
        ? panel(state.panel as Offered)
        : house()
  )
  // A setting opens at its top, and the list comes back where it was left.
  if (!last && state.panel) listAt = at
  root.scrollTop = last === open + state.panel ? at : last && !state.panel && !open ? listAt : 0
  if (open && open !== last.slice(0, open.length))
    requestAnimationFrame(() => (root.querySelector<HTMLElement>('.close') ?? root).focus({ preventScroll: true }))
  // The house stays in sight above the settings, and the page comes back to where it was.
  if (open && !lastOpen) {
    cameFrom = scrollY
    requestAnimationFrame(() => (open === 'house' ? scrollTo(0, 0) : el('tabs').scrollIntoView({ block: 'start' })))
  }
  if (!open && lastOpen && small && !(lastOpen === 'ask' && state.asked))
    requestAnimationFrame(() => scrollTo(0, cameFrom))
  lastOpen = open
  last = open + state.panel
  // An open sheet covers the bar, so the keyboard and a screen reader pass it by as well.
  el('foot').inert = Boolean(open)
  const bar = (text: string, act: () => void) => h('button', { type: 'button', onclick: act }, text)
  fill(
    el('foot'),
    bar(L('Et si… ?', 'What if…?'), () => go({ sheet: 'ask', panel: '' })),
    bar(L('Changer la maison', 'Change the house'), () => go({ sheet: 'house' })),
    state.fig === 'what'
      ? bar(L('Les images', 'The pictures'), () => go({ fig: state.rank }))
      : bar(L('Ce qui compte', 'What matters'), () => go({ fig: 'what', rank: state.fig as Figure }))
  )
}
