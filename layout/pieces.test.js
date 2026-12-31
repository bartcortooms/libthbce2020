// The two forms of the page. The website loads its weather and the fast engine when it needs them: what happens when they do not come. And the
// offline file, opened from disk without a network. Every other file of this folder looks at the website.
import { readdir } from 'node:fs/promises'
import { URL } from 'node:url'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { chromium } from 'playwright'
import { openSite } from './site.js'

let browser
beforeAll(async () => {
  browser = await chromium.launch()
})
afterAll(() => browser?.close())

const calculated = page =>
  page.waitForFunction(
    () => document.body.dataset.stale === 'false' && !document.querySelector('.absent.first'),
    null,
    { timeout: 60000 }
  )
/** Opens a page and notes every address that it asks for. */
async function open(address, width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' }),
    page = await context.newPage(),
    asked = [],
    errors = []
  page.setDefaultTimeout(20000)
  page.on('request', request => asked.push(request.url()))
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(address)
  await calculated(page)
  return { context, page, asked, errors }
}
/** Chooses another option of a setting, by its place in the list. */
async function choose(page, setting, nth) {
  await page.evaluate(key => document.querySelector(`[data-key="set-${key}"]`).click(), setting)
  await page.locator('#aside .option:not(.blocked)').nth(nth).click()
}
const bbio = page => page.locator('#value-bbio').innerText()

it('the offline file changes a setting and a region from disk, without a network', { timeout: 120000 }, async () => {
  const { context, page, asked, errors } = await open(new URL('../dist/studio.html', import.meta.url).href)
  await context.setOffline(true)
  const first = await bbio(page)
  await choose(page, 'wall', 0)
  await calculated(page)
  const changed = await bbio(page)
  expect(changed).not.toBe(first)
  await page.locator('#aside .back').first().click()
  await choose(page, 'zone', 7)
  await calculated(page)
  expect(await bbio(page)).not.toBe(changed)
  expect(asked.filter(address => !/^(file|blob|data):/.test(address))).toEqual([])
  // It has no other file to offer, and a link made from it leads to the website and holds no local path.
  expect(await page.locator('#source a[download]').count()).toBe(0)
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } })
  )
  await page.getByRole('button', { name: 'Copier le lien', exact: true }).click()
  expect(await page.locator('.answer textarea').inputValue()).toMatch(/^https:\/\/(?!.*file:)[^#]+\/#.{20,}$/)
  expect(errors).toEqual([])
  await context.close()
})

it(
  'the website fetches the weather of one place, and says when another does not come',
  { timeout: 120000 },
  async () => {
    const site = await openSite(),
      { context, page, asked, errors } = await open(site.address)
    try {
      const weather = () => site.asked.map(({ path }) => path).filter(path => path.startsWith('weather-'))
      await expect.poll(weather, { timeout: 20000 }).toHaveLength(1)
      expect(weather()[0]).toMatch(/^weather-H2b-now\./)
      expect(await page.locator('#source a[download]').getAttribute('href')).toBe('studio.html')
      const first = await bbio(page),
        busy = page.locator('#busy')
      // Without a connection: the figures stay those of the house before, and the page says why.
      await context.setOffline(true)
      await choose(page, 'zone', 7)
      await expect.poll(() => busy.innerText()).toMatch(/pas pu charger la météo de ce lieu. Vérifiez votre connexion/)
      expect(await bbio(page)).toBe(first)
      // Nothing is being calculated any more, and no tab says so.
      expect(new Set(await page.locator('#tabs .again').allInnerTexts())).toEqual(new Set(['Chiffre d’avant']))
      await context.setOffline(false)
      await busy.getByRole('button', { name: 'Réessayer' }).click()
      await calculated(page)
      expect(await bbio(page)).not.toBe(first)
      // After an update with other weather: only a reload finds it.
      const old = (await readdir(new URL('../dist/site/', import.meta.url))).filter(file => file.includes('H3-future'))
      expect(old).toHaveLength(1)
      site.publish({ [old[0]]: null })
      await page.locator('#aside .back').first().click()
      await choose(page, 'future', 1)
      await busy.getByRole('button', { name: 'Recharger la page' }).waitFor()
      expect(await busy.innerText()).toMatch(/a changé depuis que cette page est ouverte/)
      // A formula has its typeface, which no visit asks for before.
      const typefaces = () => asked.filter(address => address.endsWith('.woff2')).length
      expect(typefaces()).toBe(0)
      await busy.getByRole('button', { name: /^Revenir/ }).click()
      await page.locator('[data-key="view-calc"]').click()
      await page.locator('[data-key="width-hour"]').click()
      // The formulas of an hour are drawn when their part is unfolded.
      const unfold = () =>
        page.evaluate(() => document.querySelectorAll('#image details:not(.pop)').forEach(node => (node.open = true)))
      await expect.poll(() => unfold().then(typefaces), { timeout: 20000 }).toBeGreaterThan(0)
      // Nothing goes to another server.
      expect(asked.filter(address => !address.startsWith(site.address) && !/^(blob|data):/.test(address))).toEqual([])
      expect(errors).toEqual([])
    } finally {
      await context.close()
      site.close()
    }
  }
)

it(
  'the website calculates without the engine of the fast calculation, and says nothing of it',
  { timeout: 120000 },
  async () => {
    const [engine] = (await readdir(new URL('../dist/site/', import.meta.url))).filter(file =>
        file.startsWith('fast-')
      ),
      site = await openSite({ [engine]: null }),
      { context, page, errors } = await open(site.address)
    try {
      await expect.poll(() => site.asked.some(({ path }) => path === engine)).toBe(true)
      const first = await bbio(page)
      await choose(page, 'wall', 0)
      await calculated(page)
      expect(await bbio(page)).not.toBe(first)
      // The library gives the figures beside the choices.
      await expect
        .poll(() => page.locator('#aside .option:not(.blocked) .cell').allInnerTexts(), { timeout: 60000 })
        .not.toContain('…')
      expect(await page.locator('#toast').innerText()).toBe('')
      expect(await page.locator('#busy').isVisible()).toBe(false)
      expect(errors).toEqual([])
    } finally {
      await context.close()
      site.close()
    }
  }
)
