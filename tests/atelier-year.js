// A year of a house of the Atelier, with the weather that the page takes along.
import { vi } from 'vitest'
import { loadClimate, simulate, siteOf } from '../dist/index.js'
import { prepare } from '../examples/studio/compile.ts'
import { declare, defaults, siteOfDeclaration } from '../examples/studio/model.ts'
import { openYears } from '../examples/studio/weather.ts'
import { legal } from '../examples/studio/tools.ts'
import { curvesOf } from '../examples/studio/curves.ts'
import { packYears } from '../examples/weather/pack.js'

// The page unpacks its weather from the document: the tests give it the same files.
export async function openClimate(inputs, house) {
  const key = inputs.zone + '.' + inputs.future,
    name = inputs.zone + (inputs.future === 'now' ? '' : '.' + inputs.future)
  vi.stubGlobal('document', {
    getElementById: () => ({
      textContent: JSON.stringify({ [key]: packYears(name) })
    })
  })
  const years = await openYears(siteOfDeclaration(house).climateZone, inputs.future, 'closest')
  vi.unstubAllGlobals()
  return loadClimate({
    location: siteOf(house),
    ...(inputs.example === 'shell' ? { thBC: { ...years.thBC, bbioOnly: true } } : { thBC: years.thBC, thD: years.thD })
  })
}

export async function yearOf(patch) {
  const inputs = { ...defaults, ...patch },
    house = declare(inputs),
    shell = inputs.example === 'shell'
  const { hours, ...report } = await simulate(prepare(house, await openClimate(inputs, house)), {
    hours: 'all',
    heatBudget: true,
    heatBudgetDays: Array.from({ length: 8760 }, (_, hour) => legal(hour)[0])
  })
  return { inputs, house, report, curves: curvesOf(hours), shell, hours }
}

export const total = list => list.reduce((acc, value) => acc + value, 0),
  everyMonth = Array.from({ length: 12 }, (_, i) => i)

const known = new Map()
/** The same year without its 8,760 records, which are large: its curves and its report, calculated once in a file. */
export function leanYear(patch) {
  const key = JSON.stringify({ ...defaults, ...patch })
  if (!known.has(key))
    known.set(
      key,
      yearOf(patch).then(run => ({ ...run, hours: undefined }))
    )
  return known.get(key)
}
