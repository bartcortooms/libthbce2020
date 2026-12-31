// A small reader for XML: that of RE2020 study files (`parseXml`) and that of files from elsewhere
// (`parseStrictXml`). It runs in a browser, a worker and Node alike, so an importer needs neither
// DOMParser nor a dependency. It keeps element names, their attributes, their text and their order.
// Comments, processing instructions and a document type are skipped. The thermal part of an RSEE carries its data in elements only: attributes are
// kept so that the importer can say when a file holds one.

export interface XmlNode {
  readonly name: string
  readonly children: XmlNode[]
  /** Attributes as written, entities decoded. Namespace declarations are among them. */
  readonly attributes: Readonly<Record<string, string>>
  /** Character data directly inside this element, entities decoded, untrimmed. */
  text: string
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }

function decode(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (whole, code: string) => {
    if (code[0] !== '#') return entities[code] ?? whole
    const point = code[1] === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
    return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole
  })
}

const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<![A-Za-z][^>]*>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g
const attribute = /([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
const none: Readonly<Record<string, string>> = Object.freeze({})

function attributesOf(text: string | undefined): Readonly<Record<string, string>> {
  if (!text) return none
  const result: Record<string, string> = {}
  for (const match of text.matchAll(attribute)) result[match[1]!] = decode(match[2] ?? match[3] ?? '')
  return result
}

/** Parse a fragment or a document. Throws a SyntaxError when the tags do not nest. */
export function parseXml(text: string): XmlNode {
  const root: XmlNode = { name: '#document', children: [], attributes: none, text: '' }
  const stack = [root]
  let last = 0
  token.lastIndex = 0
  for (let match = token.exec(text); match; match = token.exec(text)) {
    const top = stack[stack.length - 1]!
    if (match.index > last) top.text += decode(text.slice(last, match.index))
    last = token.lastIndex
    if (match[1] !== undefined) { top.text += match[1]; continue }
    const name = match[3]
    if (name === undefined) continue
    if (match[2]) {
      if (stack.length < 2 || top.name !== name) throw new SyntaxError('Unexpected closing tag </' + name + '> in the XML file.')
      stack.pop()
      continue
    }
    const node: XmlNode = { name, children: [], attributes: attributesOf(match[4]), text: '' }
    top.children.push(node)
    if (!match[5]) stack.push(node)
  }
  if (stack.length !== 1) throw new SyntaxError('The XML file ends inside <' + stack[stack.length - 1]!.name + '>.')
  return root
}

export interface XmlLimits { readonly depth: number; readonly elements: number }
/** Why `parseStrictXml` stopped. */
export class XmlRefusal extends Error {
  constructor(readonly code: 'DOCTYPE' | 'MALFORMED' | 'TOO_DEEP' | 'TOO_MANY_ELEMENTS') { super(code) }
}
// A tag in steps: one expression for all of it would run out of stack on a tag with a million attributes.
const strictOpen = /<(\/?)([A-Za-z_][\w.:-]*)/y, strictAttribute = /\s+([\w.:-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y, strictEnd = /\s*(\/?)>/y
function stepAt(step: RegExp, text: string, at: number): RegExpExecArray | null {
  step.lastIndex = at
  return step.exec(text)
}
function strictTagAt(text: string, from: number) {
  const open = stepAt(strictOpen, text, from), attributes: Record<string, string> = {}
  if (!open) throw new XmlRefusal('MALFORMED')
  let at = strictOpen.lastIndex, count = 0
  for (let found = stepAt(strictAttribute, text, at); found; found = stepAt(strictAttribute, text, at)) {
    attributes[found[1]!] = decode(found[2] ?? found[3] ?? '')
    at = strictAttribute.lastIndex
    count++
  }
  const end = stepAt(strictEnd, text, at)
  if (!end || (open[1] && (count || end[1]))) throw new XmlRefusal('MALFORMED')
  return { closes: Boolean(open[1]), name: open[2]!, attributes: count ? attributes : none, empty: Boolean(end[1]), at: strictEnd.lastIndex }
}
const skipped: readonly (readonly [string, string])[] = [['<!--', '-->'], ['<?', '?>'], ['<![CDATA[', ']]>']]

/**
 * Parse a document that nobody vouches for. It refuses a document type, and with it every entity of the file's own, a tag
 * that is not well formed, and more depth or elements than the limits. It stops at the first fault and reads each
 * character a fixed number of times, so that no file can keep it busy.
 */
export function parseStrictXml(text: string, limits: XmlLimits): XmlNode {
  const root: XmlNode = { name: '#document', children: [], attributes: none, text: '' }, stack = [root]
  let at = 0, elements = 0
  for (;;) {
    const top = stack[stack.length - 1]!, next = text.indexOf('<', at)
    top.text += decode(text.slice(at, next < 0 ? undefined : next))
    if (next < 0) break
    const aside = skipped.find(([open]) => text.startsWith(open, next))
    if (aside) {
      const [open, close] = aside, end = text.indexOf(close, next + open.length)
      if (end < 0) throw new XmlRefusal('MALFORMED')
      if (open === '<![CDATA[') top.text += text.slice(next + open.length, end)
      at = end + close.length
      continue
    }
    if (text[next + 1] === '!') throw new XmlRefusal('DOCTYPE')
    const { closes, name, attributes, empty, at: end } = strictTagAt(text, next)
    at = end
    if (closes) {
      if (stack.length < 2 || top.name !== name) throw new XmlRefusal('MALFORMED')
      stack.pop()
      continue
    }
    if (++elements > limits.elements) throw new XmlRefusal('TOO_MANY_ELEMENTS')
    const node: XmlNode = { name, children: [], attributes, text: '' }
    top.children.push(node)
    if (empty) continue
    if (stack.push(node) > limits.depth + 1) throw new XmlRefusal('TOO_DEEP')
  }
  if (stack.length !== 1 || root.children.length !== 1 || root.text.trim()) throw new XmlRefusal('MALFORMED')
  return root.children[0]!
}

/**
 * The text of the first `<name>…</name>` element found anywhere in a large document, tags
 * included, without parsing what surrounds it. Study files reach tens of megabytes, most of
 * it hourly results and the life-cycle part, which the importer never reads.
 */
export function sliceElement(text: string, name: string, from = 0): string | undefined {
  const open = new RegExp('<' + name + '(?=[\\s/>])[^>]*>', 'g')
  open.lastIndex = from
  const start = open.exec(text)
  if (!start) return undefined
  if (start[0].endsWith('/>')) return start[0]
  const close = '</' + name + '>'
  const end = text.indexOf(close, open.lastIndex)
  return end < 0 ? undefined : text.slice(start.index, end + close.length)
}

export const child = (node: XmlNode, name: string): XmlNode | undefined => node.children.find(item => item.name === name)
export const childrenOf = (node: XmlNode | undefined, name: string): XmlNode[] =>
  node ? node.children.filter(item => item.name === name) : []
/** Trimmed text of a direct child, or undefined when the element is absent. */
export const textOf = (node: XmlNode, name: string): string | undefined => child(node, name)?.text.trim()

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The text of an element, which `parseXml` reads back as the same element. */
export function writeXml({ name, attributes, text, children }: XmlNode): string {
  const said = Object.entries(attributes).map(([key, value]) => ' ' + key + '="' + escaped(value).replace(/"/g, '&quot;') + '"').join('')
  return '<' + name + said + '>' + escaped(text) + children.map(writeXml).join('') + '</' + name + '>'
}
