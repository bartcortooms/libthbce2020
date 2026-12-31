// What a file holds, found from its content first and its name second, and what to say of one that cannot be opened.
import { siteOf, teachingClimate } from '../../dist/index.js'
import { rootOf } from './gbxml-file.ts'
import { L } from './i18n.ts'
import { refusedValue } from './messages.ts'
import { isExpanded, prepare } from './compile.ts'
import { declare, defaults } from './model.ts'
import { Refused } from './plan-house.ts'
import { maxBytes, readStudy } from './studies.ts'
import { WrongSetting } from './wrong-setting.ts'
import type { Study } from './studies.ts'
import type { Inputs } from './types.ts'

/** A file that was read. A study of an RE2020 tool is still to be imported. */
export type Found =
  | { kind: 'rsee'; text: string }
  | { kind: 'weather' }
  /** The plan of a Sweet Home 3D file, taken out of it. */
  | { kind: 'home' }
  /** A building of another drawing program. A worker reads it. */
  | { kind: 'gbxml' }
  | { kind: 'saved'; study: Study }
  | { kind: 'declaration'; inputs: Inputs }

const refusals = {
  pdf: () =>
    L(
      'Un PDF se lit à l’écran, mais ses données ne peuvent pas être reprises ici. Demandez à l’auteur de l’étude son fichier RSEE, en .xml : les logiciels RE2020 l’exportent.',
      'A PDF can be read on screen, but its data cannot be used here. Ask the author of the study for its RSEE file, in .xml: RE2020 tools export it.'
    ),
  image: () =>
    L(
      'Une image se lit à l’écran, mais ses données ne peuvent pas être reprises ici. Demandez à l’auteur de l’étude son fichier RSEE, en .xml : les logiciels RE2020 l’exportent.',
      'An image can be read on screen, but its data cannot be used here. Ask the author of the study for its RSEE file, in .xml: RE2020 tools export it.'
    ),
  document: () =>
    L(
      'Un document de texte ne contient pas les données de l’étude. Demandez à son auteur le fichier RSEE, en .xml : les logiciels RE2020 l’exportent.',
      'A text document does not hold the data of the study. Ask its author for the RSEE file, in .xml: RE2020 tools export it.'
    ),
  workbook: () =>
    L(
      'Ce classeur ne s’ouvre pas ici. Pour une année météo, enregistrez-le en .xlsx ou sa feuille en .csv depuis votre tableur.',
      'This workbook cannot be opened here. For a weather year, save it as .xlsx or its sheet as .csv from your spreadsheet.'
    ),
  zip: () =>
    L(
      'C’est une archive. Décompressez-la, puis choisissez le fichier .xml qu’elle contient.',
      'This is an archive. Unpack it, then choose the .xml file inside.'
    ),
  cut: () =>
    L(
      'Ce fichier est incomplet. Copiez-le ou téléchargez-le de nouveau.',
      'This file is incomplete. Copy or download it again.'
    ),
  damaged: () => L('Ce fichier est vide ou abîmé.', 'This file is empty or damaged.'),
  otherJson: () =>
    L(
      'Ce fichier .json ne vient pas de l’Atelier et n’est pas une déclaration de maison.',
      'This .json file does not come from the Atelier and is not the declaration of a house.'
    ),
  hour: () =>
    L(
      'Ce fichier contient une seule heure calculée, pas une maison.',
      'This file holds one calculated hour, not a house.'
    ),
  large: () => L('Ce fichier dépasse 20 Mio, la taille maximale.', 'This file exceeds the 20 MiB limit.'),
  setting: () =>
    L(
      'Ce fichier de l’Atelier contient un réglage que cette version ne connaît pas.',
      'This file of the Atelier holds a setting that this version does not know.'
    ),
  unknown: () =>
    L(
      'Ce n’est ni une étude RE2020 (.xml), ni un plan Sweet Home 3D (.sh3d) ou gbXML (.xml), ni une maison enregistrée (.json), ni une année météo (.csv).',
      'This is neither an RE2020 study (.xml), nor a Sweet Home 3D (.sh3d) or gbXML (.xml) plan, nor a saved house (.json), nor a weather year (.csv).'
    )
}
const refuse = (why: keyof typeof refusals, cause?: unknown): never => {
  throw new Error(refusals[why](), { cause })
}

const extension = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? ''
/** Files that are not text, by their first bytes. */
const signs: [start: string, why: 'pdf' | 'image' | 'zip'][] = [
  ['%PDF', 'pdf'],
  ['\x89PNG', 'image'],
  ['\xff\xd8\xff', 'image'],
  ['GIF8', 'image'],
  ['PK\x03\x04', 'zip'],
  ['7z\xbc\xaf', 'zip'],
  ['Rar!', 'zip']
]
const extensions: [names: string, why: 'pdf' | 'image' | 'document' | 'workbook' | 'zip'][] = [
  ['pdf', 'pdf'],
  ['png jpg jpeg gif webp heic tif tiff bmp', 'image'],
  ['doc docx odt rtf pages', 'document'],
  ['xls xlsx xlsm ods numbers', 'workbook'],
  ['zip 7z rar', 'zip']
]
/** Whether the bytes behind this start can be a Sweet Home 3D file: its name says so, or it is an archive of no other kind. */
export const canBeHome = (name: string, start: string) =>
  extension(name) === 'sh3d' ||
  (start.startsWith('PK\x03\x04') &&
    !extensions.some(([names, why]) => why !== 'zip' && names.split(' ').includes(extension(name))))
/** Throws for a file that is no text at all. An office document is an archive inside: its name tells it from one. */
export function refuseBinary(name: string, start: string) {
  const sign = signs.find(([bytes]) => start.startsWith(bytes))?.[1],
    named = extensions.find(([names]) => names.split(' ').includes(extension(name)))?.[1]
  const why = sign === 'zip' ? (named ?? sign) : (sign ?? named)
  if (why) refuse(why)
}

/** The first tag of an XML file is closed at its end, unless the file was cut on the way. */
function whole(text: string) {
  const [, root] = /<([A-Za-z_][\w.:-]*)[\s/>]/.exec(text) ?? []
  return !root || text.includes('</' + root) || text.trimEnd().endsWith('/>')
}

/** A declaration that the library takes. It is compiled under an invented weather, so that a fault shows before it opens. */
function declared(value: object, more: Partial<Inputs> = {}): Found {
  const inputs: Inputs = { ...defaults, ...more, example: 'custom', json: JSON.stringify(value, null, 2) }
  try {
    const house = declare(inputs)
    if (!isExpanded(house)) prepare(house, teachingClimate(siteOf(house)))
  } catch (error) {
    throw new Error(refusedValue((error as Error).message), { cause: error })
  }
  return { kind: 'declaration', inputs }
}
const isHouse = (value: unknown): value is object =>
  Boolean(value) && typeof value === 'object' && ('site' in value! || 'building' in value!)

/** The weather that an annual report was calculated with, as far as the page has it. */
function weatherOf(
  report: { climate?: { sources?: { thBC?: { id?: unknown; source?: unknown } } } } | undefined
): Partial<Inputs> {
  const { id, source } = report?.climate?.sources?.thBC ?? {}
  const level = /^open-\w+\.(2c|27c|4c)-/.exec(String(id))?.[1]
  return level
    ? { future: level as Inputs['future'] }
    : String(source).startsWith('Local CSV')
      ? { climate: 'csv' }
      : {}
}

/** An XML file: the text of a plan, taken out of its archive or not, a building in gbXML, or else a study. */
function markup(text: string): Found {
  if (rootOf(text) === 'gbXML') return { kind: 'gbxml' }
  if (!whole(text)) return refuse('cut')
  return /^\uFEFF?\s*(<\?[^>]*\?>\s*)?<home[\s>]/.test(text) ? { kind: 'home' } : { kind: 'rsee', text }
}
/** What the text of a file holds. Throws with the reason, in the language of the page, when it cannot be opened. */
export function recognise(name: string, text: string): Found {
  const start = text.replace(/^\uFEFF?\s*/, '').slice(0, 1),
    kind = extension(name)
  if (!start) return refuse('damaged')
  if (start === '<') return markup(text)
  if (start !== '{' && start !== '[') {
    if (kind === 'json') return refuse('damaged')
    if (kind === 'xml') return refuse('damaged')
    const [header] = text.split(/[\r\n]/, 1)
    return kind === 'csv' || /te0.*[;,]|[;,].*te0/i.test(header) ? { kind: 'weather' } : refuse('unknown')
  }
  if (text.length > maxBytes) return refuse('large')
  let value
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (error) {
    return refuse('damaged', error)
  }
  if (typeof value.format === 'string' && value.format.startsWith('atelier-thbce/')) {
    try {
      return { kind: 'saved', study: readStudy(value, false) }
    } catch (error) {
      if (error instanceof WrongSetting || error instanceof Refused) throw error
      return refuse('setting', error)
    }
  }
  if (isHouse(value.house)) return declared(value.house, weatherOf(value.report))
  if (isHouse(value)) return declared(value)
  return refuse('climate' in value && Number.isInteger(value.hour) ? 'hour' : 'otherJson')
}
