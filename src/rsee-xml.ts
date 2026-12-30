// A small reader for the XML of RE2020 study files. It runs in a browser, a worker and Node
// alike, so the importer needs neither DOMParser nor a dependency. It keeps element names, their
// attributes, their text and their order. Comments, processing instructions and a document type
// are skipped. The thermal part of an RSEE carries its data in elements only: attributes are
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
