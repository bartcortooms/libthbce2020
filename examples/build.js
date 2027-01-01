import { build } from 'vite'
import { createHash } from 'node:crypto'
import { availableParallelism } from 'node:os'
import process from 'node:process'
import { Worker } from 'node:worker_threads'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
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
/** Where the scripts of the studio find what both of them need, and what the page has for the code that comes later. */
const shared = 'AtelierShared',
  ofPage = 'AtelierPage'
/** Code of the page that comes when it is asked for: `import()` of this file. It is a part, as the weather is (pieces.ts). */
const later = 'each-change-view'
/**
 * The page and its worker both hold the library and much of the Atelier. The file carries that part once, as a script of
 * its own: the page runs it, and the worker gets its text before its own (studio-worker-factory.ts).
 * What the page imports later is a script of its own too.
 * A split bundle comes as modules, which a page opened from disk may not load, so each part becomes a plain script.
 */
async function studioScripts() {
  const { output } = await split({
      input: { studio: 'examples/studio.ts', worker: 'examples/studio-worker.ts' },
      // The page gives to the code that comes later what both use.
      preserveEntrySignatures: 'allow-extension',
      output: {
        format: 'es',
        chunkFileNames: ({ isDynamicEntry }) => (isDynamicEntry ? '[name].js' : 'shared.js'),
        entryFileNames: '[name].js'
      }
    }),
    parts = Object.fromEntries(output.map(part => [part.fileName, part.code]))
  if (Object.keys(parts).sort().join() !== [later + '.js', 'shared.js', 'studio.js', 'worker.js'].join())
    throw new Error('Expected the studio, its worker, one shared part and one for later, not ' + Object.keys(parts))
  const asked = new RegExp('import\\((["\'`])\\./' + later + '\\.js\\1\\)', 'g')
  if (parts['studio.js'].match(asked)?.length !== 1) throw new Error('The studio asks for ' + later + ' in another way')
  parts['studio.js'] = parts['studio.js'].replace(asked, `AtelierCode("${later}")`)
  const script = async name => {
    const { output } = await split(
      {
        input: name,
        external: ['./shared.js', './studio.js'],
        output: {
          format: 'iife',
          name: { 'shared.js': shared, 'studio.js': ofPage, [later + '.js']: 'AtelierPart' }[name],
          globals: id => (id.endsWith('studio.js') ? ofPage : shared)
        }
      },
      { name: 'parts', enforce: 'pre', resolveId: id => (id === name ? id : null), load: id => parts[id] }
    )
    if (name !== 'shared.js' && !new RegExp(`\\([^()]*\\b${shared}\\b[^()]*\\);?\\s*$`).test(output[0].code))
      throw new Error(name + ' does not get the shared part')
    return output[0].code
  }
  const [common, page, worker, last] = await Promise.all(
    ['shared.js', 'studio.js', 'worker.js', later + '.js'].map(script)
  )
  // It stands in a script of the offline file, and may not end that.
  return { common, page, worker, last: last.replace(/<\/script/gi, '<\\/script') }
}
async function split(rollupOptions, ...plugins) {
  const result = await build({
    configFile: false,
    plugins: [engineElsewhere, ...plugins],
    logLevel: 'warn',
    build: {
      target: 'es2022',
      write: false,
      modulePreload: false,
      rollupOptions: { preserveEntrySignatures: 'strict', ...rollupOptions }
    }
  })
  return [result].flat()[0]
}
/** The code that makes the years of a zone from the packed weather, by itself. */
async function weatherCode() {
  const { output } = await split({ input: 'examples/studio/weather.ts', output: { format: 'es' } })
  return output.map(part => part.code).join('\n')
}
/** The code that makes the years shown at opening (known-years.js) with all that it uses, and nothing else of the page. */
async function yearsCode() {
  const { output } = await split({ input: 'examples/known-years.js', external: /^node:/, output: { format: 'es' } })
  return output
    .map(part => part.fileName + part.code)
    .sort()
    .join('\n')
}
const asScript = (code, id) => `<script${id ? ` id="${id}"` : ''}>${code.replace(/<\/script/gi, '<\\/script')}</script>`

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
/** The typeface of the formulas is not in the website: the browser fetches each file when a formula needs it. */
const ofFormulas = ([family]) => family === 'Source Serif 4'
async function fonts(some, sourceOf = data => `data:font/woff2;base64,${data.toString('base64')}`) {
  const rules = await Promise.all(
    some.map(async ([family, file, style, weight, extra, range]) => {
      const data = await readFile('examples/studio/fonts/' + file + '.woff2')
      return (
        `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};${extra}font-display:swap;` +
        `src:url(${sourceOf(data, file)}) format("woff2");unicode-range:${range}}`
      )
    })
  )
  return (
    `/* ${[...new Set(some.map(([family]) => family))].join(' and ')}, SIL Open Font License 1.1. See examples/studio/fonts. */\n` +
    rules.join('\n')
  )
}

/**
 * `head` stands before the style, which is long: who shows a link may read only the beginning of a page. `inline` stands
 * before the script of the page and `after` behind it: the page works before `after` has come.
 */
async function page(
  name,
  templateName,
  { code, inline = '', after = '', prepare = style => style, head = '', file = name + '.html' } = {}
) {
  const template = await readFile('examples/' + templateName + '.html', 'utf8')
  const style = await prepare(await readFile('examples/' + name + '.css', 'utf8'))
  const html = template
    .replace('</head>', () => '<!--\n' + notice + '-->\n</head>')
    .replace(/<link [^>]*href="\.\/\w+\.css"[^>]*>/, () => head + '<style>' + style + '</style>')
    .replace('<script type="module" src="./' + sourceOf(name) + '"></script>', '')
    .replace('</body>', () => inline + asScript(code) + after + '</body>')
  if (/<script [^>]*src=|<link [^>]*\.css/.test(html))
    throw new Error(name + ' still loads an external script or stylesheet.')
  await writeFile('dist/' + file, html)
}

await page('lab', 'index', { code: await bundle('lab') })
const scripts = await studioScripts(),
  worker = JSON.stringify(scripts.worker).replaceAll('<', '\\u003c'),
  /** The code that calculates, whole. The page opens the weather for its worker, so that code is in neither of the two scripts. */
  calculating = scripts.common + worker + (await weatherCode())
const embedded = await fonts(faces.filter(face => !ofFormulas(face)))
const licences = await Promise.all(
  ['Figtree', 'BricolageGrotesque', 'SourceSerif4'].map(face =>
    readFile('examples/studio/fonts/OFL-' + face + '.txt', 'utf8')
  )
)
/**
 * What the website loads when it is needed, as text by the name that examples/studio/pieces.ts asks for. The offline file
 * carries all of it. The open typical years are packed for each zone: today is one part, because a visitor needs it at the
 * first change, and the three warmer climates are another, because the list of climates needs them together.
 */
const zones = Object.keys(JSON.parse(await readFile('examples/weather/provenance.json', 'utf8')))
const sets = zones.flatMap(zone => [
  [zone + '.now', zone],
  ...['2c', '27c', '4c'].map(level => [zone + '.' + level, zone + '.' + level])
])
const packed = Object.fromEntries(sets.map(([key, file]) => [key, packYears(file)]))
const parts = Object.fromEntries(
  zones.flatMap(zone =>
    [
      ['now', ['now']],
      ['future', ['2c', '27c', '4c']]
    ].map(([name, levels]) => [
      `weather-${zone}-${name}`,
      JSON.stringify(Object.fromEntries(levels.map(level => [zone + '.' + level, packed[zone + '.' + level]])))
    ])
  )
)
/** The engine of the fast calculation, for figures beside a choice: docs/fast.md. */
parts['fast-engine'] = gzipSync(await readFile('fast/thbce.wasm'), { level: 9 }).toString('base64')
parts[later] = scripts.last
const weather = JSON.stringify(packed)
const carried = Object.entries(parts)
  .map(([name, text]) => `<script id="${name}" type="application/json">${text}</script>`)
  .join('')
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
        workerData: { parts }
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
 * They are kept in `dist` under a digest of both: only a change of either calculates them again, and a change of words
 * elsewhere on the page does not.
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
  const code = await yearsCode(),
    digest = houses => createHash('sha256').update(code).update(weather).update(JSON.stringify(houses)).digest('hex'),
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
const madeBy = createHash('sha256').update(calculating).update(weather).digest('hex').slice(0, 16)
const known = Object.entries({ 'known-results': results, 'example-study': study, 'opening-year': opening })
  .map(
    ([id, data]) =>
      `<script id="${id}" type="application/json" data-build="${madeBy}">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
  )
  .join('')
/** The icon of the tab. It stands in the page, so the offline file has it too. */
const icon = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(
  (await readFile('examples/studio/site/icon.svg', 'utf8')).trim()
)}">\n`
/** The page without its parts. Both files below are this one, and only its list says that the parts are elsewhere. */
const studio = ({ file, list = '', own = '', formulas, head = '' }) =>
  page('studio', 'studio', {
    file,
    head: icon + head,
    code: scripts.page,
    inline: list + known + asScript(scripts.common, 'studio-shared'),
    // The house of the opening needs none of it.
    after:
      `<style>${formulas}</style>` +
      '<script id="studio-worker" type="application/json">' +
      worker +
      '</script>' +
      own +
      notices,
    prepare: style => style.replace('/*@fonts*/', () => embedded).replace('/*@palette*/', cssVariables)
  })
/** One file with everything, for use from disk without a network. */
await studio({ file: 'studio.html', own: carried, formulas: await fonts(faces.filter(ofFormulas)) })

/**
 * The website: the page, with its parts beside it. The name of a part holds the digest of its content. So one that did not
 * change is still there after an update, also for a page that was opened before it, and comes from the cache of the browser.
 */
const site = 'dist/site/'
await rm(site, { recursive: true, force: true })
await mkdir(site, { recursive: true })
const list = { offline: { at: 'studio.html' } }
const digestOf = data => createHash('sha256').update(data).digest(),
  named = (name, data, kind) => `${name}.${digestOf(data).toString('hex').slice(0, 12)}.${kind}`
for (const [name, text] of Object.entries(parts)) {
  const at = named(name, text, text.startsWith('{') ? 'json' : 'txt')
  list[name] = { at, integrity: 'sha256-' + digestOf(text).toString('base64') }
  await writeFile(site + at, text)
}
const beside = []
const formulas = await fonts(faces.filter(ofFormulas), (data, file) => {
  const at = named(file, data, 'woff2')
  beside.push(writeFile(site + at, data))
  return at
})
/** Where the website is published. Who shows a link to it asks for the picture by its whole address. */
const address = 'https://bartcortooms.github.io/libthbce2020/'
/** What only the website says of itself: the card of a link to it, and its icon on the screen of a phone. */
async function forLinks() {
  const [picture, phone] = await Promise.all(
    ['link-picture', 'icon-180'].map(async name => {
      const data = await readFile(`examples/studio/site/${name}.png`),
        at = named(name, data, 'png')
      beside.push(writeFile(site + at, data))
      // A PNG begins with its width and height.
      return { at, width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
    })
  )
  const card = {
    'og:url': address,
    'og:locale': 'fr_FR',
    'og:image': address + picture.at,
    'og:image:type': 'image/png',
    'og:image:width': picture.width,
    'og:image:height': picture.height,
    'og:image:alt':
      'Une maison dessinée. À gauche la chaleur qui y entre, à droite celle qui en sort, en bandes de couleur.'
  }
  return (
    Object.entries(card)
      .map(([property, content]) => `<meta property="${property}" content="${content}">\n`)
      .join('') +
    '<meta name="twitter:card" content="summary_large_image">\n' +
    `<link rel="apple-touch-icon" href="${phone.at}">\n`
  )
}
const head = await forLinks()
await Promise.all(beside)
await studio({
  file: 'site/index.html',
  head,
  formulas,
  list: '<script id="parts" type="application/json">' + JSON.stringify(list) + '</script>'
})
