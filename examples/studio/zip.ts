// Reads the parts of a zip that are asked for. The browser unpacks them (DecompressionStream) but does not open a zip itself.
// A file comes from outside, so nothing that it says of itself is taken for true.

/** It is no zip, or is cut off, packed in another way or locked. */
export class BadZip extends Error {}
/** It holds more than anything that is read here. */
export class LargeZip extends Error {}
/** How many entries a zip can have. A home full of furniture has some hundreds. */
const most = 10_000

export interface Entry {
  flags: number
  method: number
  packed: number
  at: number
}
/** The end of the directory: 22 bytes and a comment of 65 535 at most. */
function endOf(view: DataView) {
  const last = view.byteLength - 22
  for (let at = last; at >= Math.max(0, last - 0xffff); at--) if (view.getUint32(at, true) === 0x06054b50) return at
  throw new BadZip('Not a zip')
}
/** The entries, of these names only if they are given. A name that is there twice says two things. */
export function entriesOf(view: DataView, names?: readonly string[]) {
  const end = endOf(view),
    count = view.getUint16(end + 10, true),
    found = new Map<string, Entry>(),
    text = new TextDecoder()
  // 65 535 entries stand for the larger kind of zip, which nothing here needs.
  if (count > most) throw new LargeZip('Too large')
  let at = view.getUint32(end + 16, true)
  for (let left = count; left > 0; left--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new BadZip('Not a zip')
    const long = view.getUint16(at + 28, true),
      name = text.decode(new Uint8Array(view.buffer, view.byteOffset + at + 46, long))
    if (!names || names.includes(name)) {
      if (found.has(name)) throw new BadZip('Not a zip')
      found.set(name, {
        flags: view.getUint16(at + 8, true),
        method: view.getUint16(at + 10, true),
        packed: view.getUint32(at + 20, true),
        at: view.getUint32(at + 42, true)
      })
    }
    at += 46 + long + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return found
}
/** Unpacks an entry and counts what comes out: the size that the file states can be anything. */
export async function textOf(view: DataView, { flags, method, packed, at }: Entry, limit: number) {
  if (flags & 1 || ![0, 8].includes(method) || view.getUint32(at, true) !== 0x04034b50) throw new BadZip('Not a zip')
  const from = view.byteOffset + at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true),
    raw = new Blob([new Uint8Array(view.buffer as ArrayBuffer, from, packed)]).stream(),
    reader = (method ? raw.pipeThrough(new DecompressionStream('deflate-raw')) : raw).getReader(),
    text = new TextDecoder()
  let words = '',
    size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return words + text.decode()
    size += value.byteLength
    if (size > limit) {
      await reader.cancel().catch(() => undefined)
      throw new LargeZip('Too large')
    }
    words += text.decode(value, { stream: true })
  }
}
