// The one part of a Sweet Home 3D file that holds the plan. An .sh3d file is a zip. Since version 5.3 (November 2016) its
// entry `Home.xml` describes the house (https://sweethome3d.com/blog/2016/11/18/sweet_home_3d_5_3.html). The older entry
// `Home` is a serialised Java object. That is never opened: reading one can run what the file wants. The 3D models and pictures
// of the furniture are not opened either. The file comes from outside, so nothing it says of itself is taken for true.
import { L } from './i18n.ts'
import { refuse } from './plan-house.ts'

/** What a file can be at most. Homes full of furniture have some hundreds of entries, and the text of a plan is under 1 MB. */
export const most = { file: 300e6, entries: 10_000, xml: 20e6 }

const unreadable = () =>
  refuse(L('Ce fichier ne se lit pas comme un fichier Sweet Home 3D.', 'This does not read as a Sweet Home 3D file.'))
const tooLarge = () =>
  refuse(L('Ce fichier est trop grand pour un plan de maison.', 'This file is too large for a house plan.'))
const tooOld = () =>
  refuse(
    L(
      'Ce fichier vient d’une ancienne version de Sweet Home 3D : son plan n’y est pas en clair. Ouvrez-le dans une version récente (5.3 ou plus), enregistrez-le de nouveau, puis choisissez ce nouveau fichier.',
      'This file comes from an old version of Sweet Home 3D: it does not hold its plan as text. Open it in a recent version (5.3 or later), save it again, then choose the new file.'
    )
  )

interface Entry {
  flags: number
  method: number
  packed: number
  at: number
}
/** The end of the directory: 22 bytes and a comment of 65 535 at most. */
function endOf(view: DataView) {
  const last = view.byteLength - 22
  for (let at = last; at >= Math.max(0, last - 0xffff); at--) if (view.getUint32(at, true) === 0x06054b50) return at
  return unreadable()
}
/** The entries with one of these names. A name that is there twice says two things. */
function entriesOf(view: DataView, names: readonly string[]) {
  const end = endOf(view),
    count = view.getUint16(end + 10, true),
    found = new Map<string, Entry>(),
    text = new TextDecoder()
  // 65 535 entries stand for the larger kind of zip, which no plan needs.
  if (count > most.entries) return tooLarge()
  let at = view.getUint32(end + 16, true)
  for (let left = count; left > 0; left--) {
    if (view.getUint32(at, true) !== 0x02014b50) return unreadable()
    const long = view.getUint16(at + 28, true),
      name = text.decode(new Uint8Array(view.buffer, view.byteOffset + at + 46, long))
    if (names.includes(name)) {
      if (found.has(name)) return unreadable()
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
async function unpack(view: DataView, { flags, method, packed, at }: Entry, limit: number) {
  if (flags & 1 || ![0, 8].includes(method) || view.getUint32(at, true) !== 0x04034b50) return unreadable()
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
      return tooLarge()
    }
    words += text.decode(value, { stream: true })
  }
}
/** Whether a zip holds a home of Sweet Home 3D, new or old. */
export function holdsHome(bytes: Uint8Array) {
  try {
    return entriesOf(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), ['Home.xml', 'Home']).size > 0
  } catch {
    return false
  }
}
/** The text of `Home.xml`. Refuses anything else, in words for the visitor. */
export async function homeXmlOf(bytes: Uint8Array, limits = most): Promise<string> {
  if (bytes.byteLength > limits.file) return tooLarge()
  if (bytes.byteLength < 22) return unreadable()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  try {
    const entries = entriesOf(view, ['Home.xml', 'Home']),
      plan = entries.get('Home.xml')
    if (!plan) return entries.has('Home') ? tooOld() : unreadable()
    return await unpack(view, plan, limits.xml)
  } catch (error) {
    // A place outside the file, or packed data that is none.
    if (error instanceof RangeError || error instanceof TypeError) return unreadable()
    throw error
  }
}
