// Compare imported RE2020 study files with the results the official engine wrote for them.
//
//   node benchmarks/rsee.js [--automatic=<lux>,<high °C>,<low °C>] [--clock=<0|1>] <weather directory> <study or case>...
//
// --automatic supplies the controller settings of automatically managed shutters to files which
// do not hold them (see docs/rsee.md). --clock replaces the clock type the file gives these
// shutters, to measure what the day and night distinction changes. Both are experiments: neither
// value comes from the method or from a study.
//
// Each study is a full RSEE export (input and results in one file) or a directory holding an engine
// input `input.xml` and its results `output.xml` or `dossier/output.xml`. The weather directory
// holds the conventional years as `<zone>_Th-BC.csv`. Neither the studies nor the weather belong
// in this repository: the weather is licensed for regulatory calculation only and study files
// name people. Without arguments, or when a path is absent, the script says so and stops.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { compileBioclimatic, importRsee, inspectRsee, loadClimate, rseeResults, simulate, siteOf } from '../dist/index.js'

const flags = Object.fromEntries(process.argv.slice(2).filter(item => item.startsWith('--')).map(item => item.slice(2).split('=')))
const [weather, ...studies] = process.argv.slice(2).filter(item => !item.startsWith('--'))
const [eclimAutoLux, tophLimHighC, tophLimLowC] = (flags.automatic ?? '').split(',').map(Number)
const options = flags.automatic ? { automaticProtection: { eclimAutoLux, tophLimHighC, tophLimLowC } } : {}
if (!weather || !studies.length || !existsSync(weather)) {
  console.log('Skipped: give a directory of conventional weather files and at least one study file or case directory.')
  process.exit(0)
}

const climates = new Map()
function climate(site) {
  const file = join(weather, site.zone + '_Th-BC.csv')
  if (!existsSync(file)) return
  const key = JSON.stringify(site)
  if (!climates.has(key)) climates.set(key, loadClimate({ location: site,
    thBC: { csv: readFileSync(file, 'utf8'), source: 'Conventional RE2020 year, read locally', id: site.zone + '_Th-BC', bbioOnly: true } }))
  return climates.get(key)
}

const number = (value, digits = 1) => value === undefined ? '–' : value.toFixed(digits)
function row(name, official, computed) {
  const gap = official === undefined ? undefined : computed - official
  return `| ${name} | ${number(official)} | ${number(computed)} | ${gap === undefined ? '–' : (gap < 0 ? '−' : '+') + number(Math.abs(gap))} | ` +
    `${gap === undefined || Math.abs(official) < 0.05 ? '–' : (gap < 0 ? '−' : '+') + number(Math.abs(gap) / official * 100) + ' %'} |`
}

async function compare(label, xml, building, official) {
  let study
  try {
    study = importRsee(xml, { building, ...options })
  } catch (error) {
    return console.log(`\n### ${label}\n\nRefused: ${error.code ?? error.message}`)
  }
  const { declaration, report } = study, site = siteOf(declaration)
  if (flags.clock !== undefined) for (const bay of declaration.building.envelope.windows) if (bay.gpmControl === 'auto') bay.gpmClockType = Number(flags.clock)
  const file = official ?? report.fileResults
  const weatherYear = await climate(site)
  if (!weatherYear) return console.log(`\n### ${label}\n\nSkipped: no ${site.zone}_Th-BC.csv in the weather directory.`)
  const result = await simulate(compileBioclimatic(declaration, weatherYear))
  if (result.bbio?.status !== 'computed') return console.log(`\n### ${label}\n\nNot computed: ${result.bbio?.status}`)
  const { annualEnergy, referenceSurface } = result.bbio.detail, area = referenceSurface.value
  console.log(`\n### ${label}\n\n${site.zone}, ${number(area, 0)} m², engine ${report.engineVersion}, conventional Th-BC weather.`)
  // What the import report says of this comparison: the lines which can change a Th-B result.
  const way = item => item.direction ? ' (' + Object.entries(item.direction).map(([need, sign]) => need + ' ' + sign).join(', ') + ' here)' : ' (direction unknown)'
  const expected = report.verdict.differences.map(item => item.code + (item.count ? ' × ' + item.count : '') + way(item))
  if (flags.clock !== undefined) expected.push('clock type replaced by ' + flags.clock)
  console.log(expected.length ? 'A difference is expected: ' + expected.join(', ') + '.' : 'Every input which enters the Th-B calculation was read.')
  if (report.unrecognised.length) console.log('Not recognised: ' + report.unrecognised.map(item => `${item.name} × ${item.count}`).join(', ') + '.')
  console.log('\n| Indicator | Official | Computed | Difference | Relative |\n| --- | ---: | ---: | ---: | ---: |')
  console.log(row('Bbio (points)', file?.bbio, result.bbio.value))
  console.log(row('Heating need (kWh/m²)', file?.heatingKWhM2, annualEnergy.heating / 1000 / area))
  console.log(row('Cooling need (kWh/m²)', file?.coolingKWhM2, annualEnergy.cooling / 1000 / area))
  console.log(row('Lighting need (kWh/m²)', file?.lightingKWhM2, annualEnergy.lighting / 1000 / area))
  if (!file?.monthly) return
  const months = (name, theirs, key) => console.log(`| ${name} | ` + result.months.map((month, i) =>
    `${number(theirs[i])} / ${number(month.bbio[key] / area)}`).join(' | ') + ' |')
  console.log('\nMonthly needs, official / computed (kWh/m²):\n\n| | ' + result.months.map(month => month.month).join(' | ') + ' |\n| --- |' + ' ---: |'.repeat(12))
  months('Heating', file.monthly.heatingKWhM2, 'heatingKWh')
  months('Cooling', file.monthly.coolingKWhM2, 'coolingKWh')
  months('Lighting', file.monthly.lightingKWhM2, 'lightingKWh')
}

for (const [index, path] of studies.entries()) {
  // Cases are numbered in argument order: a path can name a project.
  const label = 'Study ' + (index + 1)
  if (!existsSync(path)) {
    console.log(`\n### ${label}\n\nSkipped: not found.`)
    continue
  }
  if (statSync(path).isDirectory()) {
    const input = join(path, 'input.xml'), output = [join(path, 'dossier', 'output.xml'), join(path, 'output.xml')].find(existsSync)
    if (!existsSync(input)) console.log(`\n### ${label}\n\nSkipped: no input.xml.`)
    else await compare(label, readFileSync(input, 'utf8'), undefined, output && rseeResults(readFileSync(output, 'utf8')))
    continue
  }
  const xml = readFileSync(path, 'utf8')
  for (const building of inspectRsee(xml).buildings)
    if (building.importable) await compare(`${label}, building ${building.position + 1}`, xml, building.position)
    else console.log(`\n### ${label}, building ${building.position + 1}\n\nNot imported: ${building.refusal.code}`)
}
