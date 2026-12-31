// The page brings the year of its first house, packed (examples/studio/opening.ts). Everything it says must be what it
// says when it calculates that year itself: a number that was rounded to save room would show in some hour.
import { afterAll, beforeAll, expect, it } from 'vitest'
import { chromium } from 'playwright'
import { openSite } from './site.js'

const site = await openSite(),
  { address } = site
let browser
beforeAll(async () => {
  browser = await chromium.launch()
})
afterAll(async () => {
  await browser?.close()
  site.close()
})

const calculated = page =>
  page.waitForFunction(
    () => document.body.dataset.stale === 'false' && !document.querySelector('.absent.first'),
    null,
    { timeout: 60000 }
  )
/** The words of the three figures: the whole year, three days, and the hours of half a day one by one. */
async function read(language, stored) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }),
    page = await context.newPage(),
    said = {}
  page.setDefaultTimeout(20000)
  if (!stored)
    await page.addInitScript(() => {
      const find = Document.prototype.getElementById
      Document.prototype.getElementById = function (id) {
        return id === 'opening-year' ? null : find.call(this, id)
      }
    })
  await page.goto(address)
  await calculated(page)
  if (language === 'en') await page.getByRole('button', { name: 'EN', exact: true }).click()
  /** After `steps` of an hour each, what the pictures and the year say, the words inside the drawings and the bubbles too. */
  const words = steps =>
    page.evaluate(async steps => {
      const all = []
      for (let i = 0; i <= steps; i++) {
        if (i) document.querySelector('[data-key="step1"]').click()
        for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame)
        const drawn = [...document.querySelectorAll('svg text, svg title')].map(node => node.textContent)
        all.push(
          document.querySelector('#tabs').innerText,
          document.querySelector('#stage').innerText,
          drawn.join(' | ')
        )
      }
      return all
    }, steps)
  for (const fig of ['bbio', 'dh', 'cep']) {
    await page.locator('#tab-' + fig).click()
    said[fig + ', year'] = await words(0)
    await page.locator('[data-key="width-days"]').click()
    said[fig + ', days'] = await words(0)
    await page.locator('[data-key="width-hour"]').click()
    said[fig + ', hours'] = await words(12)
    await page.locator('[data-key="width-year"]').click()
  }
  await context.close()
  return said
}

for (const language of ['fr'])
  it('says of its first house what it calculates itself, ' + language, { timeout: 120000 }, async () => {
    const [stored, own] = [await read(language, true), await read(language, false)]
    expect(own['bbio, hours'].length).toBe(3 * 13)
    // The hours are really stepped through.
    expect(new Set(own['bbio, hours']).size).toBeGreaterThan(13)
    expect(stored).toEqual(own)
  })
