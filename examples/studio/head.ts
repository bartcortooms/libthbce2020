// The top of the page: what the house achieves, what the visitor changed, and the three figures that open the pictures.
import { h, el, fill } from './dom.ts'
import { L, n, signed, fixed, language, setLanguage } from './i18n.ts'
import {
  state,
  ahead,
  go,
  change,
  undoAll,
  fromHere,
  giveBack,
  takeBack,
  onScreen,
  shown,
  reference,
  changes,
  draw,
  emit
} from './store.ts'
import { phone } from './screen.ts'
import { figuresOf, mains, names, digits, visible, tightest, asOne, verdict, allowanceFrom } from './figures.ts'
import { figuresFor } from './results.ts'
import { rows } from './rank.ts'
import { distancesToMaxima, type Report } from '../../dist/index.js'
import { balance } from './flow.ts'
import { periods } from './budget.ts'
import { ranked, choices } from './options.ts'
import { climateShort } from './climates.ts'
import { cityOf } from './weather.ts'
import { houses } from './model.ts'
import { askedHere } from './asking.ts'
import { comparedBox, ofStudy } from './rsee.ts'
import { backTo, housesMenu } from './houses.ts'
import type { Figure, Figures, Judged, Nearest, NeedRun, Run, Tab, View } from './types.ts'
import type { Path } from './budget.ts'
import { guestName } from './questions.ts'
import type { Change } from './changes.ts'
import type { Child } from './dom.ts'

const link = (text: string, act: () => void, title?: string) =>
  h('button.link', { type: 'button', onclick: act, title }, text)
export function renderTop() {
  fill(
    el('top'),
    h(
      'p.brand',
      h('b', 'Atelier', h('i', ' Th-BCE')),
      // On a phone the notice is this one word under the name: what the tool is not comes with what it is.
      h(
        'button.unofficial',
        {
          type: 'button',
          title: L('Outil non officiel, sans valeur d’attestation', 'Unofficial tool, certifies nothing'),
          onclick: () => go({ sheet: 'origin' })
        },
        L('non officiel', 'unofficial')
      ),
      h('span', L('comprendre le calcul RE2020 sur une maison', 'understand the RE2020 calculation on one house')),
      h('span.official', origin())
    ),
    h(
      'nav',
      { 'aria-label': L('Aide et fichiers', 'Help and files') },
      link(L('Glossaire', 'Glossary'), () => go({ sheet: 'glossary' })),
      link(L('Ouvrir', 'Open'), () => go({ sheet: 'open' })),
      link(L('Enregistrer', 'Save'), () => go({ sheet: 'save' })),
      h(
        'div.seg',
        { role: 'group', 'aria-label': 'Langue · Language' },
        ['fr', 'en'].map(code =>
          h(
            'button',
            {
              type: 'button',
              lang: code,
              'aria-pressed': String(language() === code),
              title: code === 'fr' ? 'Français' : 'English',
              onclick: () => {
                setLanguage(code)
                emit('language')
              }
            },
            code.toUpperCase()
          )
        )
      )
    )
  )
}

/** Figures of the house on screen. Before the first year is there, those calculated with the page, if this is that house. */
const current = () => {
  const run = shown()
  return ahead() ?? (run ? figuresOf(run.report) : figuresFor(state.inputs, state.files))
}
/** The settings of the house that the figures belong to. */
const subject = () => (ahead() ? state : (shown() ?? state)).inputs
const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + L(' et ', ' and ') + words.at(-1)

/** True once the year on screen is that of the page's own all-electric house, and no longer the visitor's. */
function onGuest() {
  const { asked, aside, run } = state,
    own = asked?.guest ? asked.origin : aside?.guest ? aside : undefined
  return Boolean(own && run && run !== own.run)
}
function studySays({ bbio, bbioMax }: NonNullable<ReturnType<typeof ofStudy>>) {
  if (bbio === undefined) return L('Cette étude ne contient pas de Bbio', 'This study holds no Bbio')
  return bbioMax === undefined
    ? L(`Dans l’étude, le Bbio est de ${n(bbio, 1)}`, `In the study, Bbio is ${n(bbio, 1)}`)
    : L(
        `Dans l’étude, le Bbio est de ${n(bbio, 1)} pour un plafond de ${n(bbioMax, 1)}`,
        `In the study, Bbio is ${n(bbio, 1)} for a ceiling of ${n(bbioMax, 1)}`
      )
}
function title(item: Figures | undefined) {
  // What the study says does not wait for the calculation.
  const file = ofStudy(state.inputs)
  if (file) return studySays(file)
  if (!item)
    return state.error
      ? L('Cette maison n’a pas pu être calculée', 'This house could not be calculated')
      : state.notice
        ? L('Il manque un fichier météo', 'A weather file is missing')
        : L('Calcul de la première année…', 'Calculating the first year…')
  const meta = names(),
    { judged, over: above } = verdict(item),
    over = above.map(key => meta[key].short)
  const guest = onGuest(),
    who = guest ? guestName(state.aside!.inputs) : L('cette maison', 'this house'),
    all = over.length === judged.length,
    count = L(['deux', 'trois', 'quatre'], ['two', 'three', 'four'])
  const inputs = subject()
  if (!judged.length)
    return L('L’Atelier ne connaît pas de plafond pour cette maison', 'The Atelier knows no ceiling for this house')
  const future = inputs.climate === 'csv' || inputs.future === 'now' ? '' : climateShort()[inputs.future]
  // Three tabs stand under this line and there can be four ceilings, so those it counts are named.
  const words =
    over.length > 2
      ? (all
          ? L(
              `${who} dépasse ses ${count[over.length - 2]} plafonds`,
              `${who} exceeds its ${count[over.length - 2]} ceilings`
            )
          : L(
              `${who} dépasse ${count[over.length - 2]} de ses ${count[judged.length - 2]} plafonds`,
              `${who} exceeds ${count[over.length - 2]} of its ${count[judged.length - 2]} ceilings`
            )) +
        L(' : ', ': ') +
        listed(over)
      : over.length
        ? L(
            `${who} dépasse ${over.length > 1 ? 'ses plafonds' : 'son plafond'} ${listed(over.map(name => 'de ' + name))}`,
            `${who} exceeds its ${listed(over)} ceiling${over.length > 1 ? 's' : ''}`
          )
        : judged.length === 1
          ? who + L(' reste sous son plafond de ', ' stays under its ceiling for ') + meta[judged[0]].short
          : who + L(' reste sous ses plafonds thermiques', ' stays under its thermal ceilings')
  return future
    ? L(`Avec le ${future}, ${words}`, `With the ${future}, ${words}`)
    : words[0].toUpperCase() + words.slice(1)
}
function about() {
  const inputs = subject(),
    house = houses().find(([id]) => id === inputs.example)![1]
  return inputs.example === 'custom'
    ? L('Votre déclaration', 'Your declaration')
    : // A long headline leaves room for the start of this line only: the place comes first.
      cityOf(inputs.zone) + ', ' + house[0].toLowerCase() + house.slice(1)
}
// Compare shares of the ceilings because the four quantities have different units.
type Distance = NonNullable<ReturnType<typeof distancesToMaxima>[Judged]>
function margins(run: Run | undefined) {
  if (!run) return
  const meta = names(),
    entries = (Object.entries(distancesToMaxima(run.report as Report)) as [Judged, Distance][])
      .filter(([, item]) => item?.maximum > 0)
      .sort(([, a], [, b]) => a.headroom / a.maximum - b.headroom / b.maximum)
  if (!entries.length) return
  const [key, first] = entries[0]
  const amount = (value: number, precision: number) =>
    value && Math.abs(value) < 0.5 * 10 ** -precision
      ? '< ' + n(10 ** -precision, precision)
      : n(Math.abs(value), precision)
  const share = amount((100 * first.headroom) / first.maximum, 1) + L(' %', '%')
  const label = first.above
    ? L('Dépassement', 'Excess')
    : entries.length > 1 && !phone()
      ? L('Marge minimale', 'Least headroom')
      : L('Marge', 'Headroom')
  return {
    // A phone has room for the share only. The amounts are in the list it opens.
    label: phone()
      ? [label + ' · ' + meta[key].short + ' ' + share]
      : [
          label + ' · ' + meta[key].short + ' ',
          h('b', amount(first.headroom, key === 'dh' ? 0 : 2) + ' ' + meta[key].unit),
          ' (' + share,
          first.above ? null : h('span.ofCeiling', L(' du plafond', ' of the ceiling')),
          ')'
        ],
    lines: entries.map(([id, item]) =>
      h(
        'span',
        h('b', meta[id].short),
        ' ',
        item.above ? L('dépassement ', 'over by ') : L('marge ', 'headroom '),
        amount(item.headroom, id === 'dh' ? 0 : 2) +
          ' ' +
          meta[id].unit +
          ' (' +
          amount((100 * item.headroom) / item.maximum, 1) +
          L(' %)', '%)')
      )
    )
  }
}

function differences(before: NeedRun, after: NeedRun) {
  const a = before.report.bbio.detail?.components,
    b = after.report.bbio.detail?.components
  if (!a || !b || !before.report.heatBudget || !after.report.heatBudget) return
  const months = periods().find(([key]) => key === 'year')![2]
  const old = balance(before, months),
    now = balance(after, months)
  const heating = b.heatingNeeds - a.heatingNeeds
  const dh = figuresOf(after.report).values.dh! - figuresOf(before.report).values.dh!
  const summary = []
  if (Math.abs(heating) >= 0.05)
    summary.push(
      heating > 0
        ? L('Plus de chauffage nécessaire', 'More heating needed')
        : L('Moins de chauffage nécessaire', 'Less heating needed')
    )
  if (visible('dh', dh))
    summary.push(
      dh > 0
        ? L('plus d’inconfort en été', 'more summer discomfort')
        : L('moins d’inconfort en été', 'less summer discomfort')
    )
  const line = (name: string, value: number, unit = ' kWh/m²') => h('span', name + ' ', h('b', signed(value, 2) + unit))
  const losses = (paths: Path[]) => paths.reduce((total, key) => total + old[key]! - now[key]!, 0)
  return [
    summary.length ? h('b.lead', summary.join(' · ')) : null,
    line(L('Chauffage', 'Heating'), heating),
    line(L('Froid', 'Cooling'), b.coolingNeeds - a.coolingNeeds),
    line(L('Éclairage', 'Lighting'), b.lightingNeeds - a.lightingNeeds),
    line(L('Soleil par les fenêtres', 'Sun through the windows'), now.sun! - old.sun!, ' kWh'),
    line(
      L('Pertes par transmission', 'Transmission losses'),
      losses(['walls', 'roof', 'floor', 'windows', 'bridges']),
      ' kWh'
    ),
    h(
      'button.link',
      { type: 'button', onclick: () => go({ fig: 'bbio', near: 0, period: 'year' }) },
      L('Voir le bilan', 'See heat balance')
    )
  ]
}

/** The exact figures behind the headline: the headroom under each ceiling and, after a change, what moved. */
function details(before: Run | undefined, run: Run | undefined) {
  const room = margins(run),
    moved = before && differences(before as NeedRun, run as NeedRun)
  if (!room && !moved) return
  return h(
    'details.pop.exactly',
    { open: el('verdict').querySelector<HTMLDetailsElement>('.exactly')?.open },
    h('summary', moved ? L('Écarts et marges', 'Changes and headroom') : room!.label),
    h(
      'div.readings',
      moved,
      moved && room ? h('b.lead', L('Marge sous chaque plafond', 'Headroom under each ceiling')) : null,
      room?.lines
    )
  )
}
const origin = () => [
  L('Outil non officiel, sans valeur d’attestation. ', 'Unofficial tool, certifies nothing. '),
  link(L('Origine et limites', 'Origin and limits'), () => go({ sheet: 'origin' }))
]

/** What the visitor changed. One change is named on the line. Several open from their number, so the picture stays in its place. */
function changed(list: Change[]) {
  const items = h(
    'ul',
    { 'aria-label': L('Vos changements', 'Your changes') },
    list.map(item =>
      h(
        'li',
        { title: [item.label, item.text, item.detail].filter(Boolean).join(' · ') },
        h('span', h('b', item.label), ' ', item.text),
        h(
          'button',
          {
            type: 'button',
            'aria-label': L('Annuler : ', 'Undo: ') + item.label,
            title: L('Annuler ce changement', 'Undo this change'),
            onclick: () => (state.asked?.origin && state.asked.stage !== 'ask' ? giveBack() : change(item.back))
          },
          '✕'
        )
      )
    )
  )
  const all = list.length > 1 ? link(L('Tout annuler', 'Undo all'), undoAll) : null
  return phone() || list.length < 2
    ? [items, all]
    : h(
        'details.pop.several',
        { open: el('verdict').querySelector<HTMLDetailsElement>('.several')?.open },
        h('summary', L(`${list.length} changements`, `${list.length} changes`)),
        h('div.readings', items, all)
      )
}
/** On a phone the study and the calculation open under the headline: beside the picture there is no room. */
function besideStudy() {
  const box = comparedBox(onScreen())
  return (
    box &&
    h(
      'details.pop.compared',
      { open: el('verdict').querySelector<HTMLDetailsElement>('.compared')?.open },
      h('summary', L('L’étude et ce calcul', 'The study and this calculation')),
      box
    )
  )
}
export function renderVerdict() {
  const { asked, aside } = state,
    list = asked?.guest ? [] : changes(),
    before = state.before,
    comparing = before && state.run && before !== state.run
  const switcher = comparing
    ? h(
        'div.seg.small',
        { role: 'group', 'aria-label': L('Maison montrée', 'House shown') },
        [
          ['before', L('Avant', 'Before')],
          ['after', L('Après', 'After')]
        ].map(([side, label]) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String((state.side === 'before') === (side === 'before')),
              onclick: () => go({ side: side as View['side'] })
            },
            label
          )
        )
      )
    : null
  // The question itself says which house it is on. This line does so wherever the question is not in sight.
  const house = onScreen(),
    own = house.origin === 'own'
  const other = !aside
    ? housesMenu()
    : asked?.guest && askedHere()
      ? null
      : h(
          'div.asideLine',
          h(
            'span',
            own
              ? L('Votre maison est gardée de côté', 'Your own house is kept aside')
              : [h('b', house.name), L(' est gardée de côté', ' is kept aside')]
          ),
          link(own ? L('Revenir à ma maison', 'Back to my house') : backTo(house), asked?.guest ? giveBack : takeBack)
        )
  const mine = list.length
    ? h(
        'div.changes',
        changed(list),
        switcher,
        comparing && !state.busy && !asked
          ? link(
              L('Repartir d’ici', 'Start from here'),
              fromHere,
              L(
                'Les prochains écarts se mesureront depuis cette maison.',
                'The next differences will be measured from this house.'
              )
            )
          : null
      )
    : asked?.guest
      ? switcher
      : null
  fill(
    el('verdict'),
    state.warning
      ? h(
          'p.warning',
          state.warning,
          ' ',
          link(L('Fermer', 'Close'), () => {
            state.warning = ''
            draw()
          })
        )
      : null,
    // One height, before and after a change, with room for two lines: whatever it says, the picture under it does not move.
    h(
      'div.verdictLine',
      h('h1#headline', { tabindex: -1 }, title(current())),
      other,
      mine,
      other || mine ? null : h('p', about() + '.'),
      details(state.busy ? undefined : reference(), shown()),
      phone() && !aside ? besideStudy() : null
    )
  )
}

/** Under its ceiling, a summer above the first threshold of the method is no good news either: the tab says both. */
const warm = (key: Judged, { value, limit, over }: Nearest) =>
  key === 'dh' && !over && limit !== undefined && value! > allowanceFrom
function gauge(key: Figure, item: Figures, before: Figures | undefined) {
  const near = tightest(item, key) as Nearest & { value: number },
    { key: by, value, limit, over } = near,
    was = before?.values[by],
    top = Math.max((limit ?? value) * 1.25, value * 1.04, (was ?? 0) * 1.04, 1e-9),
    at = (x: number) => (100 * x) / top + '%'
  return h(
    'span.gauge',
    { 'aria-hidden': 'true' },
    h('i', {
      class: limit === undefined ? 'plain' : over ? 'over' : warm(key, near) ? 'warm' : '',
      style: { width: at(value) }
    }),
    was !== undefined && Math.abs(was - value) / top > 0.004 ? h('i.was', { style: { left: at(was) } }) : null,
    limit === undefined ? null : h('i.limit', { style: { left: at(limit) } })
  )
}
function standing(key: Figure, item: Figures) {
  const near = tightest(item, key) as Nearest & { value: number },
    { key: by, value, limit, over } = near,
    { unit } = names()[key],
    inputs = subject(),
    shell = inputs.example === 'shell',
    study = key === 'bbio' ? ofStudy(inputs)?.bbio : undefined
  if (study !== undefined)
    return h(
      'span.standing',
      h('b.asWritten', n(study, 1)),
      inputs.climate === 'csv'
        ? L(' dans l’étude', ' in the study')
        : L(' dans l’étude, autre météo', ' in the study, other weather')
    )
  if (limit === undefined)
    return h(
      'span.standing',
      shell
        ? L('Plafond : donnez une date de permis', 'Ceiling: give a permit date')
        : L('Sans plafond ici', 'No ceiling here')
    )
  if (warm(key, near))
    return h(
      'span.standing',
      L(
        `Entre ${n(allowanceFrom, 0)} et le plafond de ${n(limit, 0)}`,
        `Between ${n(allowanceFrom, 0)} and the ceiling of ${n(limit, 0)}`
      )
    )
  // Cep has a second ceiling, for its non-renewable part. With wood the two values differ, so that value is given too.
  const second = by !== key,
    apart = second && !asOne(item)
  return h(
    'span.standing',
    { class: over ? 'over' : '' },
    h('b', over ? L('Dépasse ', 'Exceeds ') : L('Sous ', 'Under ')),
    second
      ? L('le plafond Cep,nr de ', 'the Cep,nr ceiling of ') + n(limit, 1)
      : L('le plafond de ', 'the ceiling of ') + n(limit, digits[key]),
    apart ? L(` avec ${n(value, 1)}`, ` with ${n(value, 1)}`) : '',
    h('small', { class: second ? 'nrUnit' : '' }, ' ' + unit)
  )
}
/** The fourth tab carries a small version of its own picture: the reach of the settings on Bbio. */
function miniature() {
  const run = state.run,
    inputs = run?.inputs ?? state.inputs,
    files = run?.files ?? state.files,
    home = run ? figuresOf(run.report) : figuresFor(inputs, files),
    list = home ? rows('bbio', inputs, files, home).slice(0, 5) : []
  const whole = ranked(inputs).every(key =>
    choices(key, inputs).every(item => figuresFor({ ...inputs, ...item.patch }, files))
  )
  if (!whole || list.length < 2)
    return [
      h(
        'span.standing',
        ranked(inputs).length > 1
          ? L('Chaque réglage, classé par son effet', 'Every setting, ranked by its effect')
          : L('Rien à classer : ce qu’on peut lui demander', 'Nothing to rank: what you can ask of it')
      )
    ]
  const top = Math.max(...list.map(row => row.high)),
    low = Math.min(...list.map(row => row.low))
  return [
    h(
      'span.mini',
      { 'aria-hidden': 'true' },
      list.map(row =>
        h('i', {
          style: {
            left: (100 * (row.low - low)) / (top - low) + '%',
            width: (100 * (row.high - row.low)) / (top - low) + '%'
          }
        })
      )
    )
  ]
}
export function renderTabs() {
  const item = current(),
    run = shown(),
    was = ahead() ? state.before : reference(),
    before = was && figuresOf(was.report),
    meta = names(),
    order: Tab[] = [...mains, 'what']
  const tab = (key: Tab, ...inside: Child[]) =>
    h(
      'button#tab-' + key + '.tab',
      {
        type: 'button',
        role: 'tab',
        class: key === 'what' ? 'what' : '',
        'aria-selected': String(state.fig === key),
        'aria-controls': 'stage',
        tabindex: state.fig === key ? 0 : -1,
        onclick: () => {
          go(key === 'what' ? { fig: key, rank: state.fig === 'what' ? state.rank : state.fig } : { fig: key })
          if (phone()) el('tabs').scrollIntoView({ block: 'start' })
        },
        onkeydown: event => {
          const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key as 'ArrowLeft']
          if (!by) return
          event.preventDefault()
          const next = order[(order.indexOf(key) + by + order.length) % order.length]
          el('tab-' + next).click()
          el('tab-' + next).focus()
        }
      },
      inside
    )
  fill(
    el('tabs'),
    mains.map(key => {
      // Judged by the ceiling of Cep,nr, the figure takes its name, unless wood sets the two values apart.
      const one = (figures: Figures | undefined) => !figures || figures.values.cep === undefined || asOne(figures),
        named =
          key === 'cep' && item && tightest(item, key).key === 'cepNr' && one(item) && one(before) ? 'cepNr' : key,
        { ask } = meta[key],
        { name, short, unit } = meta[named],
        value = item?.values[named],
        was = before?.values[named],
        moved = value !== undefined && was !== undefined && visible(key, value - was)
      const label = h('span.tabName', { title: name }, ask, ' ', h('small', short))
      if (value === undefined)
        return tab(
          key,
          label,
          h(
            'span.standing',
            run?.shell
              ? L('Pas dans l’enveloppe seule', 'Not from the envelope alone')
              : item || run
                ? L('Pas calculé pour cette maison', 'Not calculated for this house')
                : '…'
          )
        )
      return tab(
        key,
        label,
        h(
          'span.tabValue',
          // The figure before stands first: a difference written after a figure was read as a part of it.
          moved
            ? h(
                'em',
                { title: L('la maison de départ, en ', 'the starting house, in ') + unit },
                h('span.unseen', L('avant ', 'before ')),
                fixed(was, digits[key]),
                h('span', { 'aria-hidden': 'true' }, ' → '),
                h('span.unseen', L(', maintenant ', ', now '))
              )
            : null,
          h('b#value-' + key, fixed(value, digits[key]))
        ),
        gauge(key, item!, before),
        standing(key, item!)
      )
    }),
    tab('what', h('span.tabName', L('Ce qui compte le plus', 'What matters most')), miniature())
  )
}
