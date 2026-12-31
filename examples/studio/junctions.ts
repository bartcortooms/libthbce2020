// The thermal bridges of a described house, one row for each kind of junction: where it is, its length, its ψ, what it
// loses and where the value comes from. The lengths follow the plan. A ψ can be typed, and is tried like any exact value.
import { useState } from 'preact/hooks'
import { measureJunctions, type MeasuredJunction, type ShapedHouse } from '../../dist/index.js'
import { field, typed } from './field.ts'
import { h, part } from './live.ts'
import { L, fixed, n, rich } from './i18n.ts'
import { declare } from './model.ts'
import { hasJoint, leastInsulation } from './own-junctions.ts'
import { resistanceOf } from './insulation.ts'
import { describedBy } from './own.ts'
import { psiRange, readPsi, writePsi, type Given } from './psi.ts'
import { junctionName } from './junction-names.ts'
import type { Inputs, Patch } from './types.ts'

/** The source of a value, short enough for its row. A value of our own says so, and so does one taken from another detail. */
function sourceWords({ source, psiValue, b }: MeasuredJunction) {
  const page = /Th-U 5\/5.*?p\. (\d+)/.exec(source)?.[1],
    from = source.includes('teaching value of our own')
      ? L('valeur à nous, sans source', 'our own value, without a source') +
        (source.includes('bare one has 0.77')
          ? L(
              ' : acrotère isolé. Sans isolant, 0,77 (Th-U 5/5, p. 59)',
              ': insulated parapet. A bare one has 0.77 (Th-U 5/5, p. 59)'
            )
          : '')
      : source.includes('chosen by the visitor') && !(page && psiValue === 0.75)
        ? L('votre valeur', 'your value')
        : page
          ? 'Th-U 5/5, p. ' + page
          : source.includes('Avis Technique')
            ? L('Avis Technique 3.1/16-886_V3, tableaux 1 et 2', 'Avis Technique 3.1/16-886_V3, tables 1 and 2')
            : '3CL-DPE 2021, §3.4.1'
  return [
    from,
    source.includes('eaves and gables') && L('égouts et pignons selon leur longueur', 'eaves and gables by length'),
    source.includes('middle of the two cases') && L('milieu de deux cas', 'middle of two cases'),
    source.includes('half for each house') && L('moitié pour chaque maison', 'half for each house'),
    source.includes('taken for') &&
      L('valeur d’un autre détail, notre choix ici', 'value of another detail, our own choice here'),
    b < 1 && L(`vers un local non chauffé : × ${n(b, 2)}`, `towards an unheated space: × ${n(b, 2)}`)
  ]
    .filter(Boolean)
    .join(', ')
}

const lost = ({ lengthM, psiValue, b }: MeasuredJunction) => lengthM * psiValue * b
const known = new WeakMap<Inputs, { rows: MeasuredJunction[]; total: number; ratio: number }>()
/** Every junction of a described house, their losses together in W/K, and those over its reference area. */
export function bridgesOf(inputs: Inputs) {
  const before = known.get(inputs)
  if (before) return before
  const rows = measureJunctions(declare(inputs) as ShapedHouse),
    total = rows.reduce((sum, row) => sum + lost(row), 0),
    made = { rows, total, ratio: total / describedBy(inputs).surfaces.habitableM2 }
  known.set(inputs, made)
  return made
}
export const totalWords = (inputs: Inputs) => fixed(bridgesOf(inputs).total, 1) + ' W/K'

/** The change of one ψ, or of none with `undefined`: the usual detail comes back. A heavy upper floor has its own setting. */
export function withPsi(inputs: Inputs, kind: MeasuredJunction['kind'], value: number | undefined): Patch {
  if (kind === 'intermediateFloor' && hasJoint(inputs)) return { joint: value ?? 0.26 }
  const given: Given = { ...readPsi(inputs.psi), [kind]: value }
  return { psi: writePsi(given) }
}
const rangeOf = (kind: MeasuredJunction['kind'], inputs: Inputs): [min: number, max: number, digits: number] =>
  kind === 'intermediateFloor' && hasJoint(inputs) ? [0.1, 1, 2] : [...psiRange, 3]

interface Field {
  row: MeasuredJunction
  range: ReturnType<typeof rangeOf>
  onTry: (value: number | undefined) => void
  blame: (words: string) => void
}
/** As short as it goes, to a thousandth: 0,26 and 0,054. */
const written = (psi: number) => n(psi, 3)
/** A ψ is tried when the field is left or with Enter. An empty field gives the usual value back. */
const psiField = ({ row, range: [min, max, digits], onTry, blame }: Field) =>
  field(
    'psi-' + row.kind,
    {
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      'aria-label': 'ψ, ' + junctionName(row.kind),
      onkeydown: (event: KeyboardEvent) => {
        if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
      }
    },
    {
      value: written(row.psiValue),
      take(text) {
        // The reader of numbers knows no sign, and a ψ below zero is not one above it.
        const given = /[-−]/.test(text) ? NaN : typed(text),
          number = given === undefined ? NaN : +given.toFixed(digits)
        blame('')
        if (!text.trim()) return onTry(undefined)
        if (number === +row.psiValue.toFixed(3)) return
        if (number >= min && number <= max) return onTry(number)
        blame(L(`ψ va ici de ${n(min, 1)} à ${n(max, 1)}.`, `ψ goes from ${n(min, 1)} to ${n(max, 1)} here.`))
      }
    }
  )
/** What the regulation asks, both ways: most people meet the ratio without the other one. */
const limitWords = () =>
  L(
    'L’article 22 de l’arrêté du 4 août 2021 demande l’un ou l’autre : plus de 15 °C en hiver sur toutes les faces intérieures, ou un ratio ψ d’au plus 0,33 avec un ψ moyen d’au plus 0,6 au bord des planchers d’étage.',
    'Article 22 of the order of 4 August 2021 asks for one or the other: more than 15 °C in winter on every inside face, or a ratio ψ of at most 0.33 with a mean ψ of at most 0.6 at the edges of upper floors.'
  )
/** The tables start at an insulation that some houses do not have. */
const poorWords = ({ wall, slab }: Inputs) =>
  resistanceOf('wall', wall) < 2 || (slab >= leastInsulation && slab < 1.4)
    ? L(
        'Ses tableaux supposent un isolant d’au moins R = 2 dans les murs et 1,4 sous le sol. Ici il y en a moins : leurs valeurs sont donc moins sûres. ',
        'Its tables suppose an insulation of at least R = 2 in the walls and 1.4 under the ground floor. Here there is less, so their values are less certain. '
      )
    : ''
const Rows = ({ inputs, onTry }: { inputs: Inputs; onTry: (patch: Patch) => void }) => {
  const { rows, total, ratio } = bridgesOf(inputs),
    [fault, blame] = useState('')
  return [
    h(
      'table.junctions',
      h(
        'thead',
        h(
          'tr',
          h('th', { scope: 'col' }, L('Jonction', 'Junction')),
          h('th', { scope: 'col' }, 'm'),
          h('th', { scope: 'col' }, rich('[[psi|ψ]]')),
          h('th', { scope: 'col' }, 'W/K')
        )
      ),
      h(
        'tbody',
        rows.map(row =>
          h(
            'tr',
            { key: row.kind },
            h('th', { scope: 'row' }, junctionName(row.kind), h('small', sourceWords(row))),
            h('td', fixed(row.lengthM, 1)),
            h(
              'td',
              psiField({
                row,
                range: rangeOf(row.kind, inputs),
                blame,
                onTry: value => onTry(withPsi(inputs, row.kind, value))
              })
            ),
            h('td', fixed(lost(row), 1))
          )
        )
      ),
      h(
        'tfoot',
        h('tr', h('th', { scope: 'row', colspan: 3 }, 'Total'), h('td', h('b', fixed(total, 1)))),
        h(
          'tr',
          h(
            'th',
            { scope: 'row', colspan: 3 },
            'Ratio ψ',
            h(
              'small',
              L(
                `le total sur ${n(total / ratio, 0)} m² habitables, en W/(m²·K)`,
                `the total over ${n(total / ratio, 0)} m² of living area, in W/(m²·K)`
              )
            )
          ),
          h('td', h('b', fixed(ratio, 2)))
        )
      )
    ),
    h('p.bad', { role: 'alert' }, fault),
    inputs.psi
      ? h(
          'button.link',
          { type: 'button', 'data-key': 'usual-psi', onclick: () => onTry({ psi: '' }) },
          L('Reprendre les valeurs courantes', 'Take the usual values again')
        )
      : null,
    h(
      'small',
      L(
        'ψ est en W/(m·K). Les longueurs suivent le plan. Le bord des fenêtres compte avec les murs. ',
        'ψ is in W/(m·K). The lengths follow the plan. The edges of the windows count with the walls. '
      ) +
        L('Th-U 5/5 : édition de 2001, copie non officielle. ', 'Th-U 5/5: edition of 2001, unofficial copy. ') +
        poorWords(inputs) +
        limitWords()
    )
  ]
}
/** The rows under the exact values of the setting. */
export const junctionRows = (inputs: Inputs, onTry: (patch: Patch) => void) =>
  h('div.exact', h('h3', L('Valeur exacte', 'Exact value')), part(Rows, { inputs, onTry }))
