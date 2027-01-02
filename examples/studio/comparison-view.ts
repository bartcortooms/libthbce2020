// The table that takes the place of the picture: a column for the house and one for each variant. First what comes of it,
// against the ceilings, then what differs between them, then where the difference comes from.
import { isOffices } from './house-kind.ts'
import { state } from './store.ts'
import { useState } from 'preact/hooks'
import { Naming } from './variant-name.ts'
import { changesBetween } from './changes.ts'
import { columnsNow, comparable, concluded, fromTo, isJoint, isRough } from './comparison.ts'
import { differences, known, makeUps, results } from './comparison-rows.ts'
import type { Row } from './comparison-rows.ts'
import type { Column, Conclusion } from './comparison.ts'
import { cross } from './controls.ts'
import type { Child } from './dom.ts'
import { digits, names, tooLowWords } from './figures.ts'
import { fixed, L } from './i18n.ts'
import { h, part, show } from './live.ts'
import { portrait } from './portrait.ts'
import { phone } from './screen.ts'
import { go } from './store.ts'
import { toColumn } from './variant-bar.ts'
import {
  houseItself,
  isFull,
  isOfExample,
  joinVariants,
  makeItMine,
  makeItTheHouse,
  newVariant,
  removeVariant
} from './variant-acts.ts'
import { clash, together } from './variants.ts'
import type { Judged, Variant } from './types.ts'

// ---- What can be concluded
const nameOf = ({ column }: { column: Column }) => h('b', column.name)
const listed = (items: Child[]) =>
  items.flatMap((item, i) => (i ? [i === items.length - 1 ? L(' et ', ' and ') : ', ', item] : [item]))
const titles = (): Record<Judged, string> => ({
  bbio: L('Le moins de besoins', 'Least need'),
  dh: L('L’été le plus frais', 'Coolest summer'),
  cep: L('Le moins d’énergie', 'Least energy'),
  cepNr: L('Le moins d’énergie non renouvelable', 'Least energy that is not renewable')
})
function lead({ kind, one }: Conclusion): Child {
  if (kind === 'same')
    return L('Toutes donnent à peu près les mêmes résultats.', 'They all give about the same results.')
  if (kind === 'part') return L('L’énergie ne se compare pas ici.', 'The energy cannot be compared here.')
  if (kind === 'house')
    return either(
      L('Aucune variante ne fait mieux que la maison elle-même.', 'No variant does better than the house itself.'),
      L(
        'Aucune variante ne fait mieux que les bureaux eux-mêmes.',
        'No variant does better than the offices themselves.'
      )
    )
  if (kind === 'one')
    return [
      h('b', one!.name),
      L(
        ' fait le mieux, ou aussi bien que les autres, partout.',
        ' does best, or as well as the others, on everything.'
      )
    ]
  return L(
    'Aucune n’est la meilleure partout : cela dépend de ce qui compte.',
    'None is best at everything: it depends on what matters.'
  )
}
/** The best on each figure, with what it gains on the house, and what it costs elsewhere. */
const words = (conclusion: Conclusion) => [
  h('p.lead', lead(conclusion)),
  conclusion.winners.length
    ? h(
        'ul',
        conclusion.winners.map(({ fig, best, near, house }) => {
          const [from, to] = [house, best].map(({ figures }) => figures.values[fig]!),
            others = near.filter(item => item !== best)
          return h(
            'li',
            { key: fig },
            h('span', titles()[fig] + L(' : ', ': ')),
            listed([best, ...others].map(nameOf)),
            others.length ? L(', à peu près pareil', ', about the same') : null,
            near.includes(house) ? null : h('small', ' · ' + fromTo(fig, from, to))
          )
        })
      )
    : null,
  conclusion.tooLow.length
    ? h(
        'p.price',
        { key: 'low' },
        tooLowWords().replace(/\.$/, ''),
        ' (',
        listed(conclusion.tooLow.map(column => nameOf({ column }))),
        ').'
      )
    : null,
  conclusion.prices.map(({ column, fig, from, to }) =>
    h(
      'p.price',
      { key: String(column.place) + fig },
      L('Mais ', 'But '),
      h('b', column.name),
      {
        bbio: L(' demande plus de chaleur, de froid ou de lumière : ', ' needs more heat, cold or light: '),
        dh: L(' rend l’été plus chaud : ', ' makes the summer hotter: '),
        cep: L(' consomme plus d’énergie : ', ' uses more energy: '),
        cepNr: L(' consomme plus d’énergie non renouvelable : ', ' uses more energy that is not renewable: ')
      }[fig],
      fromTo(fig, from, to)
    )
  ),
  conclusion.passed.map(({ column, key, value, limit }) =>
    h(
      'p.price',
      { key: 'over' + String(column.place) + key },
      h('b', column.name),
      L(' dépasse le plafond de ', ' goes above the ceiling of ') + names()[key].short + L(' : ', ': '),
      h('span.over', fixed(value, digits[key])),
      L(' pour ', ' against ') + fixed(limit, digits[key]) + ' ' + names()[key].unit
    )
  )
]

// ---- The heads of the columns and what can be done with them
/** Drawn only where the houses do not look the same. */
const looksDiffer = (columns: Column[]) =>
  columns.some(({ inputs }) =>
    changesBetween(columns[0].inputs, inputs).some(({ key }) =>
      ['own', 'bay', 'size', 'width', 'example', 'turn', 'shutters', 'wallColour', 'roofColour', 'solar'].includes(key)
    )
  )
const Head = ({ column, drawings }: { column: Column; drawings: boolean }) => {
  const [naming, name] = useState(false),
    { variant, why } = column
  return h(
    'div.columnHead',
    drawings && !why ? portrait(column.inputs) : null,
    naming && variant
      ? part(Naming, { id: variant.id, name: column.name, given: variant.given, done: () => name(false) })
      : h(
          'button.link.columnName',
          {
            type: 'button',
            'data-key': 'column-' + column.place,
            disabled: Boolean(why),
            title: L('Voir son image', 'See its picture'),
            onclick: () => {
              toColumn(column)
              go({ comparing: false })
            }
          },
          column.name
        ),
    variant && !naming
      ? h(
          'span.columnTools',
          column.here || why
            ? null
            : h(
                'button.link',
                {
                  type: 'button',
                  'data-key': 'set-' + variant.id,
                  title: L('La régler dans la liste', 'Set it in the list'),
                  onclick: () => {
                    toColumn(column)
                    if (phone()) go({ sheet: 'house' })
                  }
                },
                L('Régler', 'Change')
              ),
          h(
            'button.link',
            { type: 'button', 'data-key': 'name-' + variant.id, onclick: () => name(true) },
            L('Renommer', 'Rename')
          ),
          cross(
            () => removeVariant(variant.id, L('Variante retirée : ', 'Variant removed: ') + column.name + '.'),
            'drop-' + variant.id,
            L('Retirer ', 'Remove ') + column.name
          )
        )
      : null
  )
}
const button = (kind: string, key: string, text: string, act: () => void) =>
  h('button.' + kind, { type: 'button', 'data-key': key, onclick: act }, text)
/** What is said of a house, or of offices. */
const either = (house: string, offices: string) => (isOffices(state.inputs) ? offices : house)
/** The end of a comparison: one of them is chosen. */
function choose(column: Column) {
  if (!column.changes.length || column.why) return null
  const id = column.variant?.id
  return [
    isOfExample()
      ? button('second', 'mine-' + column.place, L('En faire ma maison', 'Make it my house'), () => makeItMine(id))
      : button(
          'second',
          'adopt-' + column.place,
          either(L('Appliquer à la maison', 'Apply to the house'), L('Appliquer aux bureaux', 'Apply to the offices')),
          () => makeItTheHouse(chosenWords(column.name), id)
        )
  ]
}
const chosenWords = (name: string) =>
  either(
    L('La maison a maintenant : ', 'The house now has: '),
    L('Les bureaux ont maintenant : ', 'The offices now have: ')
  ) +
  name +
  '.'

// ---- Two in one
const Together = ({ columns }: { columns: Column[] }) => {
  const fit = columns.filter(({ variant, why, changes }) => variant && !why && changes.length),
    [first, takeFirst] = useState<number>(),
    [second, takeSecond] = useState<number>()
  if (fit.length < 2 || isFull()) return null
  const a = fit.find(({ place }) => place === first) ?? fit[0],
    b = fit.find(({ place }) => place === second && place !== a.place) ?? fit.find(item => item !== a)!,
    house = houseItself(),
    { why } = together(house, a.variant as Variant, b.variant as Variant),
    both = clash(house.inputs, a.inputs, b.inputs),
    pick = (key: string, now: Column, take: (id: number) => void, label: string) =>
      h(
        'select',
        {
          'data-key': key,
          'aria-label': label,
          onchange: event => take(Number((event.target as unknown as HTMLSelectElement).value))
        },
        fit.map(({ place, name }) =>
          h(
            'option',
            { value: String(place), selected: place === now.place, disabled: key === 'join-b' && place === a.place },
            name
          )
        )
      )
  return h(
    'section.together',
    h('h3', L('Les deux ensemble ?', 'Both together?')),
    h(
      'p',
      L(
        'Deux gains ne s’ajoutent pas toujours. Une autre variante, avec les changements des deux, le dit.',
        'Two gains do not always add up. Another variant, with the changes of both, tells.'
      )
    ),
    h(
      'div.joining',
      fit.length > 2
        ? [
            pick('join-a', a, takeFirst, L('La première', 'The first one')),
            ' + ',
            pick('join-b', b, takeSecond, L('La seconde', 'The second one'))
          ]
        : h('span', h('b', a.name), ' + ', h('b', b.name)),
      h(
        'button.second',
        {
          type: 'button',
          'data-key': 'join',
          disabled: Boolean(why),
          onclick: () => joinVariants(a.variant as Variant, b.variant as Variant)
        },
        L('Les réunir', 'Put them together')
      )
    ),
    why
      ? h('p.note', L('Impossible ensemble : ', 'Not possible together: ') + why)
      : both.length
        ? h(
            'p.note',
            L('Les deux changent ', 'Both change ') +
              both.map(({ label }) => label.toLowerCase()).join(', ') +
              L(' : ce sera comme dans « ', ': it will be as in “') +
              b.name +
              L(' ».', '”.')
          )
        : null
  )
}

// ---- The whole
const rowOf = (columns: Column[], { key, label, cells, class: kind = '' }: Row) => {
  const values = columns.map((column, i) =>
    h('td', { key: String(column.place), class: column.here ? 'here' : '' }, cells[i])
  )
  // A phone has no room for a column of names: each stands over its row.
  return phone()
    ? [
        h(
          'tr.rowName',
          { key: key + '-name', class: kind },
          h('th', { colspan: columns.length, scope: 'colgroup' }, h('span', label))
        ),
        h('tr', { key, class: kind }, values)
      ]
    : [h('tr', { key, class: kind }, h('th', { scope: 'row' }, label), values)]
}
/** The names of the columns come back over every group: the head of the table is out of sight by then. */
function group(columns: Column[], key: string, title: string, unit: string, rows: Row[]) {
  if (!rows.length) return null
  const name = h('span', h('b', title), unit ? h('small', ' ' + unit) : null),
    again = columns.map(column =>
      h('td', { key: String(column.place), class: column.here ? 'here' : '', 'aria-hidden': 'true' }, column.name)
    )
  return h(
    'tbody',
    { key, class: 'group-' + key },
    phone()
      ? [
          h('tr.groupName', { key: 'title' }, h('th', { colspan: columns.length, scope: 'rowgroup' }, name)),
          h('tr.columnNames', { key: 'again' }, again)
        ]
      : h('tr.groupName.columnNames', h('th', { scope: 'rowgroup' }, name), again),
    rows.flatMap(row => rowOf(columns, row))
  )
}
/** One element that stays, made when it is first asked for: the tests read this file without a page. */
let table: HTMLElement | undefined
/** The year of the house and those of its variants, in the place of the picture. */
export function renderComparison(root: HTMLElement, top: HTMLElement) {
  table ??= Object.assign(document.createElement('section'), { className: 'comparison' })
  const columns = columnsNow(),
    rough = isRough(columns),
    drawings = looksDiffer(columns),
    conclusion = concluded(columns),
    all = columns.map(known),
    joint = all.every(item => !item || isJoint(item)),
    judged: Judged[] = ['bbio', 'dh', 'cep', ...(joint ? [] : (['cepNr'] as const))],
    corner = phone() ? null : h('td.corner'),
    left = columns.filter(({ why }) => why)
  show(
    table,
    h(
      'header',
      h(
        'h2#comparison',
        { tabindex: -1 },
        either(
          L('La maison et ses variantes', 'The house and its variants'),
          L('Les bureaux et leurs variantes', 'The offices and their variants')
        )
      ),
      h(
        'div.conclusion',
        { role: 'status' },
        conclusion
          ? words(conclusion)
          : comparable(columns).length < 2
            ? h(
                'p',
                either(
                  L(
                    'Essayez un changement : il se comparera ici à la maison.',
                    'Try a change: it will be compared with the house here.'
                  ),
                  L(
                    'Essayez un changement : il se comparera ici aux bureaux.',
                    'Try a change: it will be compared with the offices here.'
                  )
                )
              )
            : h('p', L('Les années se calculent…', 'The years are being calculated…'))
      )
    ),
    phone() || columns.length < 2
      ? null
      : h(
          'p.setHere',
          L(
            'Les réglages à gauche changent la colonne en couleur : ',
            'The settings on the left change the coloured column: '
          ),
          h('b', columns.find(column => column.here)!.name),
          '.'
        ),
    h(
      'div.scroll',
      { style: { '--columns': columns.length } },
      h(
        'table',
        h(
          'thead',
          h(
            'tr',
            corner,
            columns.map(column =>
              h(
                'th',
                { key: String(column.place), scope: 'col', class: column.here ? 'here' : '' },
                part(Head, { key: String(column.place), column, drawings }),
                column.why ? h('small.why', column.why) : null
              )
            )
          )
        ),
        h(
          'tbody',
          judged.flatMap(key => {
            const row = results(columns, key, rough, joint)
            return row ? rowOf(columns, row) : []
          })
        ),
        group(columns, 'changes', L('Ce qui change', 'What changes'), '', differences(columns)),
        makeUps(columns).map(({ key, title, unit, rows }) => group(columns, key, title, unit, rows)),
        h(
          'tfoot',
          h(
            'tr',
            corner,
            columns.map(column =>
              h('td', { key: String(column.place), class: column.here ? 'here' : '' }, choose(column))
            )
          )
        )
      )
    ),
    left.length
      ? h(
          'p.note',
          L(
            'Une variante ne va plus avec la maison depuis que celle-ci a changé. Retirez-la, ou changez la maison.',
            'A variant no longer goes with the house since that was changed. Remove it, or change the house.'
          )
        )
      : null,
    h(
      'p.note',
      rough
        ? L(
            'Les chiffres d’une maison décrite sont une estimation : les écarts entre colonnes sont plus sûrs que chaque valeur. ',
            'The figures of a described house are an estimate: the differences between columns are safer than each value. '
          )
        : null,
      L(
        'Les kWh sont ceux de l’usage que suppose la méthode, pas d’une facture. Un écart de moins de 2 % est dit à peu près pareil.',
        'The kWh are those of the use that the method assumes, not of a bill. A difference of less than 2% is called about the same.'
      )
    ),
    part(Together, { columns }),
    isFull()
      ? null
      : h(
          'p.withNote',
          button('second', 'compare-new', L('Ajouter une variante', 'Add a variant'), newVariant),
          h(
            'small',
            either(
              L(
                'à partir de la maison, puis réglez-la dans la liste',
                'starting from the house, then set it in the list'
              ),
              L(
                'à partir des bureaux, puis réglez-la dans la liste',
                'starting from the offices, then set it in the list'
              )
            )
          )
        )
  )
  if (table.parentElement === root) root.firstElementChild!.replaceWith(top)
  else root.replaceChildren(top, table)
}
