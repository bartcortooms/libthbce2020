// A field whose answer can be refused, and which is drawn again while it is being filled in.
import { useState } from 'preact/hooks'
import { h, part } from './live.ts'
import type { Attrs } from './dom.ts'

/** Reads 8,40 or 8.4 or 8,40 m. */
export function typed(text: string) {
  const [digits] = text.replace(',', '.').match(/\d*\.?\d+/) ?? []
  return digits ? Number(digits) : undefined
}
interface Field {
  attrs: Attrs
  value: string | number
  take: (text: string, field: HTMLInputElement) => unknown
}
const Field = ({ attrs, value, take }: Field) => {
  const [typed, type] = useState<string>()
  return h('input', {
    ...attrs,
    value: typed ?? value,
    oninput: event => type(event.target.value),
    onchange: ({ target }) => {
      type(undefined)
      take(target.value, target)
    }
  })
}
/**
 * What is typed stays until the field is left, or Enter is pressed. Then it is taken or refused, and the field shows the
 * answer that stands.
 */
export const field = (id: string, attrs: Attrs, props: Omit<Field, 'attrs'>) =>
  part(Field, { key: id, attrs: { ...attrs, id }, ...props })
