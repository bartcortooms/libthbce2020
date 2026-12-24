// That the page also works in the engines of Firefox and Safari: it opens, calculates and draws the model under the sun.
// BROWSERS="firefox webkit" names them. Without it Chromium is taken, as in the rest of this folder.
import process from 'node:process'
import { URL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as playwright from 'playwright'

const address = new URL('../dist/studio.html', import.meta.url).href
/** The share of the canvas that has ink on it, and a sum that another light changes. */
const inkOf = canvas => {
  const { width, height } = canvas,
    { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
  let inked = 0,
    sum = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 200) inked++
    sum += (data[i] + data[i + 1] + data[i + 2]) * data[i + 3]
  }
  return { share: inked / (width * height), sum }
}

for (const name of (process.env.BROWSERS ?? 'chromium').split(' '))
  describe(name, () => {
    let browser
    beforeAll(async () => {
      browser = await playwright[name].launch()
    }, 60000)
    afterAll(() => browser?.close())
    for (const [width, height] of [
      [390, 844],
      [1280, 800]
    ])
      it(`${width} px: calculates, draws the house and lets the sun go round it`, { timeout: 120000 }, async () => {
        const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }),
          page = await context.newPage(),
          errors = []
        page.on('pageerror', error => errors.push(error.message))
        page.on('console', message => {
          if (message.type() === 'error') errors.push(message.text())
        })
        await page.goto(address)
        const calculated = () =>
          page.waitForFunction(
            () => document.body.dataset.stale === 'false' && !document.querySelector('.absent.first'),
            null,
            { timeout: 60000 }
          )
        await calculated()
        expect(await page.locator('#tab-bbio').innerText()).toMatch(/71,7/)
        const models = page.locator('.half canvas.model')
        expect(await models.count()).toBe(2)
        for (const model of await models.all()) expect((await model.evaluate(inkOf)).share).toBeGreaterThan(0.04)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

        await page.getByRole('button', { name: 'Une heure', exact: true }).click()
        const lit = new Set()
        await page.locator('#year-band').focus()
        for (let i = 0; i < 24; i++) {
          await page.keyboard.press('ArrowDown')
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
          lit.add((await page.locator('.heliodon canvas').evaluate(inkOf)).sum)
        }
        expect(lit.size).toBeGreaterThan(3)
        await page.getByRole('button', { name: 'EN', exact: true }).click()
        expect(await page.locator('.heliodon figcaption').innerText()).toMatch(/Follow the sun/)
        expect(errors).toEqual([])
        await context.close()
      })
  })
