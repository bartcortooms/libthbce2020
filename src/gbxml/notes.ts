import type { GbxmlNote, NoteCode } from './types.js'

type Facts = { level?: string | undefined; areaM2?: number; metres?: number; name?: string; count?: number }
const mostNames = 12

/** What was joined, left out or doubtful. The same remark about the same level is one note with its count and its sizes. */
export class Notes {
  private readonly found = new Map<string, GbxmlNote>()
  add(kind: GbxmlNote['kind'], code: NoteCode, { level, areaM2, metres, name, count = 1 }: Facts = {}): void {
    const key = code + '\n' + (level ?? ''), note = this.found.get(key) ?? { kind, code, count: 0, ...(level === undefined ? {} : { level }) }
    this.found.set(key, note)
    note.count += count
    if (areaM2 !== undefined) note.areaM2 = (note.areaM2 ?? 0) + areaM2
    if (metres !== undefined) note.metres = Math.max(note.metres ?? 0, metres)
    if (name && !note.names?.includes(name) && (note.names?.length ?? 0) < mostNames) (note.names ??= []).push(name)
  }
  get list(): GbxmlNote[] { return [...this.found.values()] }
}
