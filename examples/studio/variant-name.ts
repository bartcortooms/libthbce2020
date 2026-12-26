// The box for the name of a variant, in the place of the old one: over the settings and in the table.
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { L } from './i18n.ts'
import { h } from './live.ts'
import { nameVariant } from './variant-acts.ts'

interface Named {
  id: number
  name: string
  given: string | undefined
  done: () => void
}
/** Enter or the button takes the name, Escape leaves it as it was. Without a name it is called after what it changes. */
export const Naming = ({ id, name, given, done }: Named) => {
  const box = useRef<HTMLInputElement>(null),
    [typed, type] = useState(name)
  // At once: a letter typed before the old name is selected would be replaced by the next one.
  useLayoutEffect(() => {
    box.current?.focus()
    box.current?.select()
  }, [])
  return h(
    'form.naming',
    {
      onsubmit: (event: Event) => {
        event.preventDefault()
        // The name that it had by itself follows what it changes. It is not made a given one by looking at it.
        if (typed !== (given ?? name)) nameVariant(id, typed)
        done()
      }
    },
    h('input#variant-name', {
      ref: box,
      type: 'text',
      maxlength: 60,
      autocomplete: 'off',
      'aria-label': L('Le nom de cette variante', 'The name of this variant'),
      value: typed,
      oninput: event => type(event.target.value),
      onkeydown: (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        done()
      }
    }),
    h('button.second', { type: 'submit', 'data-key': 'variant-named' }, 'OK')
  )
}
