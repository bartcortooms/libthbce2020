// How an account is written: a table whose last line is the figure, its legal reference under it, and rows to open.
import { h } from './dom.ts'
import { L, fixed, rich } from './i18n.ts'

export const unit = text => h('span.unit', '\u00a0' + text)
/** A colour of the picture, so that a row is found again there. */
export const swatch = colour => h('i.sw', { style: { background: `var(--${colour})` } })
/** The name of a row. On a phone the operation leaves its column and stands under the name. */
export const label = (text, { tone, note, op } = {}) => [
  tone ? swatch(tone) : null,
  text,
  op ? h('span.opS', op) : null,
  note ? h('small', note) : null
]

/** A cell is its content, or [content, class] where content is not a list of nodes. */
const cell = value =>
  Array.isArray(value) && typeof value[1] === 'string' && value.length === 2 && value[1].startsWith('.')
    ? [value[0], value[1].slice(1).replaceAll('.', ' ')]
    : [value, '']
export const row = (cells, cls = '') =>
  h(
    'tr',
    { class: cls },
    cells.map((item, i) => {
      const [content, kind] = cell(item)
      return h(i ? 'td' : 'th', i ? { class: kind } : { scope: 'row', class: kind }, content)
    })
  )
export function table(caption, head, rows, { source, cls = '' } = {}) {
  return h(
    'div',
    h(
      'table.account',
      { class: cls },
      caption ? h('caption', caption) : null,
      head
        ? h(
            'thead',
            h(
              'tr',
              head.map(item => {
                const [content, kind] = cell(item)
                return h('th', { scope: 'col', class: kind }, content)
              })
            )
          )
        : null,
      h('tbody', rows)
    ),
    source ? h('p.src', source) : null
  )
}
/** The closing line, and the quiet one that places a part of the year in the whole. */
export const totalRow = cells => row(cells, 'total')
export const quietRow = cells => row(cells, 'quiet')
/** What is left under a ceiling, or by how much it is exceeded: the word and the colour follow the verdict. */
export const roomRow = (left, over, digits, before = []) =>
  row(
    [
      over ? L('Dépassement', 'Over the ceiling') : L('Reste sous le plafond', 'Left under the ceiling'),
      ...before,
      [fixed(Math.abs(left), digits), '.res']
    ],
    over ? 'verdict bad' : 'verdict'
  )
export const rounded = () => L('Valeurs arrondies à l’affichage seulement.', 'Values are rounded for display only.')

// What the reader opened stays open from one hour, house or language to the next.
const opened = new Set()
/** A row to open. Its content is built when it is first seen. */
export function fold(id, title, hint, build) {
  const node = h(
      'details',
      { open: opened.has(id) },
      h('summary', { 'data-key': 'open-' + id }, h('b', title), hint ? h('span', hint) : null)
    ),
    show = () => {
      if (node.open && node.children.length === 1) node.append(h('div.body', build()))
    }
  node.addEventListener('toggle', () => {
    opened[node.open ? 'add' : 'delete'](id)
    show()
  })
  show()
  return node
}
/** A row of a table that opens onto the rows it is made of. */
export function parent(id, name, parts) {
  const button = h(
      'button',
      { type: 'button', 'data-key': 'part-' + id, 'aria-expanded': String(opened.has(id)) },
      name
    ),
    show = () =>
      parts.forEach(part => {
        part.hidden = !opened.has(id)
      })
  button.addEventListener('click', () => {
    opened[opened.has(id) ? 'delete' : 'add'](id)
    button.setAttribute('aria-expanded', String(opened.has(id)))
    show()
  })
  show()
  return button
}
export const scroll = (name, ...content) => h('div.scroll', { tabindex: 0, role: 'group', 'aria-label': name }, content)
export const lead = text => h('p.lead', rich(text))
export const loading = () => h('p.wait', L('Lecture du détail de cette heure…', 'Reading the detail of this hour…'))
/** The page of one view: its rule, its accounts side by side, its rows to open. `shape` sets the widths. */
export const page = (rule, shape, accounts, folds = []) => [
  lead(rule),
  h('div.accounts', { class: shape }, accounts),
  folds.some(Boolean) ? h('div.checks', folds) : null
]
