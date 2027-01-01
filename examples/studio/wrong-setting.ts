// What is said of a value in a file or a link that the page does not take: which setting it is, in the words of the page and
// by its name in the file, the value that stands there, and what it can be.
import { L, n } from './i18n.ts'
import type { Answer, SideName } from './own.ts'

/** The reason why a file or a link is refused, in the language of the page. */
export class WrongSetting extends Error {}

/** A longer text is cut: it is there to be found again, not to be read. */
const longest = 40
function asWritten(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) ? n(value, 10) : String(value)
  const text = JSON.stringify(value) ?? String(value)
  return text.length > longest ? text.slice(0, longest) + '…' : text
}
const refuse = (words: string): never => {
  throw new WrongSetting(words)
}
const named = (name: string, key: string) => (name === key ? name : `${name} (${key})`)
const wrong = (name: string, key: string, value: unknown, taken: string) =>
  refuse(
    value === undefined
      ? L(`Il manque un réglage : ${named(name, key)}.`, `A setting is missing: ${named(name, key)}.`)
      : named(name, key) +
          L(' : ', ': ') +
          asWritten(value) +
          L(` n’est pas possible. L’Atelier accepte ${taken}.`, ` is not possible. The Atelier takes ${taken}.`)
  )

interface Ends {
  min: number
  max: number
  unit?: string
  only?: readonly number[] | undefined
}
export const inRange = (value: unknown, { min, max, only }: Ends): value is number =>
  typeof value === 'number' && value >= min && value <= max && (!only || only.includes(value))
/** Any number between the ends is taken as it is written, also between two steps of its slider. */
export function checkNumber(name: string, key: string, value: unknown, ends: Ends) {
  if (inRange(value, ends)) return
  if (ends.only) return checkWord(name, key, value, ends.only)
  const unit = ends.unit ? ' ' + ends.unit : ''
  wrong(
    name,
    key,
    value,
    L(`de ${n(ends.min, 4)} à ${n(ends.max, 4)}${unit}`, `${n(ends.min, 4)} to ${n(ends.max, 4)}${unit}`)
  )
}
/** One of a few words, or of a few numbers. A long list is said by its ends. */
export function checkWord(name: string, key: string, value: unknown, words: readonly unknown[]) {
  if (words.includes(value)) return
  const all = words.map(word => (typeof word === 'string' ? `"${word}"` : String(word)))
  wrong(name, key, value, (all.length > 20 ? [...all.slice(0, 2), '…', ...all.slice(-1)] : all).join(', '))
}
export function checkDate(name: string, key: string, value: unknown) {
  const good =
    value === '' ||
    (typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      value >= '2022-01-01' &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value)
  if (!good) wrong(name, key, value, L('une date comme "2026-07-01", à partir de 2022', 'a date like "2026-07-01", from 2022')) // prettier-ignore
}
/** Every setting that a house of this kind has, and no other. */
export function checkKeys(value: object, keys: readonly string[], nameOf: (key: string) => string) {
  const missing = keys.find(key => !Object.hasOwn(value, key)),
    more = Object.keys(value).find(key => !keys.includes(key))
  if (more !== undefined) unknown(more)
  if (missing !== undefined) wrong(nameOf(missing), missing, undefined, '')
}
export const unknown = (key: string) =>
  refuse(
    L(
      `Cette version de l’Atelier ne connaît pas ce réglage : ${asWritten(key)}.`,
      `This version of the Atelier does not know this setting: ${asWritten(key)}.`
    )
  )
/** The same reason, said of one variant of the house. */
export function ofVariant<Result>(number: number, read: () => Result): Result {
  try {
    return read()
  } catch (error) {
    if (!(error instanceof WrongSetting)) throw error
    return refuse(L(`Variante ${number}. `, `Variant ${number}. `) + error.message)
  }
}

// ---- The description of a house
const sides = (): Record<SideName, string> => ({
  front: L('devant', 'front'),
  right: L('à droite', 'right'),
  back: L('derrière', 'back'),
  left: L('à gauche', 'left')
})
const ofSide = (): Record<string, string> => ({
  Glass: L('Fenêtres', 'Windows'),
  Beside: L('À côté', 'Beside it'),
  Away: L('Distance de ce qui est à côté', 'Distance of what stands beside it'),
  Shift: L('Décalage de la maison accolée', 'Shift of the joined house')
})
type OfHouse = Exclude<Answer, `${SideName}${'Glass' | 'Beside' | 'Away' | 'Shift'}`>
const answers = (): Record<OfHouse, string> => ({
  place: L('Département', 'Department'),
  altitude: L('Altitude', 'Altitude'),
  width: L('Largeur', 'Width'),
  depth: L('Profondeur', 'Depth'),
  storeys: L('Niveaux', 'Storeys'),
  corner: L('Forme', 'Shape'),
  cutWidth: L('Largeur du coin en moins', 'Width of the missing corner'),
  cutDepth: L('Profondeur du coin en moins', 'Depth of the missing corner'),
  roof: L('Toit', 'Roof'),
  ends: L('Bouts du toit', 'Ends of the roof'),
  pitch: L('Pente du toit', 'Roof pitch'),
  ceiling: L('Hauteur sous plafond', 'Ceiling height'),
  area: L('Surface habitable', 'Living area'),
  front: L('Le devant regarde', 'The front faces'),
  rooms: L('Pièces principales', 'Main rooms'),
  living: L('Surface du séjour', 'Area of the living room'),
  baths: L('Surface des salles de bains', 'Area of the bathrooms'),
  apart: L('Autres pièces chauffées par leurs seuls radiateurs', 'Other rooms heated by their heaters alone'),
  cold: L('Puissance qu’il faut au séjour par grand froid', 'Power the living room needs in deep cold'),
  wet: L('Pièces d’eau', 'Wet rooms'),
  recharge: L('Heures de chauffe du ballon', 'Hours when the tank heats'),
  pumpCop: L('COP à 0/35 °C', 'COP at 0/35 °C'),
  probeM: L('Longueur de sonde, en tout', 'Length of the probes, in all'),
  groundWinter: L('Sol en fin d’hiver', 'Ground at the end of winter'),
  groundSummer: L('Sol en fin d’été', 'Ground at the end of summer'),
  floorWater: L('Eau envoyée dans le plancher l’été', 'Water sent into the floor in summer'),
  floorLimit: L('Limite de l’eau de la sonde', 'Limit of the water from the probe'),
  airCop: L('COP de chauffage à 7/35 °C', 'Heating COP at 7/35 °C'),
  airKw: L('Puissance de chauffage à 7/35 °C', 'Heating power at 7/35 °C'),
  tapCop: L('COP de l’eau chaude à 7 °C', 'Hot water COP at 7 °C'),
  splitCop: L('COP de chauffage à 7/20 °C', 'Heating COP at 7/20 °C'),
  splitKw: L('Puissance de chauffage à 7/20 °C', 'Heating power at 7/20 °C'),
  noise: L('Bruit à côté', 'Noise nearby'),
  airProof: L('COP certifié', 'Certified COP'),
  splitProof: L('COP certifié', 'Certified COP'),
  exchanger: L('Échangeur certifié', 'Certified exchanger'),
  recovered: L('Efficacité certifiée', 'Certified efficiency'),
  heatedFloors: L('Étages du plancher chauffant', 'Storeys of the heated floor'),
  buffer: L('Ballon tampon', 'Buffer tank'),
  bufferLitres: L('Volume du ballon tampon', 'Volume of the buffer tank'),
  bufferC: L('Température du ballon tampon', 'Temperature of the buffer tank')
})
export function answerName(key: Answer) {
  const [, side, what] = /^(front|right|back|left)([A-Z]\w+)$/.exec(key) ?? []
  return side ? `${ofSide()[what]}, ${sides()[side as SideName]}` : answers()[key as OfHouse]
}
/** A part of the description that no question gives, such as the drawn plan. */
export const unreadable = (key: string) =>
  refuse(
    key === 'plan'
      ? L('Le plan de la maison (plan) est abîmé.', 'The plan of the house (plan) is damaged.')
      : L(`La description de la maison (${key}) est abîmée.`, `The description of the house (${key}) is damaged.`)
  )
