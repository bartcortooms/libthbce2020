// The declaration of a house: everything the calculation knows about it, as text to read, change, copy or save. The same
// sheet takes a text that was written elsewhere.
import { h, download } from './dom.ts'
import { L } from './i18n.ts'
import { state, adopt, change, go, onScreen } from './store.ts'
import { declare, defaults } from './model.ts'
import { fileNameOf } from './houses.ts'
import { plain } from './messages.ts'
import { openText } from './open.ts'
import { handed } from './save.ts'
import type { Opened } from './sheets.ts'

const areaOf = (value: string, label: string) =>
  h('textarea.code', { rows: 18, spellcheck: false, value, 'aria-label': label })

/** The declaration of the house on screen. */
export function jsonSheet(): Opened {
  const text = state.inputs.example === 'custom' ? state.inputs.json : JSON.stringify(declare(state.inputs), null, 2),
    area = areaOf(text, L('Déclaration modifiable', 'Editable declaration')),
    fault = h('p.bad', { role: 'alert' }),
    answer = h('div', { role: 'status' })
  const use = () => {
    const next = { example: 'custom' as const, json: area.value }
    if (area.value !== text) {
      try {
        declare({ ...state.inputs, ...next })
      } catch (error) {
        fault.textContent =
          error instanceof SyntaxError
            ? L('Ce texte n’est pas du JSON valide : ', 'This text is not valid JSON: ') + error.message
            : plain((error as Error).message)
        return
      }
      // The example stays what it is: a text written from it is a house of the visitor.
      if (state.house) change(next)
      else
        adopt({
          origin: 'declaration',
          name: L('Ma déclaration', 'My declaration'),
          content: area.value,
          inputs: { ...state.inputs, ...next },
          files: state.files,
          from: { inputs: state.inputs, files: state.files }
        })
    }
    go({ sheet: '' })
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(area.value)
      answer.replaceChildren(h('p.kept', L('Texte copié.', 'Text copied.')))
    } catch {
      area.select()
      answer.replaceChildren(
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
    download(name, area.value)
    answer.replaceChildren(handed(name))
  }
  return {
    body: [
      h(
        'p',
        L(
          'Voici tout ce que le calcul sait de cette maison, avec la source de chaque valeur. Si vous modifiez ce texte, la maison d’avant reste celle à laquelle on compare.',
          'This is everything the calculation knows about this house, with the source of each value. If you change this text, the previous house stays the one to compare with.'
        )
      ),
      area,
      fault,
      h(
        'div.sheetActions',
        h('button.primary', { type: 'button', onclick: use }, L('Calculer cette maison', 'Calculate this house')),
        h('button.second', { type: 'button', onclick: copy }, L('Copier', 'Copy')),
        h('button.second', { type: 'button', onclick: keep }, L('Enregistrer', 'Save'))
      ),
      answer
    ]
  }
}

/** A text from elsewhere becomes one more open house. */
export function pasteSheet(): Opened {
  const area = areaOf('', L('Texte de la déclaration', 'Text of the declaration')),
    fault = h('p.bad', { role: 'alert' })
  const use = async () => {
    fault.textContent = ''
    try {
      await openText(area.value)
    } catch (error) {
      // What was pasted is no file.
      fault.textContent = (error as Error).message.replace(/^Ce fichier/, 'Ce texte').replace(/^This file/, 'This text')
      area.focus()
    }
  }
  return {
    body: [
      h(
        'p',
        L(
          'Collez une déclaration House, Drawing, Shell ou ShellDrawing, en JSON. Elle prend la place de votre maison.',
          'Paste a House, Drawing, Shell or ShellDrawing declaration, as JSON. It takes the place of your house.'
        )
      ),
      area,
      fault,
      h(
        'div.sheetActions',
        h('button.primary', { type: 'button', onclick: use }, L('Ouvrir cette maison', 'Open this house')),
        h(
          'button.link',
          {
            type: 'button',
            onclick: () => {
              area.value = JSON.stringify(declare(defaults), null, 2)
              area.focus()
            }
          },
          L('Partir de la maison d’exemple', 'Start from the example house')
        )
      )
    ]
  }
}
