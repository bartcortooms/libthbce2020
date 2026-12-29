// The declaration of a house: everything the calculation knows about it, as text to read, change, copy or save. The same
// sheet takes a text that was written elsewhere.
import { buildingWords } from './offices.ts'
import { download } from './dom.ts'
import { useRef, useState } from 'preact/hooks'
import { h } from './live.ts'
import type { Child } from './dom.ts'
import { L } from './i18n.ts'
import { adopt, onScreen } from './house-list.ts'
import { state, change, go } from './store.ts'
import { declare, defaults } from './model.ts'
import { fileNameOf } from './houses.ts'
import { plain } from './messages.ts'
import { openText } from './open.ts'
import { handed } from './save.ts'
import { isDeclaration } from './house-kind.ts'

/** A text to work on. What was typed in it stays while the page is drawn again. */
function useText(start: string, label: string) {
  const [text, write] = useState(start),
    ref = useRef<HTMLTextAreaElement>(null)
  const area = h('textarea.code', {
    ref,
    rows: 18,
    spellcheck: false,
    value: text,
    'aria-label': label,
    oninput: event => write(event.target.value)
  })
  return { text, write, area, field: () => ref.current! }
}

/** The declaration of the house on screen. */
export function jsonSheet() {
  const [start] = useState(() =>
      isDeclaration(state.inputs) ? state.inputs.json : JSON.stringify(declare(state.inputs), null, 2)
    ),
    { text, area, field } = useText(start, L('Déclaration modifiable', 'Editable declaration')),
    home = buildingWords(state.inputs),
    [fault, blame] = useState(''),
    [answer, tell] = useState<Child>(null)
  const use = () => {
    const next = { example: 'custom' as const, json: text }
    if (text !== start) {
      try {
        declare({ ...state.inputs, ...next })
      } catch (error) {
        return blame(
          error instanceof SyntaxError
            ? L('Ce texte n’est pas du JSON valide : ', 'This text is not valid JSON: ') + error.message
            : plain((error as Error).message, false, home)
        )
      }
      // The example stays what it is: a text written from it is a house of the visitor.
      if (state.house) change(next)
      else
        adopt({
          origin: 'declaration',
          name: L('Ma déclaration', 'My declaration'),
          content: text,
          inputs: { ...state.inputs, ...next },
          files: state.files,
          start: { inputs: state.inputs, files: state.files }
        })
    }
    go({ sheet: '' })
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      tell(h('p.kept', L('Texte copié.', 'Text copied.')))
    } catch {
      field().select()
      tell(
        h(
          'p',
          L(
            'Votre navigateur n’a pas copié le texte. Il est sélectionné : copiez-le.',
            'Your browser did not copy the text. It is selected: copy it.'
          )
        )
      )
    }
  }
  const keep = () => {
    const name = fileNameOf({ ...onScreen(), inputs: state.inputs }) + L('-declaration', '-declaration') + '.json'
    download(name, text)
    tell(handed(name))
  }
  return [
    h(
      'p',
      L(
        `Voici tout ce que le calcul sait de ${home.this}, avec la source de chaque valeur. Si vous modifiez ce texte, ${home.the} d’avant reste ${home.e ? 'celle' : 'celui'} ${home.e ? 'à laquelle' : 'auquel'} on compare.`,
        `This is everything the calculation knows about ${home.this}, with the source of each value. If you change this text, ${home.previous} stays the one to compare with.`
      )
    ),
    area,
    h('p.bad', { role: 'alert' }, fault),
    h(
      'div.sheetActions',
      h('button.primary', { type: 'button', onclick: use }, L(`Calculer ${home.this}`, `Calculate ${home.this}`)),
      h('button.second', { type: 'button', onclick: copy }, L('Copier', 'Copy')),
      h('button.second', { type: 'button', onclick: keep }, L('Enregistrer', 'Save'))
    ),
    isDeclaration(state.inputs)
      ? null
      : h(
          'p.note',
          L(
            'Ce fichier est fait pour le calcul. Pour retrouver ici une maison à modifier, prenez « Enregistrer » en haut de la page.',
            'This file is made for the calculation. To come back here to a house you can change, use “Save” at the top of the page.'
          )
        ),
    h('div', { role: 'status' }, answer)
  ]
}

/** A text from elsewhere becomes one more open house. */
export function pasteSheet() {
  const { text, write, area, field } = useText('', L('Texte de la déclaration', 'Text of the declaration')),
    [fault, blame] = useState('')
  const use = async () => {
    blame('')
    try {
      await openText(text)
    } catch (error) {
      // What was pasted is no file.
      blame((error as Error).message.replace(/^Ce fichier/, 'Ce texte').replace(/^This file/, 'This text'))
      field().focus()
    }
  }
  return [
    h(
      'p',
      L(
        'Collez une déclaration House, Drawing, Shell ou ShellDrawing, en JSON. Elle rejoint vos maisons.',
        'Paste a House, Drawing, Shell or ShellDrawing declaration, as JSON. It joins your houses.'
      )
    ),
    area,
    h('p.bad', { role: 'alert' }, fault),
    h(
      'div.sheetActions',
      h('button.primary', { type: 'button', onclick: use }, L('Ouvrir cette maison', 'Open this house')),
      h(
        'button.link',
        {
          type: 'button',
          onclick: () => {
            write(JSON.stringify(declare(defaults), null, 2))
            field().focus()
          }
        },
        L('Partir de la maison d’exemple', 'Start from the example house')
      )
    )
  ]
}
