// The weather years as the page carries them: half the size of the same CSV text in gzip, and the very same text again
// when unpacked. The files in `examples/weather` stay plain CSV. `build.js` packs them and `weather.ts` opens them.
import { shuffle, unshuffle } from './bytes.ts'

/** A CSV table of numbers, with the same number of decimals in the whole of a column. */
export interface Table {
  header: string
  rows: number
  /** Decimals of each column. */
  decimals: number[]
  /** Whether the text ends with a new line. */
  closed: boolean
}

/** Weather moves little in an hour, so the steps from row to row are small numbers, which gzip packs well. */
export function packTable(csv: string): Table & { bytes: Uint8Array } {
  const closed = csv.endsWith('\n'),
    [header, ...lines] = (closed ? csv.slice(0, -1) : csv).split('\n'),
    cells = lines.map(line => line.split(',')),
    decimals = cells[0].map(cell => cell.split('.')[1]?.length ?? 0),
    steps = new Int32Array(cells.length * decimals.length)
  decimals.forEach((_, column) => {
    let before = 0
    cells.forEach((row, i) => {
      const digits = Number(row[column].replace(/[-.]/g, '')),
        // The files write -0.0 beside 0.0: counting the negative numbers from -1 keeps the two apart.
        value = row[column].startsWith('-') ? -1 - digits : digits,
        step = value - before
      // Small steps down are small numbers too: 0, -1, 1, -2 become 0, 1, 2, 3.
      steps[column * cells.length + i] = step < 0 ? -2 * step - 1 : 2 * step
      before = value
    })
  })
  const table = { header, rows: cells.length, decimals, closed },
    bytes = shuffle(new Uint8Array(steps.buffer))
  if (unpackTable(table, bytes) !== csv) throw new Error('This table does not come back as it was')
  return { ...table, bytes }
}

export function unpackTable({ header, rows, decimals, closed }: Table, bytes: Uint8Array): string {
  const steps = new Int32Array(unshuffle(bytes).buffer),
    lines: string[] = new Array(rows).fill('')
  decimals.forEach((places, column) => {
    let value = 0
    for (let i = 0; i < rows; i++) {
      const step = steps[column * rows + i]
      value += step % 2 ? -(step + 1) / 2 : step / 2
      const digits = String(value < 0 ? -1 - value : value).padStart(places + 1, '0'),
        point = digits.length - places
      lines[i] +=
        (column ? ',' : '') +
        (value < 0 ? '-' : '') +
        (places ? digits.slice(0, point) + '.' + digits.slice(point) : digits)
    }
  })
  return [header, ...lines].join('\n') + (closed ? '\n' : '')
}
