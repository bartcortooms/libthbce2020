// Small DOM helpers shared by every view. They also take the descriptions of live.ts, which the left column is made of.
import { isValid, made } from './live.ts'
import type { VNode } from 'preact'

const svgNamespace = 'http://www.w3.org/2000/svg'

declare global {
  /** The DOM writes a number as text by itself. */
  interface Element {
    setAttribute(name: string, value: string | number): void
  }
}

/** What can stand inside an element. Nothing, `false` and `null` leave no trace, so a condition can stand in the list. */
export type Child = Node | VNode | string | number | boolean | null | undefined | readonly Child[]
type Leaf = Exclude<Child, readonly Child[]>
/** An event on a field, which is read through `event.target`. */
type FieldEvent<Kind extends Event = Event> = Kind & { target: HTMLInputElement }
/** Properties and attributes of an element. `on…` adds a listener, `style` sets single properties. */
export interface Attrs {
  class?: string | undefined
  style?: Record<string, string | number> | string
  html?: string
  onclick?: (event: MouseEvent) => unknown
  onpointermove?: (event: PointerEvent) => unknown
  onpointerleave?: (event: PointerEvent) => unknown
  onkeydown?: (event: KeyboardEvent) => unknown
  oninput?: (event: FieldEvent) => unknown
  onchange?: (event: FieldEvent) => unknown
  onsubmit?: (event: SubmitEvent) => unknown
  ondragover?: (event: DragEvent) => unknown
  ondragleave?: (event: DragEvent) => unknown
  ondrop?: (event: DragEvent) => unknown
  [name: string]: unknown
}
/** The attributes of an element, or its first child when it has none. */
type First = Attrs | Child
/** The name of the tag in 'input#id.class'. */
type TagIn<Spec extends string> = Spec extends `${infer Tag}.${string}`
  ? TagIn<Tag>
  : Spec extends `${infer Tag}#${string}`
    ? Tag
    : Spec
type Made<Spec extends string> =
  TagIn<Spec> extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[TagIn<Spec>] : HTMLElement

function assign<Kind extends HTMLElement | SVGElement>(
  element: Kind,
  attrs: First,
  children: readonly Child[],
  svg: boolean
): Kind {
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null || value === false) continue
    // A class attribute adds to the classes in the tag: h('button.row', { class: chosen ? 'on' : '' }).
    if (key === 'class') {
      if (value)
        element.setAttribute('class', [element.getAttribute('class'), value as string].filter(Boolean).join(' '))
    } else if (key === 'style' && typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) element.style.setProperty(name, item as string)
    } else if (key === 'html') element.innerHTML = value
    else if (key.startsWith('on')) element.addEventListener(key.slice(2), value)
    else if (!svg && key in element && key !== 'list' && key !== 'form')
      (element as unknown as Record<string, unknown>)[key] = value
    else element.setAttribute(key, value === true ? '' : (value as string))
  }
  for (const child of (children as unknown[]).flat(Infinity) as Leaf[]) {
    if (child === undefined || child === null || child === false) continue
    if (isValid(child)) element.append(...made(child))
    else element.append(child instanceof Node ? child : String(child))
  }
  return element
}

/** h('div.card', { title }, child, 'text') */
export function h<Spec extends string>(spec: Spec, attrs?: First, ...children: Child[]): Made<Spec> {
  if (attrs instanceof Node || typeof attrs === 'string' || typeof attrs === 'number' || Array.isArray(attrs)) {
    children.unshift(attrs)
    attrs = undefined
  }
  const [tag, ...classes] = spec.split('.')
  const [name, id] = tag.split('#')
  const element = document.createElement(name || 'div')
  if (id) element.id = id
  if (classes.length) element.className = classes.join(' ')
  return assign(element, attrs, children, false) as Made<Spec>
}

export function s(spec: string, attrs?: First, ...children: Child[]): SVGElement {
  if (attrs instanceof Node || typeof attrs === 'string' || typeof attrs === 'number' || Array.isArray(attrs)) {
    children.unshift(attrs)
    attrs = undefined
  }
  const [tag, ...classes] = spec.split('.')
  const element = document.createElementNS(svgNamespace, tag)
  if (classes.length) element.setAttribute('class', classes.join(' '))
  return assign(element, attrs, children, true)
}

/** A part of the page by its id. Those of studio.html are always there; what a picture draws may not be. */
export const el = (id: string) => document.getElementById(id) as HTMLElement
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** A sentence around the name of a file, which takes the place of {}. */
export function named(text: string, name: string) {
  const [before, after] = text.split('{}')
  return [before, h('b.fileName', name), after]
}

/** Hands a file to the reader: an object as JSON, or text of the given type. */
export function download(name: string, value: unknown, type = 'application/json') {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(
    new Blob([typeof value === 'string' ? value : JSON.stringify(value, null, 2)], { type })
  )
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

/** One floating tooltip for all charts. Content is a node or plain text. */
let tip: HTMLElement | undefined
export function tooltip(event?: MouseEvent, content?: Node | string) {
  if (!tip) {
    tip = h('div.tip', { role: 'status' })
    document.body.append(tip)
  }
  if (content === undefined || content === null) {
    tip.hidden = true
    return
  }
  tip.hidden = false
  tip.replaceChildren(content)
  const { innerWidth, innerHeight } = window
  const box = tip.getBoundingClientRect()
  let x = event!.clientX + 14,
    y = event!.clientY + 14
  if (x + box.width > innerWidth - 8) x = event!.clientX - box.width - 14
  if (y + box.height > innerHeight - 8) y = event!.clientY - box.height - 14
  tip.style.left = Math.max(8, x) + 'px'
  tip.style.top = Math.max(8, y) + 'px'
}

const focusKey = (node: HTMLElement) =>
  node.id ||
  node.dataset?.key ||
  (node.dataset?.id
    ? 'part ' + node.dataset.id
    : node.localName + ' ' + (node.getAttribute('aria-label') ?? node.textContent))
/**
 * Replace the children of a node, skipping absent ones. A keyboard user keeps their place: the control that had the
 * focus is found again in the new content by its id, its key or its words.
 */
export function fill(node: Element, ...kids: Child[]) {
  const active = document.activeElement as HTMLElement,
    held = active !== node && node.contains(active) ? focusKey(active) : undefined
  node.replaceChildren(
    ...((kids as unknown[]).flat(Infinity) as (Node | string)[])
      .filter(kid => kid !== null && kid !== undefined && (kid as Leaf) !== false)
      .flatMap(kid => (isValid(kid) ? made(kid) : [kid]))
  )
  if (held !== undefined)
    [...node.querySelectorAll<HTMLElement>('button, input, select, summary, a, textarea, [tabindex]')]
      .find(item => focusKey(item) === held)
      ?.focus({ preventScroll: true })
}
