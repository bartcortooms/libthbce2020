// Small DOM helpers shared by every view. No framework: the page stays a single offline file.
const svgNamespace = 'http://www.w3.org/2000/svg'

function assign(element, attrs, children, svg) {
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null || value === false) continue
    if (key === 'class') element.setAttribute('class', value)
    else if (key === 'style' && typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) element.style.setProperty(name, item)
    } else if (key === 'html') element.innerHTML = value
    else if (key.startsWith('on')) element.addEventListener(key.slice(2), value)
    else if (!svg && key in element && key !== 'list' && key !== 'form') element[key] = value
    else element.setAttribute(key, value === true ? '' : value)
  }
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue
    // A number and its unit never part at the end of a line.
    element.append(child instanceof Node ? child : String(child).replace(/(\d) (?=[%°]|k?Wh?\b|m[²³]|m\b)/g, '$1\u00a0').replace(/^ (?=[%°])/, '\u00a0'))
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
/** True on a phone-width screen. Drawings are then laid out narrower so that their lettering stays readable. */
export const narrow = () => typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

export function download(name, value) {
  const text = typeof value === 'string', link = document.createElement('a')
  link.download = name + (text ? '.csv' : '.json')
  link.href = URL.createObjectURL(new Blob([text ? '\uFEFF' + value : JSON.stringify(value, null, 2)], { type: text ? 'text/csv' : 'application/json' }))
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
  let x = event.clientX + 14, y = event.clientY + 14
  if (x + box.width > innerWidth - 8) x = event.clientX - box.width - 14
  if (y + box.height > innerHeight - 8) y = event.clientY - box.height - 14
  tip.style.left = Math.max(8, x) + 'px'
  tip.style.top = Math.max(8, y) + 'px'
}

/** Replace the children of a node, skipping absent ones. */
export const fill = (node, ...kids) => node.replaceChildren(...kids.flat(Infinity).filter(kid => kid !== null && kid !== undefined && kid !== false))
