// That the page also works in the engines of Firefox and Safari: it opens, calculates and draws the model under the sun.
// BROWSERS="firefox webkit" names them. Without it Chromium is taken, as in the rest of this folder.
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as playwright from 'playwright'
import { openSite } from './site.js'

const site = await openSite(),
  { address } = site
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

afterAll(() => site.close())

for (const name of (process.env.BROWSERS ?? 'chromium').split(' '))
  describe(name, () => {
    let browser
    beforeAll(async () => {
      // A machine without a graphics card: Firefox then leaves WebGL out, unless it is told not to.
      browser = await playwright[name].launch(
        name === 'firefox' ? { firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.disabled': false } } : {}
      )
    }, 60000)
    afterAll(() => browser?.close())
    // In Chromium the other files show the rest.
    for (const [width, height] of name === 'chromium'
      ? [[390, 844]]
      : [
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
        expect(await page.locator('#tab-bbio').innerText()).toMatch(/46,7/)
        // Asked of the browser itself, not of the page: without WebGL the house has to be there in lines.
        const drawsModels = await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
          models = page.locator('.half canvas.model')
        console.info(name, browser.version(), drawsModels ? 'with WebGL' : 'without WebGL')
        expect(await models.count()).toBe(drawsModels ? 2 : 0)
        expect(await page.locator('.half svg.house3d').count()).toBe(drawsModels ? 0 : 2)
        for (const model of await models.all()) expect((await model.evaluate(inkOf)).share).toBeGreaterThan(0.04)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

        if (width < 960) await page.locator('.yearLine').click()
        await page.getByRole('button', { name: 'Une heure', exact: true }).click()
        expect(await page.locator('.heliodon').count()).toBe(drawsModels ? 1 : 0)
        const lit = new Set()
        await page.locator('#year-band').focus()
        for (let i = 0; drawsModels && i < 24; i++) {
          await page.keyboard.press('ArrowDown')
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
          lit.add((await page.locator('.heliodon canvas').evaluate(inkOf)).sum)
        }
        if (drawsModels) expect(lit.size).toBeGreaterThan(3)
        await page.getByRole('button', { name: /^(EN|English)$/ }).click()
        if (drawsModels) expect(await page.locator('.heliodon figcaption').innerText()).toMatch(/Follow the sun/)
        // Without WebGL the drawing library says so, and nothing else goes wrong.
        expect(errors.filter(text => drawsModels || !text.startsWith('THREE.WebGLRenderer: '))).toEqual([])
        await context.close()
      })
  })
