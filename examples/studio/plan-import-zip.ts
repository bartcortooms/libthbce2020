// The one part of a Sweet Home 3D file that holds the plan. An .sh3d file is a zip. Since version 5.3 (November 2016) its
// entry `Home.xml` describes the house (https://sweethome3d.com/blog/2016/11/18/sweet_home_3d_5_3.html). The older entry
// `Home` is a serialised Java object. That is never opened: reading one can run what the file wants. The 3D models and pictures
// of the furniture are not opened either. The file comes from outside, so nothing it says of itself is taken for true.
import { L } from './i18n.ts'
import { refuse } from './plan-house.ts'
import { BadZip, entriesOf, LargeZip, textOf } from './zip.ts'

/** What a file can be at most. The text of a plan is under 1 MB. */
export const most = { file: 300e6, xml: 20e6 }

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
    return await textOf(view, plan, limits.xml)
  } catch (error) {
    // A place outside the file, or packed data that is none.
    if (error instanceof BadZip || error instanceof RangeError || error instanceof TypeError) return unreadable()
    if (error instanceof LargeZip) return tooLarge()
    throw error
  }
}
