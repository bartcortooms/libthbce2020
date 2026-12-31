// The website as visitors get it: `dist/site` behind a web server that compresses, as that of GitHub Pages does.
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { URL } from 'node:url'
import { gzipSync } from 'node:zlib'

const folder = new URL('../dist/site/', import.meta.url),
  types = { json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', woff2: 'font/woff2' }
/**
 * Gives the address of the page, and `asked`: the path and compressed size of every answer. `files` takes the place of a
 * file of the site by its path, or removes it with null.
 */
export async function openSite(files = {}) {
  const ready = new Map(),
    asked = [],
    read = async path => {
      if (files[path] === null) return
      return files[path] ?? (await readFile(new URL(path, folder)).catch(() => undefined))
    },
    server = createServer(async (request, answer) => {
      const path = new URL(request.url, 'http://site').pathname.slice(1) || 'index.html'
      if (!ready.has(path)) {
        const text = await read(path)
        ready.set(path, text && gzipSync(text))
      }
      const sent = ready.get(path)
      asked.push({ path, bytes: sent?.length ?? 0 })
      if (!sent) return answer.writeHead(404).end()
      answer.writeHead(200, {
        'content-type': types[path.split('.').pop()] ?? 'text/html; charset=utf-8',
        'content-encoding': 'gzip',
        'content-length': sent.length,
        'cache-control': 'max-age=600'
      })
      answer.end(sent)
    })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  return {
    address: `http://127.0.0.1:${server.address().port}/`,
    asked,
    /** Another publication: from now on these files. */
    publish(next) {
      files = next
      ready.clear()
    },
    close: () => server.close()
  }
}
