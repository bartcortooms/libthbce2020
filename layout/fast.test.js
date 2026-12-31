// The fast calculation in the built page: how close its figures are to those that the library calculated for the page, and
// that an answer has its range soon, with no figure that goes back and forth and nothing that moves.
import { readFile } from 'node:fs/promises'
import { URL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { chromium } from 'playwright'
import { closestToOfficialResults, loadClimate, simulate, siteOf } from '../dist/index.js'
import { bothEnds } from '../examples/studio/ends.ts'
import { prepare } from '../examples/studio/compile.ts'
import { example } from '../examples/studio/example-house.ts'
import { digits, handMargin, mains } from '../examples/studio/figures.ts'
import { describedInputs } from '../examples/studio/model.ts'
import { exacts, possible, settingsOf, signature } from '../examples/studio/options.ts'
import { request } from '../examples/studio/worker.ts'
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

/** The same house with every U-value larger by this part. */
const nudged = (part, by) => {
  if (Array.isArray(part)) return part.map(item => nudged(item, by))
  if (!part || typeof part !== 'object') return part
  return Object.fromEntries(
    Object.entries(part).map(([key, value]) => [
      key,
      key === 'uValue' && typeof value === 'number' ? value * (1 + by) : nudged(value, by)
    ])
  )
}
/** How near the library comes to this figure, over a few such houses. It stops once that is near enough. */
async function libraryNear({ house, thBC, thD, fig, value }, enough) {
  const climate = await loadClimate({ location: siteOf(house), thBC, thD })
  let nearest = Infinity
  for (let i = 1; i <= 8 && nearest >= enough; i++)
    for (const by of [i * 1e-11, -i * 1e-11]) {
      const study = closestToOfficialResults(prepare(nudged(house, by), climate)),
        report = await simulate(study, { indicators: [fig] })
      nearest = Math.min(nearest, Math.abs(report[fig].value - value))
    }
  return nearest
}

it('gives every choice of the houses of the opening as the library does', { timeout: 240000 }, async () => {
  // The offline file has every part in it.
  const html = await readFile(new URL('../dist/studio.html', import.meta.url), 'utf8'),
    textOf = id => new RegExp(`<script id="${id}"[^>]*>([^<]*)</script>`).exec(html)?.[1],
    library = JSON.parse(textOf('known-results')),
    said = []
  vi.stubGlobal('document', { getElementById: id => ({ textContent: textOf(id) }) })
  vi.stubGlobal('self', { postMessage: message => said.push(message) })
  try {
    const { engineBytes } = await import('../examples/studio/quick.ts')
    await import('../examples/studio-worker.ts')
    const houses = [example, describedInputs({})].flatMap(home => [
        home,
        ...settingsOf(home).flatMap(key => possible(key, home).flatMap(({ patch }) => bothEnds({ ...home, ...patch })))
      ]),
      list = []
    for (const inputs of houses) {
      const { house, weather } = await request(inputs, {})
      list.push({ house, ...weather })
    }
    await globalThis.self.onmessage({ data: { type: 'quick', engine: await engineBytes(), list } })
    const [{ found }] = said,
      most = { bbio: 0.1, dh: 4, cep: 0.2 },
      far = [],
      count = { bbio: 0, dh: 0, cep: 0 },
      otherDigits = { bbio: 0, dh: 0, cep: 0 }
    houses.forEach((inputs, i) => {
      const { values, limits, over } = library[signature(inputs)]
      for (const fig of mains) {
        const quick = found[i][fig]
        if (!quick) continue
        count[fig]++
        const apart = Math.abs(quick.values[fig] - values[fig])
        if (apart >= most[fig]) far.push({ ...list[i], fig, value: quick.values[fig], of: signature(inputs) })
        expect(quick.limits[fig]).toBe(limits[fig])
        expect(quick.over[fig]).toBe(over[fig])
        if (quick.values[fig].toFixed(digits[fig]) !== values[fig].toFixed(digits[fig])) otherDigits[fig]++
      }
    })
    console.info(houses.length, 'houses; calculated fast', count, 'with another last digit', otherDigits)
    // In a few houses a tiny difference in spring grows and moves the summer, and the figure of the library itself moves as far.
    // Then the library gives the fast figure too, for the same house with walls that differ by less than anyone can measure.
    expect(far.length).toBeLessThan(5)
    for (const { of, ...item } of far)
      expect(await libraryNear(item, most[item.fig]), item.fig + ' of ' + of).toBeLessThan(most[item.fig])
    // Under a slider the figure of the house moves by the step that the fast calculation finds. What the library then corrects
    // stays within the distance from a ceiling at which the page says nothing of it.
    const values = inputs => found[houses.findIndex(house => signature(house) === signature(inputs))]
    for (const home of [example, describedInputs({})])
      for (const key of settingsOf(home).filter(setting => exacts(setting, home).length))
        for (const { patch } of possible(key, home)) {
          const after = { ...home, ...patch }
          for (const fig of mains) {
            const figure = [library[signature(home)], library[signature(after)]].map(item => item.values[fig]),
              step = values(after)[fig].values[fig] - values(home)[fig].values[fig]
            expect(Math.abs(figure[1] - figure[0] - step), fig + ' ' + signature(after)).toBeLessThan(handMargin[fig])
          }
        }
    // One that it refuses takes a year of the library, which a visitor waits for.
    expect(count).toEqual({ bbio: houses.length, dh: houses.length, cep: houses.length })
  } finally {
    vi.unstubAllGlobals()
  }
})

describe('The range after an answer', () => {
  async function visit(size, { described = false } = {}) {
    const context = await browser.newContext({
        viewport: { width: size[0], height: size[1] },
        reducedMotion: 'reduce'
      }),
      page = await context.newPage(),
      errors = []
    page.setDefaultTimeout(30000)
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(address)
    await calculated(page)
    // The house that a visitor starts to describe, with its questions or seen from its results.
    await page.locator('.houseActs summary').click()
    await page.locator('.houses [data-key="entry"]').click()
    await calculated(page)
    if (!described) await page.locator('[data-key="described"]').click()
    return { page, errors, close: () => context.close() }
  }
  const calculated = page =>
      page.waitForFunction(
        () => document.body.dataset.stale === 'false' && !document.querySelector('.absent.first'),
        null,
        { timeout: 60000 }
      ),
    line = page => page.locator('#aside .answerGain p'),
    /** From here on the page notes everything that the line and each choice say, and where things stand. */
    follow = page =>
      page.evaluate(() => {
        const seen = (window.seen = { line: [], cells: {}, places: [] }),
          add = (list, text) => list.at(-1) !== text && list.push(text)
        const note = () => {
          const said = document.querySelector('#aside .answerGain')
          if (said) {
            add(seen.line, said.querySelector('p').innerText)
            add(
              seen.places,
              ['#tabs', '#stage'].map(name => document.querySelector(name).offsetTop).join() + ',' + said.offsetHeight
            )
          }
          for (const option of document.querySelectorAll('#aside .option'))
            option.querySelectorAll('.cell').forEach((cell, i) => {
              if (/\d/.test(cell.innerText)) add((seen.cells[option.dataset.key + i] ??= []), cell.innerText)
            })
        }
        note()
        new MutationObserver(note).observe(document.querySelector('#aside'), {
          ...{ subtree: true, childList: true },
          characterData: true
        })
      })

  for (const size of [[390, 844]])
    it(`${size[0]} px: needs no year of the library for Bbio, and counts none`, { timeout: 90000 }, async () => {
      const { page, errors, close } = await visit(size, { described: true })
      const range = page.locator('.own .reach small')
      await expect.poll(() => range.innerText(), { timeout: 30000 }).toMatch(/^de /)
      await page.evaluate(() => {
        window.said = []
        const note = () => {
          const text = document.querySelector('.own .reach small')?.innerText
          if (text && window.said.at(-1) !== text) window.said.push(text)
        }
        note()
        setInterval(note, 20)
      })
      await page.locator('#own-width').fill('11')
      await page.locator('#own-width').press('Enter')
      const said = () => page.evaluate(() => window.said)
      await expect.poll(async () => (await said()).length, { timeout: 30000 }).toBeGreaterThan(2)
      const [, waits, after, ...more] = await said()
      expect(waits).toBe('Calcul en cours…')
      expect(after).toMatch(/^de .* points, plafond/)
      expect(more).toEqual([])
      expect(errors).toEqual([])
      await close()
    })

  for (const size of [
    [390, 844],
    [1280, 800]
  ]) {
    it(`${size[0]} px: moves nothing, and a choice gives its figure`, { timeout: 240000 }, async () => {
      const { page, errors, close } = await visit(size)
      await page.locator('[data-key="next"]').click()
      await expect.poll(() => line(page).innerText(), { timeout: 100000 }).toContain('selon ce qui reste à décider')
      await follow(page)
      const start = Date.now()
      // An answer that changes the house, so that all its years are other ones.
      await page.locator('#aside .option[aria-checked="false"]:not(.blocked)').first().click()
      await expect
        .poll(() => line(page).innerText(), { timeout: 100000, intervals: [50] })
        .toMatch(/^Votre réponse .* la fourchette\./)
      console.info(size[0], 'px: the range came', Date.now() - start, 'ms after the answer')
      await calculated(page)
      const key = await page.locator('#aside .option[aria-checked="true"]').getAttribute('data-key')
      // The library has every choice in the end. Then a figure beside the one in use is that of its tab.
      const same = () =>
        page.evaluate(
          key =>
            ['bbio', 'dh', 'cep'].map((fig, i) => [
              document.querySelectorAll(`[data-key="${key}"] .cell`)[i].innerText,
              document.getElementById('value-' + fig).innerText
            ]),
          key
        )
      for (const [beside, tab] of await same()) expect(beside).toBe(tab)
      const { cells, places } = await page.evaluate(() => window.seen)
      expect(new Set(places).size).toBe(1)
      for (const [cell, texts] of Object.entries(cells)) expect(new Set(texts).size, cell).toBe(texts.length)
      // The way on leads to another question.
      const question = page.locator('#aside :is(.choose h2, .back + h2)').first(),
        name = await question.innerText()
      await page.locator('[data-key="after-answer"]').click()
      expect(await question.innerText()).not.toBe(name)
      expect(errors).toEqual([])
      await close()
    })
  }

  for (const size of [[1280, 800]])
    it(`${size[0]} px: gives every DH beside a choice once, and keeps the range`, { timeout: 240000 }, async () => {
      const { page, errors, close } = await visit(size, { described: true }),
        range = () => page.evaluate(() => document.querySelector('.reach small:not([role])')?.innerText),
        cells = () =>
          page.evaluate(() =>
            [...document.querySelectorAll('#aside .option:not(.blocked)')].map(option =>
              [...option.querySelectorAll('.cell')].map(cell => cell.innerText)
            )
          )
      await page.locator('#tab-dh').click()
      // Another house than that of the opening, whose figures are in the page.
      await page.locator('#own-width').fill('11')
      await page.locator('#own-width').press('Tab')
      await calculated(page)
      await expect.poll(range, { timeout: 60000 }).toMatch(/^de /)
      const first = await range()
      await page.locator('[data-key="described"]').click()
      // The mass of the house: the DH of its heaviest choices differs most between the two calculations.
      await page.evaluate(() => document.querySelector('[data-key="set-inertia"]').click())
      const seen = [],
        until = Date.now() + 90000
      let quiet = 0
      while (quiet < 40 && Date.now() < until) {
        const now = await cells(),
          same = JSON.stringify(now) === JSON.stringify(seen.at(-1))
        if (now.length && !same) seen.push(now)
        quiet = same && !JSON.stringify(now).includes('…') ? quiet + 1 : 0
        await page.waitForTimeout(100)
      }
      expect(seen.length).toBeGreaterThan(1)
      expect(seen.at(-1).length).toBeGreaterThan(2)
      seen.at(-1).forEach((_, i) => {
        const texts = [...new Set(seen.map(now => now[i][1]))].filter(text => text !== '…')
        expect(texts, 'DH of choice ' + i).toHaveLength(1)
      })
      // Bbio does not wait for the library.
      expect(seen.find(now => now.every(([bbio]) => bbio !== '…')).some(([, dh]) => dh === '…')).toBe(true)
      await page.evaluate(() => document.querySelector('[data-key="own"], [data-key="correct"]').click())
      await expect.poll(range).toBe(first)
      expect(errors).toEqual([])
      await close()
    })
})

it('moves the figures with a slider, and the library has the last word', { timeout: 120000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }),
    page = await context.newPage(),
    errors = [],
    bbio = () => page.locator('#value-bbio').innerText()
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(30000)
  await page.goto(address)
  await page.waitForFunction(() => document.body.dataset.stale === 'false')
  await page.locator('[data-key="settings"]').click()
  await page.locator('[data-key="set-wall"]').click()
  const slider = page.locator('#exact-wall'),
    first = await bbio()
  await slider.scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    window.seen = []
    new MutationObserver(() => {
      const text = document.getElementById('value-bbio').innerText
      if (window.seen.at(-1) !== text) window.seen.push(text)
    }).observe(document.getElementById('tabs'), { subtree: true, childList: true, characterData: true })
  })
  const { x, y, width, height } = await slider.boundingBox()
  await page.mouse.move(x + width * 0.14, y + height / 2)
  await page.mouse.down()
  for (let i = 0; i < 30; i++) {
    await page.mouse.move(x + width * (0.15 + i * 0.02), y + height / 2)
    await page.waitForTimeout(30)
  }
  // Nothing was let go yet: no year was asked for, and the figure has moved. How often depends on the computer.
  await expect.poll(async () => (await page.evaluate(() => window.seen)).length).toBeGreaterThan(0)
  await page.waitForTimeout(2000)
  expect(await page.evaluate(() => document.body.dataset.stale)).toBe('false')
  const inHand = Number((await bbio()).replace(',', '.')),
    moves = await page.evaluate(() => window.seen.length)
  await page.mouse.up()
  await page.waitForFunction(() => document.body.dataset.stale === 'true')
  await page.waitForFunction(() => document.body.dataset.stale === 'false', null, { timeout: 60000 })
  const last = Number((await bbio()).replace(',', '.'))
  expect(Math.abs(last - inHand)).toBeLessThan(handMargin.bbio)
  expect(last).toBeGreaterThan(Number(first.replace(',', '.')))
  // It never went back to the house before while the year was calculated.
  expect((await page.evaluate(() => window.seen)).slice(moves).every(text => text !== first)).toBe(true)
  expect(errors).toEqual([])
  await context.close()
})
