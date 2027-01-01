// Shared by the importers which read the equipment of a study file: a report of coded lines and a plain reader.
import { optionalOf } from './rsee.js'
import { Ledger } from './rsee-account.js'
import type { XmlNode } from './rsee-xml.js'

/** Lines of a report: one per code, with its fixed wording. */
export class NoteLines<Code extends string> {
  private readonly lines = new Map<Code, { readonly count?: number, readonly spaces?: readonly number[] }>()
  constructor(private readonly wording: Readonly<Record<Code, string>>) {}
  add(code: Code, count?: number, spaces?: readonly number[]) {
    if (!this.lines.has(code)) this.lines.set(code, { ...(count === undefined ? {} : { count }), ...(spaces ? { spaces } : {}) })
  }
  has(code: Code) { return this.lines.has(code) }
  list(): { readonly code: Code, readonly message: string, readonly count?: number, readonly spaces?: readonly number[] }[] {
    return [...this.lines].map(([code, more]) => ({ code, message: this.wording[code], ...more }))
  }
}

/** Plain reading of the equipment records of one house. The envelope import keeps the account of the file. */
export class Records {
  private readonly ledger = new Ledger()
  constructor(readonly input: XmlNode, readonly building: XmlNode, readonly zone: XmlNode, readonly group: XmlNode,
    /** The generation behind the rooms also serves another use of the building, which is not in these records. */ readonly onCommonPlant = false) {}
  /** The same reader for the other groups of the zone. */
  others(): readonly Records[] {
    return this.list(this.zone, 'Groupe_Collection', 'Groupe').filter(group => group !== this.group).map(group => new Records(this.input, this.building, this.zone, group, this.onCommonPlant))
  }
  text(node: XmlNode | undefined, name: string) { return node && this.ledger.text(node, name) }
  number(node: XmlNode | undefined, name: string) { return node && optionalOf(this.ledger, node, name) }
  /** The value of a field which must hold a number of zero or more. */
  amount(node: XmlNode | undefined, name: string) {
    const value = this.number(node, name)
    return value !== undefined && value >= 0 ? value : undefined
  }
  /** Whether a field is absent or zero. */
  off(node: XmlNode | undefined, ...names: string[]) { return names.every(name => (this.number(node, name) ?? 0) === 0) }
  list(node: XmlNode | undefined, collection: string, name: string) {
    return node ? this.ledger.children(this.ledger.child(node, collection), name) : []
  }
  child(node: XmlNode | undefined, name: string) { return node && this.ledger.child(node, name) }
  /** Whether a collection holds any record. */
  any(node: XmlNode, ...names: string[]) { return names.some(name => (this.ledger.child(node, name)?.children.length ?? 0) > 0) }
}
