// Small DOM helpers shared by every view. No framework: the page stays a single offline file.
const svgNamespace = 'http://www.w3.org/2000/svg'

function assign(element, attrs, children, svg) {
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null || value === false) continue
    // A class attribute adds to the classes in the tag: h('button.row', { class: chosen ? 'on' : '' }).
    if (key === 'class') {
      if (value) element.setAttribute('class', [element.getAttribute('class'), value].filter(Boolean).join(' '))
    } else if (key === 'style' && typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) element.style.setProperty(name, item)
    } else if (key === 'html') element.innerHTML = value
    else if (key.startsWith('on')) element.addEventListener(key.slice(2), value)
    else if (!svg && key in element && key !== 'list' && key !== 'form') element[key] = value
    else element.setAttribute(key, value === true ? '' : value)
  }
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue
    element.append(child instanceof Node ? child : String(child))
  }
  return element
}

/** h('div.card', { title }, child, 'text') */
export function h(spec, attrs, ...children) {
  if (attrs instanceof Node || typeof attrs === 'string' || typeof attrs === 'number' || Array.isArray(attrs)) {
    children.unshift(attrs)
    attrs = undefined
  }
  const [tag, ...classes] = spec.split('.')
  const [name, id] = tag.split('#')
  const element = document.createElement(name || 'div')
  if (id) element.id = id
  if (classes.length) element.className = classes.join(' ')
  return assign(element, attrs, children, false)
}

export function s(spec, attrs, ...children) {
  if (attrs instanceof Node || typeof attrs === 'string' || typeof attrs === 'number' || Array.isArray(attrs)) {
    children.unshift(attrs)
    attrs = undefined
  }
  const [tag, ...classes] = spec.split('.')
  const element = document.createElementNS(svgNamespace, tag)
  if (classes.length) element.setAttribute('class', classes.join(' '))
  return assign(element, attrs, children, true)
}

export const el = id => document.getElementById(id)
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

/** Hands a file to the reader: an object as JSON, or text of the given type. */
export function download(name, value, type = 'application/json') {
  const link = document.createElement('a')
  link.download = type === 'application/json' ? name + '.json' : name
  link.href = URL.createObjectURL(
    new Blob([typeof value === 'string' ? value : JSON.stringify(value, null, 2)], { type })
  )
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

/** One floating tooltip for all charts. Content is a node or plain text. */
let tip
export function tooltip(event, content) {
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
  let x = event.clientX + 14,
    y = event.clientY + 14
  if (x + box.width > innerWidth - 8) x = event.clientX - box.width - 14
  if (y + box.height > innerHeight - 8) y = event.clientY - box.height - 14
  tip.style.left = Math.max(8, x) + 'px'
  tip.style.top = Math.max(8, y) + 'px'
}

const focusKey = node =>
  node.id ||
  node.dataset?.key ||
  (node.dataset?.id
    ? 'part ' + node.dataset.id
    : node.localName + ' ' + (node.getAttribute('aria-label') ?? node.textContent))
/**
 * Replace the children of a node, skipping absent ones. A keyboard user keeps their place: the control that had the
 * focus is found again in the new content by its id, its key or its words.
 */
export function fill(node, ...kids) {
  const active = document.activeElement,
    held = active !== node && node.contains(active) ? focusKey(active) : undefined
  node.replaceChildren(...kids.flat(Infinity).filter(kid => kid !== null && kid !== undefined && kid !== false))
  if (held !== undefined)
    [...node.querySelectorAll('button, input, select, summary, a, textarea, [tabindex]')]
      .find(item => focusKey(item) === held)
      ?.focus({ preventScroll: true })
}
