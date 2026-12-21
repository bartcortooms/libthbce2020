// The pieces every chapter is made of: a heading, a figure against its ceiling, a margin note, a folded detail.
import { h, slim, clamp } from './dom.js'
import { L, n, signed, way, rich } from './i18n.js'
import { opened, goTo } from './sections.js'
import { indicators, figure } from './indicators.js'

/** A bar that ends at the value. The tick is the ceiling, the ring the value before the reader's changes. */
export function gauge({ value, maximum, before, above, low }) {
  const top = Math.max(value, maximum ?? 0, before ?? 0) * 1.12 || 1
  const at = amount => clamp(100 * amount / top, 0, 100) + '%'
  return h('div.gauge', { 'aria-hidden': 'true', 'data-tone': maximum === undefined ? 'plain' : above ? 'over' : 'good' },
    h('i', { style: { width: at(value) } }),
    low !== undefined && maximum !== undefined ? h('u', { style: { left: at(low) } }) : null,
    maximum !== undefined ? h('b', { style: { left: at(maximum) } }) : null,
    before !== undefined ? h('s', { style: { left: at(before) } }) : null)
}
export const gaugeOf = (item, before) => gauge({ value: item.value, maximum: item.maximum, above: item.over, before, low: item.key === 'dh' ? 350 : undefined })

/** The move of a figure, in green when it falls and red when it rises: for all of them less is better. */
export const move = (delta, digits, unit = '') => h('span.move', { 'data-way': way(delta, digits) },
  way(delta, digits) === 'same' ? L('inchangé', 'unchanged') : signed(delta, digits) + (unit ? ' ' + unit : ''))

/** The verdict on one figure in a few words. Never a claim of compliance: under or above a ceiling, no more. */
export function standing(item) {
  const { digits } = indicators()[item.key]
  if (item.maximum === undefined) return h('span', L('Sans plafond ici', 'No ceiling here'))
  const share = n(100 * item.value / item.maximum, 0)
  return h('span', h('b.state', { 'data-tone': item.above ? 'over' : 'good' }, item.above ? L('Au-dessus du plafond', 'Above the ceiling') : L('Sous le plafond', 'Under the ceiling')),
    L(' de ', ' of ') + n(item.maximum, digits) + L(` (${share} %)`, ` (${share}%)`),
    item.key === 'dh' && !item.above ? (item.value <= 350 ? L(', et sous le seuil de confort de 350', ', and under the comfort threshold of 350')
      : L(', mais au-dessus du seuil de confort de 350 : l’été reste chaud', ', but above the comfort threshold of 350: summer stays hot')) : null,
    item.nr ? [L('. Part non renouvelable (Cep,nr) : ', '. Non-renewable share (Cep,nr): '), n(item.nr.value, 1), ', ', h('b.state', { 'data-tone': item.nr.above ? 'over' : 'good' }, item.nr.above ? L('au-dessus de', 'above') : L('sous', 'under')),
      L(' son plafond de ', ' its ceiling of '), n(item.nr.maximum, 1)] : null)
}

/** The same verdict for the cell of a table: under or above, and the second energy ceiling when that one is exceeded. */
export function against(item) {
  if (item.maximum === undefined) return null
  const { digits } = indicators()[item.key]
  return h('small', { 'data-tone': item.over ? 'over' : 'good' }, item.above ? L('au-dessus de ', 'above ') : L('sous ', 'under '), n(item.maximum, digits), item.nr?.above && !item.above ? L(', mais Cep,nr au-dessus', ', but Cep,nr above') : '')
}

/** The values of one figure in two runs. */
export function pair(before, after, key) {
  const a = figure(before, key), b = figure(after, key)
  return a && b ? { before: a, after: b, delta: b.value - a.value } : undefined
}

/** The heading of a chapter. It takes the focus when the reader arrives from a link. */
export const heading = (mark, title) => h('h2', { tabindex: -1 }, mark ? h('small', mark) : null, title)

/** One row of the page: the text, and its notes in the margin. On a phone the notes follow the text, folded. */
export const row = (body, notes = []) => h('div.row', h('div.text', body), h('aside.margin', notes))

/** A margin note. It is open beside the text on a wide screen and folded to its title on a narrow one. */
export function note(title, ...body) {
  const narrow = slim()
  return h('details.note', { open: !narrow }, h('summary', { tabindex: narrow ? undefined : -1 }, title), h('div', body.map(part => typeof part === 'string' ? h('p', rich(part)) : part)))
}

const inside = build => [build()].flat(Infinity).filter(Boolean)

/** A detail kept folded until it is asked for. It is only built when open, and stays open across recalculations. */
export function fold(key, title, hint, build) {
  const body = h('div.foldBody')
  const root = h('details.fold', { 'data-fold': key, open: opened.has(key) }, h('summary', h('span', title), hint ? h('small', hint) : null), body)
  if (root.open) body.replaceChildren(...inside(build))
  root.addEventListener('toggle', () => {
    if (root.open) opened.add(key)
    else opened.delete(key)
    if (root.open && !body.childElementCount) body.replaceChildren(...inside(build))
  })
  return root
}

/**
 * A figure of a chapter that is open beside the contents on a wide screen, and folded to its title on a phone,
 * where the length of the page is what makes a reader give up. A choice made by the reader then holds.
 */
const seen = new Set()
export function plate(key, title, hint, build) {
  if (!seen.has(key)) { seen.add(key); if (!slim()) opened.add(key) }
  const root = fold(key, title, hint, build)
  root.classList.add('plate')
  return root
}

/** A link inside the document. */
export const jump = (id, text, detail) => h('button.link', { type: 'button', onclick: () => goTo(id, detail) }, text)

/** Why a figure has no value, in the page's language, with the library's own message one click away. */
export function missing(measure, shell) {
  const raw = shell ? '' : measure?.status === 'unsupported' ? measure.reasons.map(reason => reason.message).join(' ') : measure?.error?.message ?? ''
  const text = shell ? L('Une enveloppe seule n’a pas d’équipements : ce chiffre ne se calcule pas.', 'A shell has no equipment: this figure is not computed.')
    : measure?.status === 'unsupported' ? L('La bibliothèque ne sait pas calculer ce chiffre pour cette déclaration.', 'The library cannot compute this figure for this declaration.')
      : L('Ce chiffre n’a pas pu être calculé pour cette déclaration.', 'This figure could not be computed for this declaration.')
  return [h('p', text), raw ? h('details.fold', h('summary', L('Message de la bibliothèque (en anglais)', 'Message from the library')), h('div.foldBody', h('p.small', raw))) : null]
}
