// That the page stays light enough for a phone on an ordinary line. Both limits stand together: with a limit on size alone,
// the picture could come later in a smaller file. Raise one only on purpose, and say why.
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { URL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { chromium } from 'playwright'

const megabytes = 5,
  seconds = 3,
  megabitsPerSecond = 10

let html, sent, server, browser
beforeAll(async () => {
  // As the web server of the published page sends it.
  html = await readFile(new URL('../dist/studio.html', import.meta.url), 'utf8')
  sent = gzipSync(html)
  server = createServer((_, answer) => {
    answer.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-encoding': 'gzip',
      'content-length': sent.length
    })
    answer.end(sent)
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  browser = await chromium.launch()
})
afterAll(async () => {
  await browser?.close()
  server?.close()
})

it(`is a download of at most ${megabytes} MB`, () => {
  expect(sent.length / 1e6).toBeLessThanOrEqual(megabytes)
})

it('holds once what the page and its worker share', () => {
  const script = id => html.match(new RegExp(`<script id="${id}"[^>]*>(.*?)</script>`, 's'))[1],
    shared = script('studio-shared')
  expect(script('studio-worker').length).toBeLessThan(shared.length / 10)
  for (const part of [0.1, 0.5, 0.9]) {
    const from = Math.round(shared.length * part),
      sample = shared.slice(from, from + 300)
    // Two like functions of the library can hold the same 300 characters, so the shared code itself says how often to expect them.
    expect(html.split(sample).length).toBe(shared.split(sample).length)
  }
})

/** Seconds until the house of the opening is drawn, for a first visit with a phone. */
async function firstPicture() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  try {
    const page = await context.newPage(),
      line = await context.newCDPSession(page)
    await line.send('Network.enable')
    await line.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 40,
      downloadThroughput: (megabitsPerSecond * 1e6) / 8,
      uploadThroughput: 1e6 / 8
    })
    await page.addInitScript(() => {
      const look = () => {
        const canvas = document.querySelector('canvas')
        if (canvas?.width && document.body.dataset.stale === 'false' && !document.querySelector('.absent.first'))
          // The frame after this one has the drawing on screen.
          requestAnimationFrame(() => (window.pictureAt = performance.now()))
        else requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    })
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'commit' })
    return (await (await page.waitForFunction(() => window.pictureAt, null, { timeout: 30000 })).jsonValue()) / 1000
  } finally {
    await context.close()
  }
}
it(`shows its house within ${seconds} s at ${megabitsPerSecond} Mbit/s`, { timeout: 120000 }, async () => {
  // A busy machine only makes a load slower: the quickest of three says what the page needs.
  const loads = []
  while (loads.length < 3 && !(Math.min(...loads) <= seconds)) loads.push(await firstPicture())
  console.log('First picture after', loads.map(load => load.toFixed(2)).join(', '), 's')
  expect(Math.min(...loads)).toBeLessThanOrEqual(seconds)
})
