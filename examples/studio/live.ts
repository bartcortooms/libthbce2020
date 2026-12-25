// A part of the page that is described again on every change, and of which only what differs is touched. The rest stays
// the same element: it keeps the focus, its scroll, what was opened in it and what is being typed. Preact does this.
//
// All words and controls are made this way, and the pictures with dom.ts. `h` is written the same in both. What it makes
// here is a description: `show` puts it on the page, and each `h` takes what the other makes as a child.
import { createElement, Fragment, isValidElement, render } from 'preact'
import { useMemo } from 'preact/hooks'
import type { ComponentChildren, FunctionComponent, VNode } from 'preact'
import type { Attrs, Child } from './dom.ts'

const kinds = new Map<string, [tag: string, id: string | undefined, classes: string]>()
/** 'input#id.class' taken apart, once for each. */
function kindOf(spec: string) {
  let kind = kinds.get(spec)
  if (!kind) {
    const [start, ...classes] = spec.split('.'),
      [tag, id] = start.split('#')
    kinds.set(spec, (kind = [tag || 'div', id, classes.join(' ')]))
  }
  return kind
}
export const isValid = (item: unknown): item is VNode => isValidElement(item)
const isAttrs = (first: Attrs | Child): first is Attrs =>
  typeof first === 'object' && first !== null && !Array.isArray(first) && !(first instanceof Node) && !isValid(first)

/** An element that another part of the page made: it stands where it is put, without a box of its own. */
const Made: FunctionComponent<{ node: Node }> = ({ node }) =>
  createElement('span', {
    style: { display: 'contents' },
    ref: (box: HTMLElement | null) => {
      if (box && box.firstChild !== node) box.replaceChildren(node)
    }
  })
type Described = ComponentChildren
/** A picture that is drawn again only under another `name`: until then it stays, also under the hand that turns it. */
export const drawn = (name: string, draw: () => Node) => part(Drawn, { name, draw })
const Drawn = ({ name, draw }: { name: string; draw: () => Node }) => {
  const node = useMemo(draw, [name])
  return part(Made, { node })
}
export const described = (child: Child): Described =>
  Array.isArray(child)
    ? child.map(described)
    : child instanceof Node
      ? part(Made, { node: child })
      : (child as Described)

/** h('div.card', { title }, child, 'text'). What has a `data-key` or an id is found again by it, wherever it moves. */
export function h(spec: string, first?: Attrs | Child, ...children: Child[]): VNode {
  const [tag, id, classes] = kindOf(spec),
    given = isAttrs(first) ? first : undefined,
    { class: more, html, ...attrs } = given ?? {}
  if (!given) children.unshift(first as Child)
  const cls = [classes, more].filter(Boolean).join(' ')
  return createElement(
    tag as 'div',
    {
      key: attrs['data-key'] ?? id,
      ...attrs,
      ...(html !== undefined && { dangerouslySetInnerHTML: { __html: html } }),
      ...(id && { id }),
      ...(cls && { class: cls })
    } as object,
    ...children.map(described)
  )
}
/** A part with a memory of its own, such as what is being typed. Another `key` is another part. */
export const part = <Props extends object>(what: FunctionComponent<Props>, props: Props & { key?: string }) =>
  createElement(what, props) as VNode

/** A sentence around the name of a file, which takes the place of {}. */
export function named(text: string, name: string) {
  const [before, after] = text.split('{}')
  return [before, h('b.fileName', name), after]
}

const roots = new WeakSet<Element>()
/** Puts the description on the page, in the place of the last one. */
export function show(root: Element, ...children: Child[]) {
  roots.add(root)
  render(createElement(Fragment, null, ...children.map(described)), root)
}
/** For a part that failed: only its message is left, and it can be drawn again. */
export function instead(root: Element, message: Node) {
  if (roots.has(root)) show(root, message)
  else root.replaceChildren(message)
}
/** The elements of a description, for a part of the page that is not kept up to date by it. */
export function made(item: VNode): ChildNode[] {
  const box = document.createElement('div')
  render(item, box)
  return [...box.childNodes]
}
