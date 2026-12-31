// Serve just the built website, its offline file and the lab. Inputs and weather files always stay in the browser.
import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'

const read = file => readFile(new URL('../dist/' + file, import.meta.url))
const routes = new Map([
  ['/', await read('site/index.html')],
  ['/studio.html', await read('studio.html')],
  ['/lab.html', await read('lab.html')]
])
for (const file of await readdir(new URL('../dist/site/', import.meta.url)))
  routes.set('/' + file, await read('site/' + file))
const host = '127.0.0.1',
  types = { json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', woff2: 'font/woff2' }
const server = createServer((request, response) => {
  const path = request.url.split('?', 1)[0],
    page = routes.get(path)
  if (!page) return response.writeHead(404).end()
  if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405, { Allow: 'GET, HEAD' }).end()
  response.writeHead(200, {
    'Content-Type': types[path.split('.').pop()] ?? 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': page.byteLength,
    'X-Content-Type-Options': 'nosniff'
  })
  response.end(request.method === 'HEAD' ? undefined : page)
})
server.once('error', error => {
  if (error.code !== 'EADDRINUSE') throw error
  server.listen(0, host)
})
server.once('listening', () => {
  const base = 'http://' + host + ':' + server.address().port
  console.log('Residential studio  ' + base + '/\n48-hour lab         ' + base + '/lab.html\nPress Ctrl+C to stop.')
})
server.listen(4174, host)
