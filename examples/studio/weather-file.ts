// A weather year from the visitor's own file, checked before it is used. The library reads and judges the file: its
// answer is put here in the words of the page, with the row as a spreadsheet numbers it.
import { loadClimate } from '../../dist/index.js'
import { L } from './i18n.ts'
import type { WeatherFiles } from './types.ts'

/** Th-BC or Th-D: the two years of a house. */
export type Mode = keyof WeatherFiles

/** What a French spreadsheet writes: semicolons between the columns and a comma in the numbers. */
const french = (text: string) => text.slice(0, text.search(/[\r\n]|$/)).includes(';')
/**
 * The text of a weather file as the library reads it: commas between the columns, a point in the numbers and no empty
 * row at the end. A file that is already written so is left as it is, to the letter.
 */
export function plainCsv(text: string) {
  if (!french(text)) return text
  return text
    .replace(/(?:[\s;]*[\r\n])[\s;]*$/, '')
    .replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1')
    .replaceAll(',', '.')
    .replaceAll(';', ',')
}
/** What the report says of the file. The digest beside it is that of the text above. */
export const sourceOf = (name: string, text: string) =>
  'Local CSV · ' + name + (french(text) ? ' · semicolons and decimal commas rewritten' : '')

/** The year that the name of a file announces. Nothing is guessed from its temperatures. */
export function modeOf(name: string): Mode | undefined {
  const bc = /(^|[^a-z])(th)?[-_ ]?bc(?![a-z])/i.test(name),
    d = /(^|[^a-z])th[-_ ]?d(?![a-z])/i.test(name)
  return bc === d ? undefined : bc ? 'bc' : 'd'
}

const columns = (): Record<string, string> => ({
  h: L('numéro de l’heure', 'number of the hour'),
  Te0: L('température extérieure', 'outdoor temperature'),
  Teciel: L('température du ciel', 'sky temperature'),
  Teau: L('température de l’eau froide', 'cold-water temperature'),
  IDn: L('soleil direct', 'direct sun'),
  Idi: L('soleil diffus', 'diffuse sun'),
  Gamma: L('hauteur du soleil', 'sun elevation'),
  Psi: L('orientation du soleil', 'sun azimuth'),
  we0: L('humidité de l’air', 'humidity of the air'),
  Vent: L('vitesse du vent', 'wind speed'),
  Hr0: L('humidité relative', 'relative humidity'),
  DirVent: L('direction du vent', 'wind direction'),
  EDn: L('lumière directe', 'direct light'),
  Edi: L('lumière diffuse', 'diffuse light')
})
/** The columns as the library names them when one is missing. */
const symbols: Record<string, string> = {
  hour: 'h',
  temperature: 'Te0',
  skyTemperature: 'Teciel',
  directRadiation: 'IDn',
  diffuseRadiation: 'Idi',
  solarElevation: 'Gamma',
  solarAzimuth: 'Psi',
  sourceWe0: 'we0',
  windSpeed: 'Vent'
}
const column = (symbol: string) => (columns()[symbol] ? columns()[symbol] + ' (' + symbol + ')' : symbol)
const count = (value: number) => value.toLocaleString(L('fr-FR', 'en-GB'))

/** Why a file is not a weather year, from the message of the library. */
export function problemOf(message: string) {
  const rows = /8760 hourly rows, got (\d+)/.exec(message)
  if (rows) {
    const found = Math.max(0, Number(rows[1]) - 1)
    return found < 8760
      ? L(
          `${count(found)} ligne${found > 1 ? 's' : ''} au lieu de 8 760 : l’année n’est pas complète.`,
          `${count(found)} row${found === 1 ? '' : 's'} instead of 8,760: the year is not complete.`
        )
      : L(
          `${count(found)} lignes au lieu de 8 760 : ce n’est pas une seule année de 365 jours.`,
          `${count(found)} rows instead of 8,760: this is not a single year of 365 days.`
        )
  }
  const absent =
    /requires an explicit hourly (Teau)/.exec(message)?.[1] ??
    symbols[/field '(\w+)' not found/.exec(message)?.[1] ?? '']
  if (absent) return L(`Il manque la colonne ${column(absent)}.`, `The column ${column(absent)} is missing.`)
  const value = /^(Invalid|Missing) weather field '(\w+)' at (hour|row) (\d+)/.exec(message)
  if (value) {
    // The header is the first row of the file.
    const row = count(Number(value[4]) + (value[3] === 'hour' ? 2 : 1)),
      name = column(value[2])
    return value[1] === 'Missing'
      ? L(`Il manque une valeur à la ligne ${row} : ${name}.`, `A value is missing on row ${row}: ${name}.`)
      : value[2] === 'h'
        ? L(
            `Les heures ne se suivent pas à la ligne ${row} : ${name}.`,
            `The hours do not follow each other on row ${row}: ${name}.`
          )
        : L(
            `Une valeur est hors limites ou illisible à la ligne ${row} : ${name}.`,
            `A value is out of range or unreadable on row ${row}: ${name}.`
          )
  }
  return (
    L(
      'Ce fichier ne se lit pas comme une année météo. Détail, en anglais : ',
      'This file cannot be read as a weather year. Detail: '
    ) + message
  )
}

/** The coldest and warmest hour of a year, or why the file is not one. */
export type Checked = { min: number; max: number; bad?: undefined } | { bad: string }
/** `water`: the house has equipment, which needs the temperature of the cold water as well. */
export async function checkYear(text: string, mode: Mode, water: boolean): Promise<Checked> {
  const year = { csv: plainCsv(text), id: 'check', source: 'check' },
    location = { zone: 'H1a', altitude: 0, latitude: 47, longitude: 2, timeZone: 1 } as const
  try {
    const climate = await loadClimate(
      mode === 'd' ? { location, thD: year } : { location, thBC: { ...year, bbioOnly: !water } }
    )
    let min = Infinity,
      max = -Infinity
    for (let hour = 0; hour < 8760; hour++) {
      // The library brings a place at sea level to 100 m, half a degree colder. The file's own values are shown.
      const outdoor = climate.hour(mode === 'd' ? 'Th-D' : 'Th-BC', hour).outdoorC + 0.5
      min = Math.min(min, outdoor)
      max = Math.max(max, outdoor)
    }
    return { min, max }
  } catch (error) {
    return { bad: problemOf((error as Error).message) }
  }
}
