import { build } from 'vite'
import { createHash } from 'node:crypto'
import { availableParallelism } from 'node:os'
import process from 'node:process'
import { Worker } from 'node:worker_threads'
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { cssVariables } from './studio/color.ts'
import { packYears } from './weather/pack.js'

// The Atelier is TypeScript. Vite takes the types out for the page; here Node does, when it loads the modules it needs.
const sourceOf = name => name + (name === 'lab' ? '.js' : '.ts')
const notice = await readFile('LICENSE', 'utf8')

/** The page carries the engine of the fast calculation itself, packed. Its module would put it in the script as it is. */
const engineElsewhere = {
  name: 'engine-elsewhere',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/fast/index.js')) return
    const address = "new URL('./thbce.wasm', import.meta.url)"
    if (!code.includes(address)) throw new Error('fast/index.js names its engine in another way')
    return { code: code.replace(address, 'undefined'), map: null }
  }
}
async function bundle(name) {
  const result = await build({
    configFile: false,
    plugins: [engineElsewhere],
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

// The studio embeds its three open-licence typefaces so the page still works from disk, offline.
const faces = [
  [
    'Figtree',
    'figtree-latin',
    'normal',
    '400 700',
    '',
    'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2190-2193, U+2212, U+2215, U+2248, U+2264-2265'
  ],
  [
    'Bricolage Grotesque',
    'bricolage-latin',
    'normal',
    '400 700',
    '',
    'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2190-2193, U+2212, U+2215, U+2248, U+2264-2265'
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
    '/* Figtree, Bricolage Grotesque and Source Serif 4, SIL Open Font License 1.1. See examples/studio/fonts. */\n' +
    rules.join('\n')
  )
}

/** `inline` stands before the script of the page and `after` behind it: the page works before `after` has come. */
async function page(name, templateName, { inline = '', after = '', prepare = style => style } = {}) {
  const template = await readFile('examples/' + templateName + '.html', 'utf8')
  const style = await prepare(await readFile('examples/' + name + '.css', 'utf8'))
  const code = await bundle(name)
  const html = template
    .replace('</head>', () => '<!--\n' + notice + '-->\n</head>')
    .replace(/<link [^>]*href="\.\/\w+\.css"[^>]*>/, () => '<style>' + style + '</style>')
    .replace('<script type="module" src="./' + sourceOf(name) + '"></script>', '')
    .replace(
      '</body>',
      () => inline + '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>' + after + '</body>'
    )
  if (/<script [^>]*src=|<link [^>]*\.css/.test(html))
    throw new Error(name + ' still loads an external script or stylesheet.')
  await writeFile('dist/' + name + '.html', html)
}

await page('lab', 'index')
const worker = JSON.stringify(await bundle('studio-worker')).replaceAll('<', '\\u003c')
const embedded = await fonts()
const licences = await Promise.all(
  ['Figtree', 'BricolageGrotesque', 'SourceSerif4'].map(face =>
    readFile('examples/studio/fonts/OFL-' + face + '.txt', 'utf8')
  )
)
// The open typical years are packed in the page and opened in the browser, one zone at a time.
const zones = Object.keys(JSON.parse(await readFile('examples/weather/provenance.json', 'utf8')))
const sets = zones.flatMap(zone => [
  [zone + '.now', zone],
  ...['2c', '27c', '4c'].map(level => [zone + '.' + level, zone + '.' + level])
])
const packed = Object.fromEntries(sets.map(([key, file]) => [key, packYears(file)]))
/** The engine of the fast calculation, for figures beside a choice: docs/fast.md. */
const engine =
  '<script id="fast-engine" type="text/plain">' +
  gzipSync(await readFile('fast/thbce.wasm'), { level: 9 }).toString('base64') +
  '</script>'
const weather = '<script id="open-weather" type="application/json">' + JSON.stringify(packed) + '</script>'
// What others wrote and the page carries comes with its licence: the typefaces, and the libraries that draw the model and
// keep its words and controls up to date.
licences.push('three.js\n' + (await readFile('node_modules/three/LICENSE', 'utf8')))
licences.push(
  'Radix Themes, whose scales and controls the page follows\n' +
    (await readFile('examples/studio/RADIX-LICENSE.txt', 'utf8'))
)
licences.push('Preact\n' + (await readFile('node_modules/preact/LICENSE', 'utf8')))
const notices = '<script type="text/plain" id="licenses">' + licences.join('\n') + '</script>'

/** Years side by side: one less than the processors, and no more than four, so that the computer stays usable. A workflow has its machine to itself. */
const threads = process.env.CI ? availableParallelism() : Math.max(1, Math.min(4, availableParallelism() - 1))
/** Gives every task to the first free thread. `done` hears of each year as it comes. */
function calculate(tasks, done) {
  const queue = [...tasks]
  return Promise.all(
    Array.from({ length: Math.min(threads, queue.length) }, () => {
      const thread = new Worker(new URL('./known-years.js', import.meta.url), {
        workerData: { weather: JSON.stringify(packed) }
      })
      return new Promise((resolve, reject) => {
        const next = () => (queue.length ? thread.postMessage(queue.shift()) : resolve())
        thread.on('error', reject)
        thread.on('message', answer => {
          done(answer)
          next()
        })
        next()
      }).finally(() => thread.terminate())
    })
  )
}
/**
 * The page opens with the year of its example house and with the effect of every setting of it. They are whole-year runs
 * of the code and weather in this very page, so they are made here, with it.
 * They are kept in `dist` under a digest of both: only a change of either calculates them again.
 */
async function knownResults() {
  const { declare, describedInputs, exampleStudy } = await import('./studio/model.ts')
  const { example } = await import('./studio/example-house.ts')
  const { exampleFile } = await import('./studio/example-file.ts')
  const { bothEnds } = await import('./studio/ends.ts')
  const { settingsOf, possible, signature } = await import('./studio/options.ts')
  const wanted = new Map(
    // The example house, and the one that a visitor starts to describe.
    [example, describedInputs({})]
      .flatMap(home => [
        home,
        // A choice such as automatic shutters stands for two years.
        ...settingsOf(home).flatMap(key => possible(key, home).flatMap(item => bothEnds({ ...home, ...item.patch })))
      ])
      .map(inputs => [signature(inputs), inputs])
  )
  const digest = houses =>
      createHash('sha256').update(worker).update(weather).update(JSON.stringify(houses)).digest('hex'),
    id = digest([...wanted].map(([name, inputs]) => [name, declare(inputs)])),
    studyId = digest(exampleFile()),
    file = 'dist/known-results.json'
  const kept = await readFile(file, 'utf8').then(JSON.parse, () => undefined),
    // An interrupted build keeps what it had.
    results = kept?.id === id ? kept.results : {},
    study = kept?.studyId === studyId ? kept.study : undefined,
    opening = kept?.id === id ? kept.opening : undefined,
    made = { id, results, studyId, study, opening }
  const tasks = [
    ...(opening ? [] : [{ kind: 'opening', inputs: example }]),
    ...(study ? [] : [{ kind: 'study', inputs: exampleStudy }]),
    ...[...wanted].filter(([name]) => !results[name]).map(([name, inputs]) => ({ kind: 'figures', name, inputs }))
  ]
  if (!tasks.length) return made
  let count = 0
  console.log(`Calculating the ${tasks.length} years shown at opening`)
  await calculate(tasks, ({ kind, name, made: year }) => {
    if (kind === 'figures') results[name] = year
    else made[kind] = year
    if (++count % 25 === 0) console.log(`${count} of ${tasks.length}`)
  })
  // Whichever thread was first, the page is the same.
  made.results = Object.fromEntries([...wanted.keys()].map(name => [name, results[name]]))
  await writeFile(file, JSON.stringify(made))
  return made
}
const { results, study, opening } = await knownResults()
/** The code and weather that made the years: a year kept by a browser is only used by the page that made it. */
const madeBy = createHash('sha256').update(worker).update(weather).digest('hex').slice(0, 16)
const known = Object.entries({ 'known-results': results, 'example-study': study, 'opening-year': opening })
  .map(
    ([id, data]) =>
      `<script id="${id}" type="application/json" data-build="${madeBy}">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
  )
  .join('')
await page('studio', 'studio', {
  inline: known,
  // More than two thirds of the file, and the house of the opening needs none of it.
  after: '<script id="studio-worker" type="application/json">' + worker + '</script>' + weather + engine + notices,
  prepare: style => style.replace('/*@fonts*/', () => embedded).replace('/*@palette*/', cssVariables)
})
