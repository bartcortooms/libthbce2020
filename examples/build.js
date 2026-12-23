import { build } from 'vite'
import { createHash } from 'node:crypto'
import process from 'node:process'
import { readFile, writeFile } from 'node:fs/promises'
import { cssVariables } from './studio/color.ts'

// The Atelier is TypeScript. Vite takes the types out for the page; here Node does, when it loads the modules it needs.
const sourceOf = name => name + (name === 'lab' ? '.js' : '.ts')
const notice = await readFile('LICENSE', 'utf8')

async function bundle(name) {
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    build: {
      target: 'es2022',
      write: false,
      lib: { entry: 'examples/' + sourceOf(name), name: 'ThermalLab', formats: ['iife'] }
    }
  })
  const { output } = result[0]
  if (output.length !== 1 || output[0].type !== 'chunk') throw new Error('Expected one standalone script for ' + name)
  return output[0].code
}

// The studio embeds its two open-licence typefaces so the page still works from disk, offline.
const faces = [
  [
    'IBM Plex Sans',
    'plex-latin',
    'normal',
    '100 700',
    '',
    'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215'
  ],
  [
    'Source Serif 4',
    'serif-latin',
    'normal',
    '200 900',
    '',
    'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215'
  ],
  [
    'Source Serif 4',
    'serif-latin-italic',
    'italic',
    '200 900',
    '',
    'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215'
  ],
  ['Source Serif 4', 'serif-greek', 'normal', '200 900', '', 'U+0370-03FF'],
  ['Source Serif 4', 'serif-greek-italic', 'italic', '200 900', '', 'U+0370-03FF']
]
async function fonts() {
  const rules = await Promise.all(
    faces.map(async ([family, file, style, weight, extra, range]) => {
      const data = (await readFile('examples/studio/fonts/' + file + '.woff2')).toString('base64')
      return (
        `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};${extra}font-display:swap;` +
        `src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`
      )
    })
  )
  return (
    '/* IBM Plex Sans and Source Serif 4, SIL Open Font License 1.1. See examples/studio/fonts. */\n' + rules.join('\n')
  )
}

async function page(name, templateName, inline = '', prepare = style => style) {
  const template = await readFile('examples/' + templateName + '.html', 'utf8')
  const style = await prepare(await readFile('examples/' + name + '.css', 'utf8'))
  const code = await bundle(name)
  const html = template
    .replace('</head>', () => '<!--\n' + notice + '-->\n</head>')
    .replace(/<link [^>]*href="\.\/\w+\.css"[^>]*>/, () => '<style>' + style + '</style>')
    .replace('<script type="module" src="./' + sourceOf(name) + '"></script>', '')
    .replace('</body>', () => inline + '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script></body>')
  if (/<script [^>]*src=|<link [^>]*\.css/.test(html))
    throw new Error(name + ' still loads an external script or stylesheet.')
  await writeFile('dist/' + name + '.html', html)
}

await page('lab', 'index')
const worker = JSON.stringify(await bundle('studio-worker')).replaceAll('<', '\\u003c')
const embedded = await fonts()
const licences = await Promise.all(
  ['IBMPlexSans', 'SourceSerif4'].map(face => readFile('examples/studio/fonts/OFL-' + face + '.txt', 'utf8'))
)
// The open typical years stay gzipped in the page and are unpacked in the browser, one zone at a time.
const zones = Object.keys(JSON.parse(await readFile('examples/weather/provenance.json', 'utf8')))
const sets = zones.flatMap(zone => [
  [zone + '.now', zone],
  ...['2c', '27c', '4c'].map(level => [zone + '.' + level, zone + '.' + level])
])
const packed = Object.fromEntries(
  await Promise.all(
    sets.map(async ([key, file]) => [
      key,
      {
        year: (await readFile('examples/weather/' + file + '.csv.gz')).toString('base64'),
        summer: (await readFile('examples/weather/' + file + '.summer.csv.gz')).toString('base64')
      }
    ])
  )
)
const weather = '<script id="open-weather" type="application/json">' + JSON.stringify(packed) + '</script>'
const fontNotice = '<script type="text/plain" id="font-licenses">' + licences.join('\n') + '</script>'

/** What the example study prints: the year of its house, as the file of a study gives it. */
const printedBy = ({ values, limits }, { detail }) => ({
  bbio: values.bbio,
  bbioMax: limits.bbio,
  dh: values.dh,
  dhMax: limits.dh,
  cep: values.cep,
  cepMax: limits.cep,
  cepNr: values.cepNr,
  cepNrMax: limits.cepNr,
  heatingKWhM2: detail.components.heatingNeeds,
  coolingKWhM2: detail.components.coolingNeeds,
  lightingKWhM2: detail.components.lightingNeeds
})
/**
 * The page opens with the effect of every setting of its example house. They are whole-year runs of the code and weather in this very page, so they are made here, with it.
 * They are kept in `dist` under a digest of both: only a change of either calculates them again.
 */
async function knownResults() {
  // The modules of the page unpack the weather from the document: here it is the text just packed.
  globalThis.document = {
    documentElement: {},
    getElementById: id => (id === 'open-weather' ? { textContent: JSON.stringify(packed) } : null)
  }
  const { siteOf, loadClimate, simulate } = await import('../dist/index.js')
  const { prepare } = await import('./studio/compile.ts')
  const { defaults, declare, describedInputs, exampleStudy, siteOfDeclaration } = await import('./studio/model.ts')
  const { openYears } = await import('./studio/weather.ts')
  const { settingsOf, possible, signature } = await import('./studio/options.ts')
  const { figuresOf } = await import('./studio/figures.ts')
  const wanted = new Map(
    // The example house, and the one that a visitor starts to describe.
    [defaults, describedInputs({})]
      .flatMap(home => [
        home,
        ...settingsOf(home).flatMap(key => possible(key, home).map(item => ({ ...home, ...item.patch })))
      ])
      .map(inputs => [signature(inputs), inputs])
  )
  const digest = houses =>
      createHash('sha256').update(worker).update(weather).update(JSON.stringify(houses)).digest('hex'),
    id = digest([...wanted].map(([name, inputs]) => [name, declare(inputs)])),
    studyId = digest(declare(exampleStudy)),
    file = 'dist/known-results.json'
  const kept = await readFile(file, 'utf8').then(JSON.parse, () => undefined)
  if (kept?.id === id && kept.studyId === studyId) return kept
  const climates = new Map()
  async function yearOf(inputs) {
    const house = declare(inputs),
      place = [siteOfDeclaration(house).climateZone ?? siteOfDeclaration(house).zone, inputs.future],
      key = JSON.stringify([siteOf(house), inputs.future])
    if (!climates.has(key))
      climates.set(key, await loadClimate({ location: siteOf(house), ...(await openYears(...place)) }))
    return simulate(prepare(house, climates.get(key)), {})
  }
  const results = kept?.id === id ? kept.results : {}
  for (const [name, inputs] of wanted) {
    if (results[name]) continue
    results[name] = figuresOf(await yearOf(inputs))
    process.stdout.write(`\rCalculating the years shown at opening: ${Object.keys(results).length} of ${wanted.size}`)
  }
  process.stdout.write('\n')
  const example = await yearOf(exampleStudy),
    made = { id, results, studyId, study: printedBy(figuresOf(example), example.bbio) }
  await writeFile(file, JSON.stringify(made))
  return made
}
const { results, study } = await knownResults()
const known = Object.entries({ 'known-results': results, 'example-study': study })
  .map(
    ([id, data]) =>
      `<script id="${id}" type="application/json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
  )
  .join('')
await page(
  'studio',
  'studio',
  fontNotice + weather + known + '<script id="studio-worker" type="application/json">' + worker + '</script>',
  style => style.replace('/*@fonts*/', () => embedded).replace('/*@palette*/', cssVariables)
)
