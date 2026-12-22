// Serve just the two built pages. Inputs and weather always stay in the browser.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const studio = await readFile(new URL('../dist/studio.html', import.meta.url))
const lab = await readFile(new URL('../dist/lab.html', import.meta.url))
const routes = new Map([
  ['/', studio],
  ['/studio.html', studio],
  ['/lab.html', lab]
])
const host = '127.0.0.1'
const server = createServer((request, response) => {
  const page = routes.get(request.url.split('?', 1)[0])
  if (!page) return response.writeHead(404).end()
  if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405, { Allow: 'GET, HEAD' }).end()
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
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
