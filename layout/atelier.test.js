// What the unit tests cannot see: that the built page draws, in both languages and at four widths, and keeps still.
// Run with `npm run check:page` after `npm run lab`. No picture is compared, so a new colour or wording breaks nothing.
import { readFile } from 'node:fs/promises'
import { URL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium } from 'playwright'
import { syntheticRsee } from '../tests/rsee-fixture.js'

const address = new URL('../dist/studio.html', import.meta.url).href
const widths = [
    [390, 844],
    [1024, 768],
    [1280, 800],
    [1440, 900]
  ],
  desktop = widths.filter(([width]) => width > 1180)
const zooms = { fr: ['L’année', 'Trois jours', 'Une heure'], en: ['The year', 'Three days', 'One hour'] }
let browser
beforeAll(async () => {
  browser = await chromium.launch()
})
afterAll(() => browser?.close())

/** Opens the page as a first visit and hands over what went wrong in it. */
async function visit([width, height], language = 'fr') {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }),
    page = await context.newPage(),
    errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto(address)
  await calculated(page)
  if (language === 'en') await page.getByRole('button', { name: 'EN', exact: true }).click()
  return { page, errors, close: () => context.close() }
}
/** Waits until the picture on screen is that of the settings beside it. */
async function calculated(page) {
  await page.waitForFunction(
    () => document.body.dataset.stale === 'false' && !document.querySelector('.absent.first'),
    null,
    { timeout: 60000 }
  )
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}
const top = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate(node => node.getBoundingClientRect().top + scrollY)
async function choose(page, setting, choice) {
  await page.locator(`[data-key="set-${setting}"]`).click()
  await page.getByRole('radio').nth(choice).click()
  await calculated(page)
}
/** Things no state of the page may show. */
async function sound(page, where) {
  const { text, across, room, cut } = await page.evaluate(() => ({
    text: document.body.innerText,
    across: document.documentElement.scrollWidth,
    room: document.documentElement.clientWidth,
    cut: [...document.querySelectorAll('.seg')]
      .filter(node => node.scrollWidth > node.clientWidth + 1)
      .map(node => node.innerText)
  }))
  expect(cut, where + ': buttons cut off').toEqual([])
  expect(text, where).not.toMatch(/\b(undefined|NaN|null|nullnull|\[object)\b/)
  expect(text, where).not.toMatch(/n’a pas pu s’afficher|could not be drawn/)
  expect(across, where + ': wider than the screen').toBeLessThanOrEqual(room)
}

describe('The page draws everything', () => {
  for (const size of widths)
    for (const language of ['fr', 'en'])
      it(`${size[0]} px, ${language}`, { timeout: 120000 }, async () => {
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
  for (const size of desktop)
    it(
      `${size[0]} px: a change leaves the picture in its place, under a headline of one line`,
      { timeout: 120000 },
      async () => {
        const { page, close } = await visit(size),
          before = await top(page, '#image .frame')
        // The weakest walls exceed two ceilings, which makes the longest headline.
        await choose(page, 'wall', 0)
        expect(Math.abs((await top(page, '#image .frame')) - before)).toBeLessThanOrEqual(4)
        await page.locator('button.back').click()
        await choose(page, 'roof', 0)
        expect(Math.abs((await top(page, '#image .frame')) - before)).toBeLessThanOrEqual(4)
        expect(await page.locator('#verdict').evaluate(node => node.offsetHeight)).toBeLessThanOrEqual(52)
        expect(
          await page
            .locator('.tab .standing')
            .evaluateAll(nodes =>
              nodes.filter(node => node.scrollWidth > node.clientWidth).map(node => node.textContent)
            )
        ).toEqual([])
        await close()
      }
    )

  it('the year stays where it is at every zoom, on every figure, under every series', { timeout: 120000 }, async () => {
    const { page, close } = await visit([1440, 900]),
      before = await top(page, '.canvas')
    for (const figure of ['bbio', 'dh', 'cep']) {
      await page.locator('#tab-' + figure).click()
      for (const zoom of zooms.fr) {
        await page.getByRole('button', { name: zoom, exact: true }).click()
        expect(Math.abs((await top(page, '.canvas')) - before), figure + ', ' + zoom).toBeLessThanOrEqual(2)
      }
      const under = await top(page, '#numbers')
      await page.locator('.layers button').nth(1).click()
      expect(Math.abs((await top(page, '#numbers')) - under), figure + ', another series').toBeLessThanOrEqual(2)
    }
    await close()
  })

  it(
    'a row opened under the picture moves nothing above it and stays open elsewhere',
    { timeout: 120000 },
    async () => {
      const { page, close } = await visit([1440, 900]),
        open = () => page.locator('#numbers details').evaluateAll(nodes => nodes.map(node => node.open))
      const places = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('#numbers h2, #numbers .accounts tr, #year')].map(node =>
            Math.round(node.getBoundingClientRect().top + scrollY)
          )
        )
      const before = await places()
      await page.locator('#numbers summary').first().click()
      await page.locator('#numbers .monthly button').first().click()
      expect(await places()).toEqual(before)
      // Another figure, an hour, another language and back: what was opened is still open.
      await page.locator('#tab-cep').click()
      await page.getByRole('button', { name: 'Une heure', exact: true }).click()
      await page.getByRole('button', { name: 'EN', exact: true }).click()
      await page.locator('#tab-bbio').click()
      await page.locator('#numbers summary').first().click()
      await page.getByRole('button', { name: 'Forward one hour' }).click()
      expect((await open())[0]).toBe(true)
      await page.getByRole('button', { name: 'The year', exact: true }).click()
      expect(await open()).toEqual([true])
      expect(await page.locator('#numbers .monthly button[aria-expanded="true"]').count()).toBe(1)
      const house = await top(page, '#image .frame')
      await page.locator('.moreAsks summary').click()
      expect(await top(page, '#image .frame')).toBe(house)
      await close()
    }
  )

  it('the way from every picture to its calculation', { timeout: 120000 }, async () => {
    for (const size of [widths[0], widths[3]]) {
      const { page, close } = await visit(size)
      for (const figure of ['bbio', 'dh', 'cep'])
        for (const zoom of zooms.fr) {
          await page.locator('#tab-' + figure).click()
          await page.getByRole('button', { name: zoom, exact: true }).click()
          await page.locator('.toNumbers').click()
          expect(
            await page.locator('#numbers h2').evaluate(node => {
              const { top } = node.getBoundingClientRect()
              return top >= 0 && top < innerHeight
            }),
            figure + ', ' + zoom
          ).toBe(true)
        }
      await close()
    }
  })

  it('on a phone the house stays in sight while a setting is chosen', { timeout: 120000 }, async () => {
    const { page, close } = await visit([390, 844])
    await page.locator('#foot button').nth(1).click()
    await choose(page, 'wall', 3)
    const { bottom, sheet, start } = await page.evaluate(() => {
      const picture = document.querySelector('#image .frame > svg').getBoundingClientRect()
      return {
        start: picture.top,
        bottom: picture.bottom,
        sheet: document.querySelector('#aside').getBoundingClientRect().top
      }
    })
    expect(start).toBeGreaterThanOrEqual(0)
    expect(bottom).toBeLessThanOrEqual(sheet)
    await close()
  })
})

describe('The files', () => {
  it(
    'a study dropped on the picture opens, and the headline says what the study says',
    { timeout: 60000 },
    async () => {
      const { page, errors, close } = await visit(widths[3])
      const cancelled = await page.evaluate(text => {
        const data = new DataTransfer()
        data.items.add(new File([text], 'etude.xml', { type: 'text/xml' }))
        return ['dragover', 'drop'].map(
          type =>
            !document
              .querySelector('#image')
              .dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }))
        )
      }, syntheticRsee())
      expect(cancelled).toEqual([true, true])
      await page.locator('.rsee').waitFor()
      await calculated(page)
      expect(await page.locator('h1').innerText()).toMatch(
        /^Dans l’étude, le Bbio est de [\d,]+ pour un plafond de [\d,]+$/
      )
      expect(errors).toEqual([])
      await close()
    }
  )
  it('a link made from a copy on disk is whole and holds no local path', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[3])
    expect(page.url()).toMatch(/^file:/)
    await page.getByRole('button', { name: 'Fichiers', exact: true }).click()
    await page.getByRole('button', { name: /lien/i }).first().click()
    const link = await page.locator('textarea[aria-label="Lien de partage"]').inputValue()
    expect(link).toMatch(/^https:\/\/[^#]+\/#.{20,}$/)
    expect(link).not.toContain('file:')
    await close()
  })
  for (const size of [widths[0], widths[3]])
    it(
      `${size[0]} px: saves the envelope as an RSEE and says what the file leaves out`,
      { timeout: 120000 },
      async () => {
        const { page, errors, close } = await visit(size)
        const bbio = await page.locator('#value-bbio').innerText()
        await page.getByRole('button', { name: 'Fichiers', exact: true }).click()
        const [file] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /RSEE/ }).click()
        ])
        expect(file.suggestedFilename()).toBe('atelier-rsee.xml')
        // Opened again, the file gives the same house: the page reads what it writes.
        expect(await page.locator('.exportNotes li').count()).toBeGreaterThan(6)
        await sound(page, 'files')
        await page
          .locator('#open-file')
          .setInputFiles(
            await file
              .path()
              .then(async path => ({ name: 'atelier-rsee.xml', mimeType: 'text/xml', buffer: await readFile(path) }))
          )
        await page.waitForFunction(
          () =>
            document.querySelector('.standing')?.innerText === 'Sans plafond ici' &&
            document.body.dataset.stale === 'false',
          null,
          { timeout: 60000 }
        )
        expect(await page.locator('#value-bbio').innerText()).toBe(bbio)
        await sound(page, 'the study opened again')
        expect(errors).toEqual([])
        await close()
      }
    )
})

describe('Nothing changes or misleads unannounced', () => {
  it(
    'on a phone a line of the ranking opens its choices by name, and only a choice changes the house',
    { timeout: 60000 },
    async () => {
      const { page, errors, close } = await visit(widths[0])
      await page.locator('#foot button').nth(2).click()
      const figures = () => page.locator('.tabValue b').allInnerTexts(),
        own = await figures()
      await page.locator('[data-key="line-zone"] .rankTrack').click({ position: { x: 30, y: 13 } })
      await page.locator('.choose').waitFor()
      await calculated(page)
      expect(await figures()).toEqual(own)
      expect(await page.locator('.choose .option').count()).toBeGreaterThan(5)
      expect(await page.locator('.choose .cell').first().innerText()).toMatch(/\d/)
      await page.getByRole('radio').nth(0).click()
      await calculated(page)
      expect(await figures()).not.toEqual(own)
      expect(errors).toEqual([])
      await close()
    }
  )
  it(
    'a question on another house names that house in the headline, once its year is on screen',
    { timeout: 60000 },
    async () => {
      for (const size of [widths[2], widths[3]]) {
        const { page, close } = await visit(size)
        await page.locator('.moreAsks summary').click()
        await page.locator('[data-key="ask-pv"]').click()
        await calculated(page)
        const place = await top(page, '#image .frame')
        expect(await page.locator('h1').innerText()).toContain('La maison tout électrique')
        await page.locator('[data-key="guess-1"]').click()
        await page.locator('.asked.done').waitFor({ timeout: 30000 })
        await calculated(page)
        expect(await page.locator('h1').innerText()).toContain('La maison tout électrique')
        expect(Math.abs((await top(page, '#image .frame')) - place)).toBeLessThanOrEqual(14)
        await page.getByRole('button', { name: 'Revenir à ma maison' }).first().click()
        await calculated(page)
        expect(await page.locator('h1').innerText()).toContain('Cette maison')
        await close()
      }
    }
  )
  it(
    'a winter day gives way to one that DH counts, and comes back with the other pictures',
    { timeout: 60000 },
    async () => {
      const { page, close } = await visit(widths[3]),
        title = () => page.locator('.stageHead h2').innerText()
      await page.getByRole('button', { name: 'Une heure', exact: true }).click()
      const winter = await title()
      expect(winter).toMatch(/décembre|janvier|février/)
      await page.locator('#tab-dh').click()
      expect(await title()).toMatch(/juin|juillet|août|septembre/)
      expect(await page.locator('.stageHead p').innerText()).toContain('Le DH ne compte pas le ' + winter.split(',')[0])
      await page.locator('#tab-cep').click()
      expect(await title()).toBe(winter)
      await close()
    }
  )
})

describe('Before the picture is ready', () => {
  it(
    'the tabs show the figures that are known, and the page says that the picture is the previous one',
    { timeout: 60000 },
    async () => {
      const { page, errors, close } = await visit(widths[3])
      await page.locator('[data-key="set-wall"]').click()
      const values = () => page.locator('.tabValue b').allInnerTexts(),
        own = await values(),
        choice = page.locator('.choose .option').first(),
        promised = await choice.locator('.cell').allInnerTexts()
      await choice.click()
      expect(await page.evaluate(() => document.body.dataset.stale)).toBe('true')
      const shown = await values()
      expect(shown).not.toEqual(own)
      expect(shown.map(value => value.replace(/\s/g, ''))).toEqual(promised.map(value => value.replace(/\s/g, '')))
      expect(await page.locator('#busy').innerText()).toContain('l’image est encore celle d’avant')
      expect(await page.locator('.tab em').count()).toBeGreaterThan(0)
      const line = await page.locator('h1').innerText()
      await calculated(page)
      expect(await values()).toEqual(shown)
      expect(await page.locator('h1').innerText()).toBe(line)
      expect(errors).toEqual([])
      await close()
    }
  )
})

/** Every word of the pictures: its size on the screen, and those that stand on one another or are cut. */
const words = page =>
  page.evaluate(() => {
    const sizes = new Set(),
      faults = []
    for (const svg of document.querySelectorAll('#image .frame > svg')) {
      const frame = svg.getBoundingClientRect(),
        scale = frame.width / svg.viewBox.baseVal.width,
        texts = [...svg.querySelectorAll('text')].filter(node => node.textContent.trim() && !node.closest('.house3d'))
      for (const node of texts)
        for (const part of [node, ...node.querySelectorAll('tspan')])
          sizes.add(Math.round(parseFloat(getComputedStyle(part).fontSize) * scale * 10) / 10)
      const boxes = texts.map(node => [node.textContent, node.getBoundingClientRect()])
      boxes.forEach(([name, a], i) => {
        if (a.left < frame.left - 2 || a.right > frame.right + 2) faults.push(name + ' is cut')
        for (const [other, b] of boxes.slice(i + 1))
          if (
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6
          )
            faults.push(name + ' over ' + other)
      })
    }
    return { sizes: [...sizes].sort((a, b) => a - b), faults }
  })

describe('The words of the pictures', () => {
  for (const language of ['fr', 'en'])
    it('keep one size at every width and stay clear of one another, ' + language, { timeout: 120000 }, async () => {
      const { page, close } = await visit(widths[3], language)
      for (const figure of ['bbio', 'dh', 'cep'])
        for (const zoom of zooms[language]) {
          await page.setViewportSize({ width: 1440, height: 900 })
          await page.locator('#tab-' + figure).click()
          await page.getByRole('button', { name: zoom, exact: true }).click()
          const seen = {}
          for (const width of [360, 390, 600, 860, 910, 960, 1024, 1181, 1280, 1440, 1920, 2560]) {
            await page.setViewportSize({ width, height: 900 })
            await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
            const { sizes, faults } = await words(page),
              where = [figure, zoom, width].join(', '),
              kind = await page.locator('#image').getAttribute('data-narrow')
            expect(faults, where).toEqual([])
            expect(sizes[0], where).toBeGreaterThanOrEqual(11)
            // Upright on a phone, across elsewhere: each has its own sizes, whatever the width.
            seen[kind] ??= sizes
            expect(sizes, where).toEqual(seen[kind])
          }
          expect(Object.keys(seen)).toHaveLength(2)
        }
      await close()
    })
})

describe('The top of a phone', () => {
  for (const language of ['fr', 'en'])
    it('leaves the whole picture of the year in sight, ' + language, { timeout: 60000 }, async () => {
      const { page, close } = await visit(widths[0], language)
      for (const figure of ['bbio', 'dh', 'cep']) {
        await page.locator('#tab-' + figure).click()
        await page.evaluate(() => scrollTo(0, 0))
        const { bottom, bar, strip } = await page.evaluate(() => ({
          bottom: document.querySelector('#image .frame > svg').getBoundingClientRect().bottom,
          bar: document.querySelector('#foot').getBoundingClientRect().top,
          strip: document.querySelector('.strip').getBoundingClientRect().top
        }))
        expect(bottom, figure).toBeLessThanOrEqual(Math.min(bar, strip))
      }
      // That the tool is not official is said without a scroll, and leads to its limits.
      const notice = page.locator('.unofficial'),
        { y, height } = await notice.boundingBox()
      expect(await notice.innerText()).toBe(language === 'fr' ? 'non officiel' : 'unofficial')
      expect(y).toBeGreaterThanOrEqual(0)
      expect(height).toBeGreaterThanOrEqual(44)
      await page.locator('#tab-bbio').click()
      const rows = await page.locator('.tools .seg').evaluateAll(list => list.map(node => node.offsetTop))
      expect(new Set(rows).size).toBe(1)
      await notice.click()
      expect(await page.locator('#sheet').isVisible()).toBe(true)
      await close()
    })

  it('has room for three short links beside the language', { timeout: 60000 }, async () => {
    for (const width of [360, 390]) {
      const { page, close } = await visit([width, 800])
      await page.evaluate(() => {
        const [, files] = document.querySelectorAll('#top nav .link'),
          more = files.cloneNode()
        files.textContent = 'Ouvrir'
        more.textContent = 'Enregistrer'
        files.after(more)
      })
      const { brand, nav, end } = await page.evaluate(() => ({
        brand: document.querySelector('.brand').getBoundingClientRect().right,
        nav: document.querySelector('#top nav').getBoundingClientRect().left,
        end: document.querySelector('#top nav').getBoundingClientRect().right
      }))
      expect(brand, width + ' px').toBeLessThanOrEqual(nav)
      expect(end, width + ' px').toBeLessThanOrEqual(width - 8)
      await close()
    }
  })
})

describe('The equipment', () => {
  for (const size of [widths[0], widths[2]])
    it(
      `${size[0]} px: stands under its energy, one line each, by keyboard and by touch`,
      { timeout: 60000 },
      async () => {
        const { page, close } = await visit(size)
        if (size[0] < 1181) await page.locator('#foot button').nth(1).click()
        await page.locator('[data-key="set-system"]').click()
        expect(await page.locator('.family h3').allInnerTexts()).toEqual([
          'Pompe à chaleur',
          'Tout électrique',
          'Gaz',
          'Bois'
        ])
        const radios = page.getByRole('radio'),
          tall = await radios.evaluateAll(list => list.map(node => node.offsetHeight))
        expect(await radios.count()).toBe(17)
        expect(await page.locator('.option small').count()).toBe(1)
        expect(await page.locator('.option .cell').count()).toBe(51)
        const lines = tall.slice(1)
        expect(Math.max(...lines)).toBeLessThanOrEqual(size[0] < 1181 ? 46 : 36)
        if (size[0] < 1181) expect(Math.min(...lines)).toBeGreaterThanOrEqual(44)
        // The arrows walk through the energies without starting a year; Enter takes one.
        await radios.first().focus()
        for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown')
        expect(await page.evaluate(() => document.activeElement.dataset.key)).toBe('systemelectric')
        expect(await radios.first().getAttribute('aria-checked')).toBe('true')
        await page.keyboard.press('Enter')
        await calculated(page)
        expect(await page.locator('.option[aria-checked="true"] small').innerText()).toContain('Panneaux électriques')
        await page.locator('.describe').click()
        expect(await page.locator('.option small').count()).toBe(17)
        await close()
      }
    )
})

describe('At the edges', () => {
  it('just wide enough for the settings column, the picture is the wide one', { timeout: 60000 }, async () => {
    const { page, close } = await visit([1181, 900])
    expect(await page.locator('#image').getAttribute('data-narrow')).toBe('false')
    await close()
  })
  it('four exceeded ceilings leave room for the changes beside the headline', { timeout: 60000 }, async () => {
    for (const size of [widths[2], widths[3]]) {
      const { page, close } = await visit(size)
      await page.locator('[data-key="set-system"]').click()
      await page.getByRole('radio').nth(2).click()
      await calculated(page)
      expect(await page.locator('h1').innerText()).toContain('quatre plafonds')
      const parts = await page.evaluate(() =>
        [...document.querySelectorAll('.verdictLine h1, .verdictLine .changes > *, .verdictLine > details > summary')]
          .map(part => part.getBoundingClientRect())
          .map(({ left, right }) => [left, right])
      )
      for (let i = 1; i < parts.length; i++)
        expect(parts[i][0], size[0] + ' part ' + i).toBeGreaterThanOrEqual(parts[i - 1][1])
      await close()
    }
  })
})

describe('What if', () => {
  it('the questions cover no word of the picture under them', { timeout: 60000 }, async () => {
    for (const size of [widths[2], widths[3]]) {
      const { page, close } = await visit(size)
      for (const fig of ['bbio', 'dh', 'cep']) {
        await page.locator('#tab-' + fig).click()
        const [row, word] = await page.evaluate(() => [
          Math.max(...[...document.querySelectorAll('.whatIf .q')].map(q => q.getBoundingClientRect().bottom)),
          Math.min(
            ...[...document.querySelectorAll('#image .frame text')]
              .map(text => text.getBoundingClientRect())
              .filter(({ height }) => height)
              .map(({ top }) => top)
          )
        ])
        expect(word, size[0] + ' ' + fig).toBeGreaterThanOrEqual(row)
      }
      await close()
    }
  })
  const values = page => page.locator('.tabValue b').allInnerTexts()
  for (const size of [widths[0], widths[2], widths[3]])
    it(
      `${size[0]} px: asks, answers and gives the house back, with the picture in its place`,
      { timeout: 120000 },
      async () => {
        const { page, errors, close } = await visit(size),
          phone = size[0] < 1181
        await pickSetting(page, phone, 'inertia', 4)
        const own = await values(page),
          frame = () => top(page, '#image .frame')
        const pick = async id => {
          if (phone) await page.locator('#foot button').first().click()
          else await page.locator('.moreAsks summary').click()
          await page.locator(`[data-key="ask-${id}"]`).click()
          await page.locator('#asked').waitFor()
        }
        await pick('glazing')
        const asked = await frame()
        await sound(page, 'asked')
        await page.locator('[data-key="guess1"]').click()
        if (!phone) expect(Math.abs((await frame()) - asked)).toBeLessThanOrEqual(1)
        await page.locator('.asked.done').waitFor({ timeout: 60000 })
        await calculated(page)
        expect(await page.locator('.asked').innerText()).toContain('le chauffage en moins l’emporte')
        if (!phone) expect(Math.abs((await frame()) - asked)).toBeLessThanOrEqual(14)
        await sound(page, 'answered')
        await page.getByRole('button', { name: 'Reprendre la maison d’avant' }).click()
        await calculated(page)
        expect(await values(page)).toEqual(own)
        // A question on another house, a setting changed there, and the visitor's own house is still waiting.
        await pick('pv')
        await calculated(page)
        await page.locator('[data-key="guess-1"]').click()
        await page.locator('.asked.done').waitFor({ timeout: 60000 })
        await calculated(page)
        await sound(page, 'answered on another house')
        await pickSetting(page, phone, 'wall', 2)
        await page.locator('.asideLine .link').click()
        await calculated(page)
        expect(await values(page)).toEqual(own)
        expect(errors).toEqual([])
        await close()
      }
    )
})
/** A setting chosen beside the picture, or in the sheet of a phone. */
async function pickSetting(page, phone, setting, choice) {
  if (phone) await page.locator('#foot button').nth(1).click()
  await choose(page, setting, choice)
  await page.locator('.back').click()
  if (phone) await page.locator('#aside > .close').click()
}

describe('The ranking', () => {
  it(
    'names what weighs most on each figure before one is chosen, and the first line says the same',
    { timeout: 120000 },
    async () => {
      const { page, close } = await visit([1440, 900])
      await page.locator('#tab-what').click()
      const answers = await page.locator('.answers b').allInnerTexts()
      expect(answers).toHaveLength(3)
      for (const [index, answer] of answers.entries()) {
        await page.locator('.answers button').nth(index).click()
        const first = await page.locator('.rankName').first().innerText()
        // For Cep the equipment is drawn by energy, under a heading that names it.
        expect(
          (await page.locator('.rankPart').count()) ? await page.locator('.rankPart').first().innerText() : first
        ).toContain(answer)
      }
      await close()
    }
  )

  it('completes itself for a changed house without taking the slider from the hand', { timeout: 120000 }, async () => {
    const { page, close } = await visit([1440, 900])
    await choose(page, 'wall', 3)
    await page.locator('#tab-what').click()
    const progress = page.locator('.askSeries progress'),
      done = () => progress.evaluate(node => node.value)
    await progress.waitFor()
    const slider = page.locator('#exact-wall'),
      box = await slider.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    const held = await slider.elementHandle(),
      from = await done()
    await page.waitForFunction(start => document.querySelector('.askSeries progress')?.value > start, from, {
      timeout: 60000
    })
    expect(await held.evaluate(node => node.isConnected)).toBe(true)
    await close()
  })
})
