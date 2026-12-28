// Shared by the importers which read the equipment of a study file: a report of coded lines and a plain reader.
import { optionalOf } from './rsee.js'
import { Ledger } from './rsee-account.js'
import type { XmlNode } from './rsee-xml.js'

/** Lines of a report: one per code, with its fixed wording. */
export class NoteLines<Code extends string> {
  private readonly lines = new Map<Code, number | undefined>()
  constructor(private readonly wording: Readonly<Record<Code, string>>) {}
  add(code: Code, count?: number) { if (!this.lines.has(code)) this.lines.set(code, count) }
  has(code: Code) { return this.lines.has(code) }
  list(): { readonly code: Code, readonly message: string, readonly count?: number }[] {
    return [...this.lines].map(([code, count]) => ({ code, message: this.wording[code], ...(count === undefined ? {} : { count }) }))
  }
}

/** Plain reading of the equipment records of one house. The envelope import keeps the account of the file. */
export class Records {
  private readonly ledger = new Ledger()
  constructor(readonly input: XmlNode, readonly building: XmlNode, readonly zone: XmlNode, readonly group: XmlNode) {}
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
