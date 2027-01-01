// That the page stays light enough for a phone on an ordinary line. Both limits stand together: with a limit on size alone,
// the picture could come later in a smaller file. Raise one only on purpose, and say why.
import { readFile } from 'node:fs/promises'
import { URL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { chromium } from 'playwright'
import { openSite } from './site.js'

/**
 * The page alone, and what a first visit downloads in all: with the weather of its house and the fast engine. The offline file has everything, also what the
 * website loads later, so it grows with every subject. No visitor waits for it, and its limit only finds what slipped in.
 */
const megabytes = { page: 3, website: 3.5, offline: 5.5 },
  seconds = 3.5,
  megabitsPerSecond = 10

let html, site, browser
beforeAll(async () => {
  html = await readFile(new URL('../dist/site/index.html', import.meta.url), 'utf8')
  site = await openSite()
  browser = await chromium.launch()
})
afterAll(async () => {
  await browser?.close()
  site?.close()
})

it(`is an offline file of at most ${megabytes.offline} MB`, async () => {
  const file = await readFile(new URL('../dist/studio.html', import.meta.url))
  expect(gzipSync(file).length / 1e6).toBeLessThanOrEqual(megabytes.offline)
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

it('has its icon inside, and on the website a picture for links', async () => {
  const folder = new URL('../dist/site/', import.meta.url),
    offline = await readFile(new URL('../dist/studio.html', import.meta.url), 'utf8'),
    // Who shows a link may read only the beginning.
    headOf = page => page.slice(0, page.indexOf('<style>')),
    icon = /<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,%3Csvg[^"]+">/
  expect(headOf(html)).toMatch(icon)
  expect(headOf(offline)).toMatch(icon)
  expect(headOf(offline)).not.toMatch(/og:image|twitter:|apple-touch-icon/)
  const said = name => headOf(html).match(new RegExp(`<meta property="${name}" content="([^"]+)">`))[1],
    [, file] = said('og:image').match(/^https:\/\/bartcortooms\.github\.io\/libthbce2020\/([\w.-]+\.png)$/),
    picture = await readFile(new URL(file, folder))
  expect([said('og:image:width'), said('og:image:height')].map(Number)).toEqual([
    picture.readUInt32BE(16),
    picture.readUInt32BE(20)
  ])
  expect(said('og:image:alt')).not.toBe('')
  const [, onPhone] = html.match(/<link rel="apple-touch-icon" href="([^"]+)">/)
  expect((await readFile(new URL(onPhone, folder))).readUInt32BE(16)).toBe(180)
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
    await page.goto(site.address, { waitUntil: 'commit' })
    return (await (await page.waitForFunction(() => window.pictureAt, null, { timeout: 30000 })).jsonValue()) / 1000
  } finally {
    await context.close()
  }
}
it(`downloads at most ${megabytes.website} MB for a first visit`, { timeout: 60000 }, async () => {
  const page = await browser.newPage(),
    before = site.asked.length,
    files = () => site.asked.slice(before)
  await page.goto(site.address)
  await expect.poll(() => files().length, { timeout: 30000 }).toBeGreaterThan(2)
  // Whatever else it might fetch has been asked for by then.
  await page.waitForLoadState('networkidle')
  expect(files()[0].bytes / 1e6).toBeLessThanOrEqual(megabytes.page)
  expect(files().reduce((sum, { bytes }) => sum + bytes, 0) / 1e6).toBeLessThanOrEqual(megabytes.website)
  await page.close()
})

it(`shows its house within ${seconds} s at ${megabitsPerSecond} Mbit/s`, { timeout: 120000 }, async () => {
  // A busy machine only makes a load slower: the quickest of three says what the page needs.
  const loads = []
  while (loads.length < 3 && !(Math.min(...loads) <= seconds)) loads.push(await firstPicture())
  console.log('First picture after', loads.map(load => load.toFixed(2)).join(', '), 's')
  expect(Math.min(...loads)).toBeLessThanOrEqual(seconds)
})
