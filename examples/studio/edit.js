// Changing one line of the house: the choices with their real values, then what to do with the one picked.
import { h, fill } from './dom.js'
import { L, n, rich } from './i18n.js'
import { state, addColumn, changeColumn, full, houses } from './store.js'
import { sameHouse } from './model.js'
import { settingOf, maxOf, columnName, withGlass } from './settings.js'
import { define } from './glossary.js'

export function settingPanel(id, item) {
  const setting = settingOf(id), { inputs } = item, custom = inputs.example === 'custom'
  const root = h('div.edit')
  let draft = {}
  const base = state.base

  const draw = () => {
    const next = { ...inputs, ...draft }
    const changed = Object.keys(draft).length > 0 && !sameHouse(next, inputs)
    const twin = changed && houses().find(other => sameHouse(other.inputs, next))
    const options = setting.applies(inputs) ? setting.options(next) : []
    const ranges = custom || !setting.applies(inputs) ? [] : (setting.exact ?? []).filter(range => !range.applies || range.applies(next))
    const now = setting.applies(inputs) ? setting.read(inputs) : undefined
    const picked = changed && setting.read(next)
    const entry = setting.term && define(setting.term)

    const slider = range => {
      const output = h('output', n(next[range.key], range.digits) + ' ' + range.unit)
      return h('label.exact', h('span', range.label), output, h('input', { type: 'range', min: range.min, max: maxOf(range, next), step: range.step, value: next[range.key], 'data-key': 'range|' + range.key,
        oninput: event => { output.textContent = n(event.target.valueAsNumber, range.digits) + ' ' + range.unit },
        onchange: event => { draft = { ...draft, ...(range.key === 'glass' ? withGlass(inputs, event.target.valueAsNumber) : { [range.key]: event.target.valueAsNumber }) }; draw() } }))
    }
    const verbs = changed && !twin ? h('div.commit',
      h('p', L('Votre choix : ', 'Your choice: '), h('b', picked.text), picked.real ? ' · ' + picked.real : ''),
      h('button.primary', { type: 'button', disabled: full(), onclick: () => addColumn(next, { files: item.files }) }, L('Ajouter une colonne avec ce choix', 'Add a column with this choice')),
      h('button.ghost', { type: 'button', onclick: () => changeColumn(item, draft, setting.label + L(' : colonne modifiée.', ': column changed.')) },
        item === base ? L('Changer cette maison elle-même', 'Change this house itself') : L('Changer cette colonne elle-même', 'Change this column itself')),
      full() ? h('p.ui', L('La feuille est pleine : retirez une colonne pour en ajouter une.', 'The sheet is full: remove a column to add one.')) : null)
      : twin ? h('p.commit', L('Ce choix est déjà dans la feuille : ', 'This choice is already in the sheet: ') + columnName(twin.inputs, twin === base ? undefined : base.inputs) + '.') : null
    const active = root.contains(document.activeElement) ? document.activeElement.dataset.key : undefined

    fill(root,
      h('h2', setting.label),
      now ? h('p.now', L('Actuellement dans cette colonne : ', 'Now in this column: '), h('b', now.text), now.real ? ' · ' + now.real : '') : h('p', L('Cette ligne ne concerne pas cette maison.', 'This line does not apply to this house.')),
      entry ? h('p.about', entry.body) : null,
      options.length ? h('div.options', { role: 'group', 'aria-label': setting.label, 'data-many': String(options.length > 8) }, options.map((option, i) =>
        h('button', { type: 'button', 'data-key': 'option|' + i, 'aria-pressed': String(option.on), onclick: () => { draft = option.change; draw() } }, h('strong', option.name), option.real ? h('small', option.real) : null))) : null,
      !options.length && !ranges.length && setting.fixed ? h('p', setting.fixed(inputs)) : null,
      ranges.length ? h('fieldset.ranges', h('legend', L('Valeur exacte', 'Exact value')), ranges.map(slider)) : null,
      id === 'glass' && next.protectedU !== inputs.protectedU ? h('p.ui', L('Le volet reste le même : fenêtre et volet fermé passent de ', 'The shutter stays the same: window with shutter closed goes from ') + n(inputs.protectedU, 2) + L(' à ', ' to ') + n(next.protectedU, 2) + ' W/(m²·K).') : null,
      id === 'width' ? h('p.ui', L('La surface intérieure reste de 80 m² : la profondeur suit la largeur.', 'The interior area stays at 80 m²: the depth follows the width.')) : null,
      id === 'filing' && setting.applies(inputs) ? h('label.field', L('Date de dépôt du permis', 'Permit filing date'), h('input', { type: 'date', min: '2022-01-01', value: next.filing, 'data-key': 'date',
        onchange: event => { draft = { filing: event.target.value }; draw() } })) : null,
      id === 'future' ? h('p.ui', rich(L('Les plafonds restent ceux d’aujourd’hui : un climat futur montre la sensibilité de la maison. ', 'The ceilings stay today’s: a future climate shows how sensitive the house is. '))) : null,
      verbs)
    if (active) [...root.querySelectorAll('[data-key]')].find(node => node.dataset.key === active)?.focus({ preventScroll: true })
  }
  draw()
  return root
}
