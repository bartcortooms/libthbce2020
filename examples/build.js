import { build } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'

const notice = await readFile('LICENSE', 'utf8')

async function bundle(name) {
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    build: {
      target: 'es2022',
      write: false,
      lib: { entry: 'examples/' + name + '.js', name: 'ThermalLab', formats: ['iife'] }
    }
  })
  const { output } = result[0]
  if (output.length !== 1 || output[0].type !== 'chunk') throw new Error('Expected one standalone script for ' + name)
  return output[0].code
}

// The studio embeds its two open-licence typefaces so the page still works from disk, offline.
const faces = [
  ['IBM Plex Sans', 'plex-latin', 'normal', '100 700', '', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215'],
  ['Source Serif 4', 'serif-latin', 'normal', '200 900', '', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215'],
  ['Source Serif 4', 'serif-latin-italic', 'italic', '200 900', '', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215'],
  ['Source Serif 4', 'serif-greek', 'normal', '200 900', '', 'U+0370-03FF'],
  ['Source Serif 4', 'serif-greek-italic', 'italic', '200 900', '', 'U+0370-03FF']
]
async function fonts() {
  const rules = await Promise.all(faces.map(async ([family, file, style, weight, extra, range]) => {
    const data = (await readFile('examples/studio/fonts/' + file + '.woff2')).toString('base64')
    return `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};${extra}font-display:swap;` +
      `src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`
  }))
  return '/* IBM Plex Sans and Source Serif 4, SIL Open Font License 1.1. See examples/studio/fonts. */\n' + rules.join('\n')
}

async function page(name, templateName, inline = '', prepare = style => style) {
  const template = await readFile('examples/' + templateName + '.html', 'utf8')
  const style = await prepare(await readFile('examples/' + name + '.css', 'utf8'))
  const code = await bundle(name)
  const html = template
    .replace('</head>', () => '<!--\n' + notice + '-->\n</head>')
    .replace(/<link [^>]*href="\.\/\w+\.css"[^>]*>/, () => '<style>' + style + '</style>')
    .replace('<script type="module" src="./' + name + '.js"></script>', '')
    .replace('</body>', () => inline + '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script></body>')
  if (/<script [^>]*src=|<link [^>]*\.css/.test(html)) throw new Error(name + ' still loads an external script or stylesheet.')
  await writeFile('dist/' + name + '.html', html)
}

await page('lab', 'index')
const worker = JSON.stringify(await bundle('studio-worker')).replaceAll('<', '\\u003c')
const embedded = await fonts()
const viewStyles = await Promise.all(['guide', 'trace', 'inspect', 'simple'].map(name =>
  readFile('examples/studio/' + name + '.css', 'utf8')))
const licences = await Promise.all(['IBMPlexSans', 'SourceSerif4'].map(face =>
  readFile('examples/studio/fonts/OFL-' + face + '.txt', 'utf8')))
// The open typical years stay gzipped in the page and are unpacked in the browser, one zone at a time.
const zones = Object.keys(JSON.parse(await readFile('examples/weather/provenance.json', 'utf8')))
const sets = zones.flatMap(zone => [[zone + '.now', zone], ...['2c', '27c', '4c'].map(level => [zone + '.' + level, zone + '.' + level])])
const packed = Object.fromEntries(await Promise.all(sets.map(async ([key, file]) => [key, {
  year: (await readFile('examples/weather/' + file + '.csv.gz')).toString('base64'),
  summer: (await readFile('examples/weather/' + file + '.summer.csv.gz')).toString('base64')
}])))
const weather = '<script id="open-weather" type="application/json">' + JSON.stringify(packed) + '</script>'
const fontNotice = '<script type="text/plain" id="font-licenses">' + licences.join('\n') + '</script>'
await page('studio', 'studio', fontNotice + weather + '<script id="studio-worker" type="application/json">' + worker + '</script>',
  style => [style.replace('/*@fonts*/', () => embedded), ...viewStyles].join('\n'))
