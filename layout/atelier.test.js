// What the unit tests cannot see: that the built page draws, in both languages and at four widths, and keeps still.
// Run with `npm run check:page` after `npm run lab`. No picture is compared, so a new colour or wording breaks nothing.
import { readFile } from 'node:fs/promises'
import { URL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium } from 'playwright'

const address = new URL('../dist/studio.html', import.meta.url).href
const widths = [[390, 844], [1024, 768], [1280, 800], [1440, 900]], desktop = widths.filter(([width]) => width > 1180)
const zooms = { fr: ['L’année', 'Trois jours', 'Une heure'], en: ['The year', 'Three days', 'One hour'] }
let browser
beforeAll(async () => { browser = await chromium.launch() })
afterAll(() => browser?.close())

/** Opens the page as a first visit and hands over what went wrong in it. */
async function visit([width, height], language = 'fr') {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }), page = await context.newPage(), errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(address)
  await calculated(page)
  if (language === 'en') await page.getByRole('button', { name: 'EN', exact: true }).click()
  return { page, errors, close: () => context.close() }
}
/** Waits until the picture on screen is that of the settings beside it. */
async function calculated(page) {
  await page.waitForFunction(() => document.body.dataset.stale === 'false' && !document.querySelector('.absent.first'), null, { timeout: 60000 })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}
const top = (page, selector) => page.locator(selector).first().evaluate(node => node.getBoundingClientRect().top + scrollY)
async function choose(page, setting, choice) {
  await page.locator(`[data-key="set-${setting}"]`).click()
  await page.getByRole('radio').nth(choice).click()
  await calculated(page)
}
/** Things no state of the page may show. */
async function sound(page, where) {
  const { text, across, room, cut } = await page.evaluate(() => ({ text: document.body.innerText, across: document.documentElement.scrollWidth, room: document.documentElement.clientWidth,
    cut: [...document.querySelectorAll('.seg')].filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.innerText) }))
  expect(cut, where + ': buttons cut off').toEqual([])
  expect(text, where).not.toMatch(/\b(undefined|NaN|null|nullnull|\[object)\b/)
  expect(text, where).not.toMatch(/n’a pas pu s’afficher|could not be drawn/)
  expect(across, where + ': wider than the screen').toBeLessThanOrEqual(room)
}

describe('The page draws everything', () => {
  for (const size of widths) for (const language of ['fr', 'en']) it(`${size[0]} px, ${language}`, { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(size, language)
    for (const figure of ['bbio', 'dh', 'cep']) {
      await page.locator('#tab-' + figure).click()
      for (const zoom of zooms[language]) {
        await page.getByRole('button', { name: zoom, exact: true }).click()
        await sound(page, [figure, zoom].join(', '))
      }
    }
    if (size[0] > 1180) await page.locator('#tab-what').click()
    else await page.locator('#foot button').nth(2).click()
    expect(await page.locator('.rankRow').count()).toBeGreaterThan(5)
    await sound(page, 'what matters most')
    expect(errors).toEqual([])
    await close()
  })
})

describe('The page keeps still', () => {
  for (const size of desktop) it(`${size[0]} px: a change leaves the picture in its place, under a headline of one line`, { timeout: 120000 }, async () => {
    const { page, close } = await visit(size), before = await top(page, '#image .frame')
    // The weakest walls exceed two ceilings, which makes the longest headline.
    await choose(page, 'wall', 0)
    expect(Math.abs(await top(page, '#image .frame') - before)).toBeLessThanOrEqual(4)
    await page.locator('button.back').click()
    await choose(page, 'roof', 0)
    expect(Math.abs(await top(page, '#image .frame') - before)).toBeLessThanOrEqual(4)
    expect(await page.locator('#verdict').evaluate(node => node.offsetHeight)).toBeLessThanOrEqual(52)
    expect(await page.locator('.tab .standing').evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.clientWidth).map(node => node.textContent))).toEqual([])
    await close()
  })

  it('the year stays where it is at every zoom, on every figure, under every series', { timeout: 120000 }, async () => {
    const { page, close } = await visit([1440, 900]), before = await top(page, '.canvas')
    for (const figure of ['bbio', 'dh', 'cep']) {
      await page.locator('#tab-' + figure).click()
      for (const zoom of zooms.fr) {
        await page.getByRole('button', { name: zoom, exact: true }).click()
        expect(Math.abs(await top(page, '.canvas') - before), figure + ', ' + zoom).toBeLessThanOrEqual(2)
      }
      const under = await top(page, '#numbers')
      await page.locator('.layers button').nth(1).click()
      expect(Math.abs(await top(page, '#numbers') - under), figure + ', another series').toBeLessThanOrEqual(2)
    }
    await close()
  })

  it('an opened row moves nothing in the other columns, nor the settings', { timeout: 120000 }, async () => {
    const { page, close } = await visit([1440, 900])
    const moved = await page.evaluate(async () => {
      const rows = [...document.querySelectorAll('.ledger summary')], out = []
      const places = () => rows.map(row => row.getBoundingClientRect()).map(({ left, top }) => [Math.round(left), Math.round(top + scrollY)])
      for (const [i, row] of rows.entries()) {
        const before = places()
        row.click()
        await new Promise(done => requestAnimationFrame(done))
        places().forEach(([left, top], k) => { if (left !== before[k][0] || top !== before[k][1] && (left !== before[i][0] || k <= i)) out.push([i, k]) })
        row.click()
        await new Promise(done => requestAnimationFrame(done))
      }
      return out
    })
    expect(moved).toEqual([])
    const house = await top(page, '.house h2')
    await page.locator('.others summary').click()
    expect(await top(page, '.house h2')).toBe(house)
    await close()
  })

  it('on a phone the house stays in sight while a setting is chosen', { timeout: 120000 }, async () => {
    const { page, close } = await visit([390, 844])
    await page.locator('#foot button').nth(1).click()
    await choose(page, 'wall', 3)
    const { bottom, sheet, start } = await page.evaluate(() => { const picture = document.querySelector('#image .frame > svg').getBoundingClientRect(); return { start: picture.top, bottom: picture.bottom, sheet: document.querySelector('#aside').getBoundingClientRect().top } })
    expect(start).toBeGreaterThanOrEqual(0)
    expect(bottom).toBeLessThanOrEqual(sheet)
    await close()
  })
})

describe('The files', () => {
  for (const size of [widths[0], widths[3]]) it(`${size[0]} px: saves the envelope as an RSEE and says what the file leaves out`, { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(size)
    const bbio = await page.locator('#value-bbio').innerText()
    await page.getByRole('button', { name: 'Fichiers', exact: true }).click()
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /RSEE/ }).click()])
    expect(file.suggestedFilename()).toBe('atelier-rsee.xml')
    // Opened again, the file gives the same house: the page reads what it writes.
    expect(await page.locator('.exportNotes li').count()).toBeGreaterThan(6)
    await sound(page, 'files')
    await page.locator('#open-file').setInputFiles(await file.path().then(async path => ({ name: 'atelier-rsee.xml', mimeType: 'text/xml', buffer: await readFile(path) })))
    await page.waitForFunction(() => document.querySelector('.standing')?.innerText === 'Sans plafond ici' && document.body.dataset.stale === 'false', null, { timeout: 60000 })
    expect(await page.locator('#value-bbio').innerText()).toBe(bbio)
    await sound(page, 'the study opened again')
    expect(errors).toEqual([])
    await close()
  })
})

describe('The ranking', () => {
  it('completes itself for a changed house without taking the slider from the hand', { timeout: 120000 }, async () => {
    const { page, close } = await visit([1440, 900])
    await choose(page, 'wall', 3)
    await page.locator('#tab-what').click()
    const progress = page.locator('.askSeries progress'), done = () => progress.evaluate(node => node.value)
    await progress.waitFor()
    const slider = page.locator('#exact-wall'), box = await slider.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    const held = await slider.elementHandle(), from = await done()
    await page.waitForFunction(start => document.querySelector('.askSeries progress')?.value > start, from, { timeout: 60000 })
    expect(await held.evaluate(node => node.isConnected)).toBe(true)
    await close()
  })
})
