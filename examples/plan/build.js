// PROTOTYPE. Writes the plan editor as one offline page: node examples/plan/build.js [file]. Run `npm run build` first.
import { build } from 'vite'
import process from 'node:process'
import { readFile, writeFile } from 'node:fs/promises'
import { cssVariables } from '../studio/color.ts'

async function bundle(entry) {
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    build: { target: 'es2022', write: false, lib: { entry, name: 'Plan', formats: ['iife'] } }
  })
  return result[0].output[0].code
}
const base64 = async file => (await readFile(file)).toString('base64')
const face = async (family, file, style, weight) =>
  `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:swap;` +
  `src:url(data:font/woff2;base64,${await base64('examples/studio/fonts/' + file + '.woff2')}) format("woff2")}`
const fonts = await Promise.all([
  face('IBM Plex Sans', 'plex-latin', 'normal', '100 700'),
  face('Source Serif 4', 'serif-latin', 'normal', '200 900')
])
const studio = (await readFile('examples/studio.css', 'utf8'))
  .replace('/*@fonts*/', () => fonts.join('\n'))
  .replace('/*@palette*/', cssVariables)
const style = studio + (await readFile('examples/plan/plan.css', 'utf8'))
// One zone of weather is enough here: the department is another question of the form.
const weather = JSON.stringify({
  'H2b.now': {
    year: await base64('examples/weather/H2b.csv.gz'),
    summer: await base64('examples/weather/H2b.summer.csv.gz')
  }
})
const worker = JSON.stringify(await bundle('examples/studio-worker.ts')).replaceAll('<', '\\u003c')
const licences = await Promise.all(
  ['IBMPlexSans', 'SourceSerif4'].map(name => readFile('examples/studio/fonts/OFL-' + name + '.txt', 'utf8'))
)
const code = (await bundle('examples/plan/main.ts')).replace(/<\/script/gi, '<\\/script')
const html = (await readFile('examples/plan/index.html', 'utf8'))
  .replace('</head>', () => '<!--\n' + '' + '-->\n<style>' + style + '</style>\n</head>')
  .replace(
    '</body>',
    () =>
      `<script type="text/plain" id="font-licenses">${licences.join('\n')}</script>` +
      `<script id="open-weather" type="application/json">${weather}</script>` +
      `<script id="studio-worker" type="application/json">${worker}</script><script>${code}</script></body>`
  )
const file = process.argv[2] ?? 'dist/plan.html'
await writeFile(
  file,
  html.replace('<!--\n-->\n', () => '')
)
