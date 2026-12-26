// A weather file as the page carries it: see examples/studio/table.ts. For the build and the tests, not for the page.
import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { packTable } from '../studio/table.ts'

function packed(file) {
  const csv = gunzipSync(readFileSync(new URL(file + '.csv.gz', import.meta.url))).toString(),
    { bytes, ...table } = packTable(csv)
  return { ...table, block: gzipSync(bytes, { level: 9 }).toString('base64') }
}

/** Both files of a set of years, such as `H1a` or `H1a.2c`. */
export const packYears = name => ({ year: packed(name), summer: packed(name + '.summer') })
