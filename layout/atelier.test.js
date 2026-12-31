// What the unit tests cannot see: that the built page draws, in both languages and at four widths, and keeps still.
// Run with `npm run check:page` after `npm run lab`. No picture is compared, so a new colour or wording breaks nothing.
import { readFile } from 'node:fs/promises'
import { Buffer } from 'node:buffer'
import { URL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium } from 'playwright'
import { defaults, describedInputs } from '../examples/studio/model.ts'
import { undecided } from '../examples/studio/own-range.ts'
import { compared, write } from '../examples/studio/own.ts'
import { snapshot } from '../examples/studio/studies.ts'
import { rowOf } from '../examples/studio/tools.ts'
import {
  cooled,
  flatsInTwoParts,
  inTwoBuildings,
  onFirstPlant,
  sharedPump,
  study as homesFile,
  unventilated
} from '../tests/rsee-homes.js'
import { besideEachOther, equippedFile, roomsFile } from '../tests/rsee-teaching-file.js'
import { change, cooledOffice, electricOffice, networkOffice, officeFile, withYear } from '../tests/rsee-office-file.js'
import { syntheticRsee } from '../tests/rsee-fixture.js'
import { mixed, onOneHeater, withResults } from '../tests/rsee-mixed-file.js'
import { taught, withUnits } from '../tests/rsee-office-groups-file.js'
import { box, compass, home, opening, ring, room, zip } from '../tests/sweet-home-fixture.js'

const address = new URL('../dist/studio.html', import.meta.url).href
const widths = [
    [390, 844],
    [1024, 768],
    [1280, 800],
    [1440, 900]
  ],
  isPhone = width => width < 960,
  desktop = widths.filter(([width]) => !isPhone(width))
const zooms = {
  fr: ['L’année', 'Une saison', 'Un mois', 'Trois jours', 'Une heure'],
  en: ['The year', 'A season', 'One month', 'Three days', 'One hour']
}
let browser
beforeAll(async () => {
  browser = await chromium.launch()
})
afterAll(() => browser?.close())

/** Opens the page as a first visit and hands over what went wrong in it. */
async function visit([width, height], language = 'fr', reducedMotion = 'reduce', link = '') {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion }),
    page = await context.newPage(),
    errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto(address + link)
  await calculated(page)
  if (language === 'en') await toEnglish(page)
  return { page, errors, close: () => context.close() }
}
/** The plain box that the page opened with before, from a link. Only it and its like have a type, an area, a side and a bay to set. */
const plainHouse =
  '#study=' +
  encodeURIComponent(
    JSON.stringify(snapshot(true, { inputs: defaults, start: undefined, fig: 'bbio', near: 0, hour: null }))
  )
const visitPlain = (size, language, motion, query = '') => visit(size, language, motion, query + plainHouse)
/** Waits until the picture on screen is that of the settings beside it. */
async function calculated(page) {
  await page.waitForFunction(
    () => document.body.dataset.stale === 'false' && !document.querySelector('.absent.first'),
    null,
    { timeout: 60000 }
  )
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}
/** The page once more without its fast calculation: every figure then takes a year of the library. */
async function libraryAlone(page) {
  await page.addInitScript(() => {
    const find = Document.prototype.getElementById
    Document.prototype.getElementById = function (id) {
      return id === 'fast-engine' ? null : find.call(this, id)
    }
  })
  await page.reload()
  await calculated(page)
}
const top = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate(node => node.getBoundingClientRect().top + scrollY)
/** Shows the figure as its picture, or as the calculation behind it. */
async function view(page, which) {
  const key = page.locator(`[data-key="view-${which}"]`)
  // The picture of a phone leads to its calculation by the link beside the sum.
  await (which === 'calc' && !(await key.isVisible()) ? page.locator('.toNumbers').first() : key).click()
}
/** A phone names the other language in full. */
const toEnglish = page => page.getByRole('button', { name: /^(EN|English)$/ }).click()
/** Help and files stand at the top, behind one word on a phone. */
async function fromTop(page, key, name) {
  const more = page.locator('.more summary')
  if (!(await more.isVisible())) return page.getByRole('button', { name, exact: true }).click()
  await more.click()
  await page.locator(`.more [data-key="${key}"]`).click()
}
const toSave = (page, language = 'fr') => fromTop(page, 'save', { fr: 'Enregistrer', en: 'Save' }[language])
/** What is said of a picture is folded under it on a phone. */
async function openReading(page) {
  const fold = page.locator('[data-key="reading"]')
  if ((await fold.count()) && !(await fold.evaluate(node => node.closest('details').open))) await fold.click()
}
/** On a phone the year waits behind one line. */
async function openYear(page) {
  const line = page.locator('.yearLine')
  if ((await line.count()) && (await line.getAttribute('aria-expanded')) === 'false') await line.click()
}
/** Shows this length of time, from the year under the picture. */
async function zoomTo(page, name) {
  await openYear(page)
  await page.getByRole('button', { name, exact: true }).click()
}
/** Opens the settings of a phone. With a change on trial its button leads to the answer, which leads on to them. */
async function openSettings(page) {
  await page.locator('#foot button').first().click()
  if (await page.locator('#aside .back').count()) await page.locator('#aside .back').click()
}
/** The sheet for a file of the visitor. The way to it stands with the settings. */
async function toFiles(page) {
  await fromMenu(page, 'own-file')
}
/** The houses stand over the headline, where a sheet of a phone can cover them. */
async function toHouses(page) {
  if (await page.locator('#aside .close:visible').count()) await page.locator('#aside .close').click()
}
/** The list of houses, with what can be done with the one on screen. */
async function openHouses(page) {
  await toHouses(page)
  if (!(await page.locator('.houseActs[open]').count())) await page.locator('.houseActs summary').click()
  await page.locator('.houseList').waitFor()
}
async function fromMenu(page, key) {
  await openHouses(page)
  await page.locator(`.houses [data-key="${key}"]`).click()
}
/** A setting of the list. Those that hardly count for the figure on screen are folded under it. */
async function openRow(page, setting) {
  const row = page.locator(`[data-key="set-${setting}"]`)
  if (!(await row.isVisible())) await page.locator('[data-key="unmoved"]').click()
  await row.click()
}
/** A sentence of the picture, wherever it stands: on a low screen it can give way to the accounts. It is there once. */
async function said(page, words) {
  await openReading(page)
  const found = page
    .locator('.stageHead p, .flowLead, .sum > p, .sumFoot > strong, .fromPicture > p')
    .filter({ hasText: words })
  expect(await found.count(), String(words)).toBe(1)
  expect(await found.isVisible(), String(words)).toBe(true)
  return found.innerText()
}
async function choose(page, setting, choice) {
  await openRow(page, setting)
  await page.getByRole('radio').nth(choice).click()
  await calculated(page)
}
/** Leaves the change as it is: one simply goes back to the list. */
const goOn = page => page.locator('#aside .back').first().click()
/** Takes back one change of the variant on screen, by its cross over the list. */
async function giveBack(page, setting) {
  if (await page.locator('#aside .back').count()) await goOn(page)
  await page.locator(`[data-key="undo-${setting}"]`).click()
}
/** Things no state of the page may show. */
async function sound(page, where) {
  const { text, across, room, cut } = await page.evaluate(() => ({
    text: document.body.innerText,
    across: document.documentElement.scrollWidth,
    room: document.documentElement.clientWidth,
    cut: [...document.querySelectorAll('.seg, .sideHead')]
      .filter(node => node.scrollWidth > node.clientWidth + 1)
      .map(node => node.innerText)
  }))
  expect(cut, where + ': buttons cut off').toEqual([])
  expect(text, where).not.toMatch(/\b(undefined|NaN|null|nullnull|\[object)\b/)
  expect(text, where).not.toMatch(/n’a pas pu s’afficher|could not be drawn/)
  expect(across, where + ': wider than the screen').toBeLessThanOrEqual(room)
}

/** The part of the link that holds the study, copied as a visitor does. */
async function copiedLink(page) {
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: text => void (window.copied = text) }
    })
  )
  await toSave(page)
  await command(page, 'Copier le lien')
  await page.locator('.kept').waitFor()
  await page.locator('dialog .close').click()
  return (await page.evaluate(() => window.copied)).replace(/^[^#]*/, '')
}

/** The names of the picture of the heat that lie over the edge of a band. An amount that is set on its band is no fault. */
const namesOnBands = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('g.name text')]
      .filter(text => {
        const svg = text.ownerSVGElement,
          bands = [...svg.parentElement.querySelectorAll('g.stream path')],
          aside = [...text.querySelectorAll('tspan[x]')].reduce((sum, node) => sum + node.textContent.length, 0),
          touched = (i, up) => {
            const { x, width } = text.getExtentOfChar(i),
              spot = new DOMPoint(x + width / 2, text.getStartPositionOfChar(i).y - up).matrixTransform(
                svg.getScreenCTM()
              )
            return bands.some(band => band.isPointInFill(spot.matrixTransform(band.getScreenCTM().inverse())))
          }
        return Array.from({ length: text.getNumberOfChars() - aside }, (_, i) => i).some(
          i => touched(i, 0) || touched(i, 7)
        )
      })
      .map(text => text.textContent)
  )

describe('The page draws everything', () => {
  for (const language of ['fr', 'en'])
    it(`names beside the bands of the heat, ${language}`, { timeout: 120000 }, async () => {
      for (const width of [960, 1040, 1100, 1280]) {
        const { page, close } = await visit([width, 800], language)
        await calculated(page)
        expect(await page.locator('g.name text').count()).toBeGreaterThan(10)
        expect(await namesOnBands(page), width + ' px').toEqual([])
        await close()
      }
    })
  for (const size of widths)
    for (const language of ['fr', 'en'])
      it(`${size[0]} px, ${language}`, { timeout: 120000 }, async () => {
        const { page, errors, close } = await visit(size, language)
        for (const figure of ['bbio', 'dh', 'cep']) {
          await page.locator('#tab-' + figure).click()
          for (const zoom of zooms[language]) {
            await zoomTo(page, zoom)
            await sound(page, [figure, zoom].join(', '))
          }
        }
        if (isPhone(size[0])) await openSettings(page)
        expect(await page.locator('.lever').count()).toBeGreaterThan(10)
        await sound(page, 'the settings')
        expect(errors).toEqual([])
        await close()
      })
})

it(
  'says under the verdict that carbon is not calculated, on a computer and on a phone',
  { timeout: 60000 },
  async () => {
    for (const size of [desktop[0], widths[0]]) {
      const { page, close } = await visit(size)
      expect(await page.locator('.uncounted').innerText()).toBe(
        'Le carbone des matériaux, aussi limité par la RE2020, n’est pas calculé ici.'
      )
      await page.locator('.uncounted .term').click()
      expect(await page.locator('body').innerText()).toMatch(/Ic construction/)
      await close()
    }
  }
)

describe('The page keeps still', () => {
  for (const size of desktop)
    it(
      `${size[0]} px: a change leaves the picture in its place, under a headline of one height`,
      { timeout: 120000 },
      async () => {
        const { page, close } = await visit(size),
          tall = () => page.locator('#verdict').evaluate(node => node.offsetHeight),
          [before, headline] = [await top(page, '#image .frame'), await tall()]
        // The weakest walls exceed two ceilings, which makes the longest headline.
        await choose(page, 'wall', 0)
        expect(Math.abs((await top(page, '#image .frame')) - before)).toBeLessThanOrEqual(4)
        await page.locator('button.back').click()
        await choose(page, 'roof', 0)
        expect(Math.abs((await top(page, '#image .frame')) - before)).toBeLessThanOrEqual(4)
        // The figures under the headline stay in their place as well.
        expect(await tall()).toBe(headline)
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

  it(
    'the year stays where it is from one figure and one length to the next, under every series',
    { timeout: 120000 },
    async () => {
      const { page, close } = await visit([1440, 900])
      // At the foot of the screen, whatever the picture over it takes.
      let before
      for (const near of [zooms.fr.slice(0, 3), zooms.fr.slice(3)]) {
        for (const figure of ['bbio', 'dh', 'cep', 'bbio']) {
          await page.locator('#tab-' + figure).click()
          for (const zoom of near) {
            await zoomTo(page, zoom)
            await page.evaluate(() => scrollTo(0, 0))
            const now = await top(page, '.canvas')
            before ??= now
            expect(Math.abs(now - before), figure + ', ' + zoom).toBeLessThanOrEqual(2)
          }
          const under = await page.locator('#stage').evaluate(node => node.offsetHeight),
            second = page.locator('.layers button').nth(1),
            room = async () => Math.abs((await page.locator('#stage').evaluate(node => node.offsetHeight)) - under)
          // Another series in place of the figure takes the same room.
          await second.click()
          await page.locator('.layers button').first().click()
          expect(await page.locator('.band').count()).toBe(1)
          expect(await room(), figure + ', another series').toBeLessThanOrEqual(2)
          // The last one stays: without any there is no year.
          await second.click()
          expect(await page.locator('.band').count()).toBe(1)
          await page.locator('.layers button').first().click()
          await second.click()
        }
      }
      await close()
    }
  )

  it('a row opened in the accounts moves nothing above it, and stays open elsewhere', { timeout: 120000 }, async () => {
    const { page, close } = await visit([1440, 900]),
      open = () => page.locator('#numbers details').evaluateAll(nodes => nodes.map(node => node.open))
    await view(page, 'calc')
    const places = () =>
      page.evaluate(() =>
        // A click may bring its row into sight: they are read from the top of the page.
        [...document.querySelectorAll('.viewSwitch, .sum, #numbers .lead, #numbers .accounts tr')].map(node =>
          Math.round(node.getBoundingClientRect().top + scrollY)
        )
      )
    const before = await places()
    await page.locator('#numbers summary').first().click()
    await page.locator('#numbers .monthly button').first().click()
    expect(await places()).toEqual(before)
    // Another figure, an hour, another language and back: what was opened is still open.
    await page.locator('#tab-cep').click()
    await zoomTo(page, 'Une heure')
    await toEnglish(page)
    await page.locator('#tab-bbio').click()
    await page.locator('#numbers summary').first().click()
    await page.getByRole('button', { name: 'Forward one hour' }).click()
    expect((await open())[0]).toBe(true)
    await zoomTo(page, 'The year')
    expect(await open()).toEqual([true])
    expect(await page.locator('#numbers .monthly button[aria-expanded="true"]').count()).toBe(1)
    await close()
  })

  it('the way from every picture to its calculation', { timeout: 120000 }, async () => {
    for (const size of [widths[0], widths[3]]) {
      const { page, close } = await visit(size)
      for (const figure of ['bbio', 'dh', 'cep'])
        for (const zoom of zooms.fr) {
          await page.locator('#tab-' + figure).click()
          await zoomTo(page, zoom)
          await page.locator('.toNumbers').click()
          expect(
            await page.locator('#numbers').evaluate(node => {
              const { top } = node.getBoundingClientRect()
              return top >= 0 && top < innerHeight
            }),
            figure + ', ' + zoom
          ).toBe(true)
          await view(page, 'image')
        }
      await close()
    }
  })

  it('on a phone the house stays in sight while a setting is chosen', { timeout: 120000 }, async () => {
    const { page, close } = await visit([390, 844])
    await openSettings(page)
    await choose(page, 'wall', 3)
    const { bottom, sheet, start } = await page.evaluate(() => {
      const picture = document.querySelector('#image .winter').getBoundingClientRect()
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
      await page.locator('.houseActs > summary', { hasText: 'etude.xml' }).waitFor()
      await past(page)
      await calculated(page)
      expect(await page.locator('h1').innerText()).toMatch(/^Dans l’étude, Bbio est sous son plafond$/)
      expect(errors).toEqual([])
      await close()
    }
  )
  it('a study of several homes says so beside each of its figures', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[0])
    await open(page, [study('rangee.xml', { buildings: [{ dwellings: 4 }], full: true })])
    for (const figure of ['bbio', 'dh', 'cep']) {
      await page.locator(`#value-${figure}`).click()
      await page.getByText('Ce fichier décrit 4 logements ensemble.').waitFor()
      await sound(page, figure + ' of four homes')
    }
    await open(page, [study('maison.xml', { full: true })])
    expect(await page.locator('.homes').count()).toBe(0)
    expect(errors).toEqual([])
    await close()
  })
  // Every text, name and tip of the page, hidden or not. The words between two others keep their place.
  const allWords = page =>
    page.evaluate(async () => {
      const closed = [...document.querySelectorAll('details:not([open])')],
        frames = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      for (const fold of closed) fold.open = true
      await frames()
      const nodes = [...document.querySelectorAll('body *')].filter(node => !node.closest('script, style')),
        own = node => [...node.childNodes].filter(({ nodeType }) => nodeType === 3).map(({ data }) => data)
      const words = nodes
        .flatMap(node => [...own(node), ...['title', 'aria-label', 'placeholder'].map(name => node.getAttribute(name))])
        .filter(Boolean)
        .map(text => text.replace(/\s+/g, ' ').trim())
      for (const fold of closed) fold.open = false
      await frames()
      return words
    })
  // On a study of flats these speak of the example house, whose values stand beside those of the file, and of what else
  // the list can open.
  const ofOthers =
    /maison d’exemple|example house|^Décrire une autre maison$|^Describe another house$|une maison enregistrée|a saved house/
  for (const [size, language, file] of [
    [widths[0], 'fr', withYear(networkOffice())],
    [widths[2], 'en', electricOffice]
  ])
    it(
      `${size[0]} px, ${language}: offices have a Bbio, a DH and a Cep, and no word of homes`,
      { timeout: 360000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          ofHomes = /\bmaisons?\b|\bhouses?\b|\blogements?\b|\bhomes?\b|\bflats?\b|\bdwellings?\b/i,
          homes = async where =>
            expect(
              (await allWords(page)).filter(
                text =>
                  ofHomes.test(text) &&
                  !ofOthers.test(text) &&
                  !/Home is the whole year|only above 4 m in a house/.test(text)
              ),
              where
            ).toEqual([])
        await toFiles(page)
        await page.locator('#open-file').setInputFiles({
          name: 'bureaux.xml',
          mimeType: 'text/xml',
          buffer: Buffer.from(file)
        })
        await page.locator('#sheet [data-key="go-on"]').waitFor()
        await homes('what was read')
        await page.locator('#sheet [data-key="go-on"]').click()
        await calculated(page)
        expect(await page.locator('.homes').innerText()).toMatch(
          { fr: /cinq études de bureaux/, en: /five studies of offices/ }[language]
        )
        await sound(page, 'bbio of offices')
        // Ours is above 100 here. The figures end with the bars, inside the margin.
        const past = await page.locator('.twoBar > b').evaluateAll(all => all.map(b => b.scrollWidth - b.clientWidth))
        expect(past).toEqual([0, 0])
        // Their walls do not stand beside those of the example house, which is a home.
        expect(await page.locator('.made').evaluate(table => table.querySelectorAll('thead th').length)).toBe(3)
        await homes('bbio, picture')
        await view(page, 'calc')
        await homes('bbio, calculation')
        // The picture of a phone has no switch: that stands over the calculation.
        const toImage = async () => {
          if (await page.locator('[data-key="view-image"]').isVisible()) await view(page, 'image')
        }
        await page.locator('#tab-dh').click()
        await toImage()
        await calculated(page)
        // This file has no DH: the tab says so, and the one bar is ours.
        expect(await page.locator('.twoBar > b').allInnerTexts()).toEqual([expect.stringMatching(/^[\d,]+$/)])
        expect(await page.locator('.homes').innerText()).toMatch(
          {
            fr: /heures de la journée où il y a du monde\..*cinq études de bureaux/,
            en: /hours of the day with people.*five studies of offices/
          }[language]
        )
        // At night the limit of homes is 26 °C, and 350 is a threshold of homes.
        const ofNight = /la nuit, toujours|at night, always|premier seuil|first threshold|(plus de|dès|over|from) 350/i
        for (const zoom of zooms[language]) {
          await zoomTo(page, zoom)
          await calculated(page)
          for (const which of ['image', 'calc']) {
            await (which === 'calc' ? view(page, which) : toImage())
            await sound(page, `dh of offices, ${zoom}, ${which}`)
            await homes(`dh, ${zoom}, ${which}`)
            expect((await allWords(page)).filter(text => ofNight.test(text))).toEqual([])
          }
          await toImage()
        }
        await page.locator('#tab-cep').click()
        await toImage()
        await calculated(page)
        // On the network Cep and Cep,nr part: the study and ours for each. The other file has no Cep, and the one bar is ours.
        expect(await page.locator('.twoBar').count()).toBe(file === electricOffice ? 1 : 4)
        expect(await page.locator('.homes').innerText()).toMatch(
          {
            fr: /cinq études de bureaux.*suit seulement le texte publié/,
            en: /five studies of offices.*follows the published text only/
          }[language]
        )
        for (const zoom of zooms[language]) {
          await zoomTo(page, zoom)
          await calculated(page)
          for (const which of ['image', 'calc']) {
            await (which === 'calc' ? view(page, which) : toImage())
            await sound(page, `cep of offices, ${zoom}, ${which}`)
            await homes(`cep, ${zoom}, ${which}`)
          }
          await toImage()
        }
        // The allowance names the DH that it follows from, which is not the one in the tab.
        // The ceilings are said to stand above only where the file has them.
        await zoomTo(page, zooms[language][0])
        await view(page, 'calc')
        expect((await allWords(page)).join(' ')).toMatch({ fr: /DH selon le texte/, en: /DH by the text/ }[language])
        expect((await allWords(page)).join(' ')).toMatch(
          file === electricOffice ? /the file does not give that of Cep/ : /Ceux de l’étude sont au-dessus/
        )
        await toImage()
        await page.locator('[data-key="rules-why"]').click()
        await expect
          .poll(() => page.locator('#rules').innerText())
          .toMatch(
            {
              fr: /Ici ce choix ne change que la météo d’été/,
              en: /Here this choice changes only the summer weather/
            }[language]
          )
        expect(errors).toEqual([])
        await close()
      }
    )
  for (const [size, language, usage, groups] of [
    [widths[0], 'fr', 4, 1],
    [widths[0], 'en', 5, 1],
    [widths[2], 'en', 7, 2],
    [widths[2], 'fr', 3, 2]
  ])
    it(
      `${size[0]} px, ${language}: a building of use ${usage} has its Bbio, and no word of homes or of another use`,
      { timeout: 240000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          others =
            usage === 3
              ? /\bmaisons?\b|\bhouses?\b|\blogements?\b|\bhomes?\b|\bflats?\b|\bdwellings?\b/i
              : /\bmaisons?\b|\bhouses?\b|\blogements?\b|\bhomes?\b|\bflats?\b|\bdwellings?\b|\b(des|les|ces) bureaux\b|\b(the|these|of) offices\b/i,
          own = async where =>
            expect(
              (await allWords(page)).filter(
                text =>
                  others.test(text) &&
                  !ofOthers.test(text) &&
                  !/Home is the whole year|only above 4 m in a house/.test(text)
              ),
              where
            ).toEqual([]),
          toImage = async () => {
            if (await page.locator('[data-key="view-image"]').isVisible()) await view(page, 'image')
          }
        await toFiles(page)
        await page.locator('#open-file').setInputFiles({
          name: 'etude.xml',
          mimeType: 'text/xml',
          buffer: Buffer.from(roomsFile(usage, groups))
        })
        await page.locator('#sheet [data-key="go-on"]').waitFor()
        await own('what was read')
        await page.locator('#sheet [data-key="go-on"]').click()
        await calculated(page)
        expect(await page.locator('.homes').innerText()).toMatch(
          {
            3: /Des bureaux.*2 groupes.*aucune étude de bureaux en plusieurs groupes/,
            4: /Une école primaire.*aucune étude/,
            5: /A secondary school.*any study of a school/,
            7: /A building for higher education.*2 groups.*only one study/
          }[usage]
        )
        for (const zoom of zooms[language]) {
          await zoomTo(page, zoom)
          await calculated(page)
          for (const which of ['image', 'calc']) {
            await (which === 'calc' ? view(page, which) : toImage())
            await sound(page, `bbio of use ${usage}, ${zoom}, ${which}`)
            await own(`bbio, ${zoom}, ${which}`)
          }
          await toImage()
        }
        for (const fig of ['dh', 'cep']) {
          await page.locator('#tab-' + fig).click()
          expect(await page.locator('#image .reasons').innerText()).toMatch(
            usage === 4 || usage === 5
              ? { fr: /que le Bbio/, en: /only calculates the Bbio/ }[language]
              : { fr: /inertie/, en: /inertia/ }[language]
          )
          await sound(page, fig + ' of use ' + usage)
          await own(fig)
        }
        // After a reload it is the same study.
        await page.locator('#tab-bbio').click()
        const said = await page.locator('.homes').innerText()
        await page.reload()
        await calculated(page)
        expect(await page.locator('.homes').innerText()).toBe(said)
        expect(errors).toEqual([])
        await close()
      }
    )
  for (const [size, language, usage] of [
    [widths[0], 'fr', 7],
    [widths[0], 'en', 3],
    [widths[2], 'fr', 3],
    [widths[2], 'en', 7]
  ])
    it(
      `${size[0]} px, ${language}: the groups of a building of use ${usage} have a DH each, and no Cep`,
      { timeout: 240000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          ofHomes = /\bmaisons?\b|\bhouses?\b|\blogements?\b|\bhomes?\b|\bflats?\b|\bdwellings?\b/i,
          offices = /\b(des|les|ces) bureaux\b|\b(the|these|of) offices\b/i,
          own = async where =>
            expect(
              (await allWords(page)).filter(
                text =>
                  (ofHomes.test(text) || (usage !== 3 && offices.test(text))) &&
                  !ofOthers.test(text) &&
                  !/Home is the whole year|only above 4 m in a house/.test(text)
              ),
              where
            ).toEqual([]),
          chosen = part => page.locator(`[data-key="part-${part}"]`).getAttribute('aria-pressed'),
          toImage = async () => {
            if (await page.locator('[data-key="view-image"]').isVisible()) await view(page, 'image')
          }
        await toFiles(page)
        await page.locator('#open-file').setInputFiles({
          name: 'etude.xml',
          mimeType: 'text/xml',
          buffer: Buffer.from(equippedFile(usage))
        })
        await page.locator('#sheet [data-key="go-on"]').waitFor()
        await own('what was read')
        await page.locator('#sheet [data-key="go-on"]').click()
        await calculated(page)
        await page.locator('#tab-dh').click()
        // The study and our calculation, for each group.
        const values = async () => page.locator('.twoBar > b').allInnerTexts(),
          before = await values()
        expect(before).toHaveLength(4)
        expect([before[0], before[2]]).toEqual(['700', '900'])
        for (const value of before) expect(value).toMatch(/^\d/)
        expect(await page.locator('.homes').first().innerText()).toMatch(
          { fr: /en 2 groupes.*Chacun a ses températures et son DH/, en: /in 2 groups.*its own DH/ }[language]
        )
        expect(await chosen(1)).toBe('true')
        for (const part of [1, 0]) {
          await toImage()
          await page.locator(`[data-key="part-${part}"]`).click()
          expect(await chosen(part)).toBe('true')
          for (const zoom of zooms[language]) {
            await zoomTo(page, zoom)
            await calculated(page)
            for (const which of ['image', 'calc']) {
              await (which === 'calc' ? view(page, which) : toImage())
              await sound(page, `dh of group ${part + 1} of use ${usage}, ${zoom}, ${which}`)
              await own(`dh of group ${part + 1}, ${zoom}, ${which}`)
            }
          }
        }
        await toImage()
        await page.locator('#tab-cep').click()
        expect(await page.locator('#image .reasons').innerText()).toMatch(
          { fr: /chauffage d’un tel bâtiment/, en: /heating of such a building/ }[language]
        )
        await sound(page, 'cep of use ' + usage)
        await own('cep')
        // After a reload it is the same study, with the same group.
        await page.locator('#tab-dh').click()
        await page.waitForTimeout(1200)
        await page.reload()
        await calculated(page)
        expect(await chosen(0)).toBe('true')
        expect(await values()).toEqual(before)
        expect(errors).toEqual([])
        await close()
      }
    )
  for (const [size, language, usage] of [
    [widths[0], 'fr', 7],
    [widths[0], 'en', 3],
    [widths[2], 'fr', 3],
    [widths[2], 'en', 7]
  ])
    it(
      `${size[0]} px, ${language}: the groups of a building of use ${usage} have one Cep, that of the building`,
      { timeout: 240000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          ofHomes = /\bmaisons?\b|\bhouses?\b|\blogements?\b|\bhomes?\b|\bflats?\b|\bdwellings?\b/i,
          offices = /\b(des|les|ces) bureaux\b|\b(the|these|of) offices\b/i,
          file = withYear(withUnits())
        await toFiles(page)
        await page.locator('#open-file').setInputFiles({
          name: 'etude.xml',
          mimeType: 'text/xml',
          buffer: Buffer.from(usage === 7 ? taught(file) : file)
        })
        await page.locator('#sheet [data-key="go-on"]').click()
        await calculated(page)
        await page.locator('#tab-cep').click()
        // Those of the study beside ours, for Cep and for Cep,nr.
        const values = await page.locator('.twoBar > b').allInnerTexts()
        expect([values[0], values[2]]).toEqual(language === 'fr' ? ['70,0', '65,0'] : ['70.0', '65.0'])
        for (const value of [values[1], values[3]]) expect(value).toMatch(/^\d/)
        expect(await page.locator('.partSwitch').count()).toBe(0)
        expect(await page.locator('.homes').first().innerText()).toMatch(
          { fr: /2 groupes.*Cep est celui du bâtiment entier/, en: /2 groups.*Cep is that of the whole building/ }[
            language
          ]
        )
        for (const zoom of zooms[language]) {
          await zoomTo(page, zoom)
          await calculated(page)
          for (const which of ['image', 'calc']) {
            if (which === 'calc' || (await page.locator('[data-key="view-image"]').isVisible())) await view(page, which)
            const where = `cep of use ${usage}, ${zoom}, ${which}`
            await sound(page, where)
            expect(
              (await allWords(page)).filter(
                text =>
                  (ofHomes.test(text) || (usage !== 3 && offices.test(text))) &&
                  !ofOthers.test(text) &&
                  !/Home is the whole year|only above 4 m in a house/.test(text)
              ),
              where
            ).toEqual([])
          }
          if (await page.locator('[data-key="view-image"]').isVisible()) await view(page, 'image')
        }
        expect(errors).toEqual([])
        await close()
      }
    )
  for (const [size, language] of [
    [widths[0], 'fr'],
    [widths[2], 'en']
  ])
    it(
      `${size[0]} px, ${language}: a school with its canteen and its sports hall has a Bbio for each, and nothing else`,
      { timeout: 240000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          file = besideEachOther(roomsFile(5, 1, '2026-07-06'), roomsFile(26), roomsFile(25)),
          seen = new Set()
        await toFiles(page)
        await page
          .locator('#open-file')
          .setInputFiles({ name: 'ecole.xml', mimeType: 'text/xml', buffer: Buffer.from(file) })
        await page.locator('#sheet [data-key="go-on"]').click()
        await calculated(page)
        for (const use of ['canteen', 'sports-hall', 'secondary-school']) {
          await page.locator('#tab-bbio').click()
          await page.locator(`[data-key="use-${use}"]`).click()
          await calculated(page)
          expect(await page.locator(`[data-key="use-${use}"]`).getAttribute('aria-pressed')).toBe('true')
          await sound(page, 'bbio of ' + use)
          seen.add((await page.locator('.twoBar > b').allInnerTexts()).join())
          for (const fig of ['dh', 'cep']) {
            await page.locator('#tab-' + fig).click()
            expect(await page.locator('#image .reasons').innerText()).toMatch(
              {
                fr: /que le Bbio d’un bâtiment qui réunit ces usages/,
                en: /only calculate the Bbio of a building with/
              }[language]
            )
            await sound(page, `${fig} of ${use}`)
          }
        }
        expect(seen.size).toBe(3)
        expect(errors).toEqual([])
        await close()
      }
    )
  for (const [size, language] of [
    [widths[0], 'fr'],
    [widths[0], 'en'],
    [widths[2], 'fr'],
    [widths[2], 'en']
  ])
    it(
      `${size[0]} px, ${language}: homes and offices in one building are shown one at a time, with the Bbio of both`,
      { timeout: 240000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          open = async text => {
            await toFiles(page)
            await page
              .locator('#open-file')
              .setInputFiles({ name: 'mixte.xml', mimeType: 'text/xml', buffer: Buffer.from(text) })
            await page.locator('#sheet [data-key="go-on"]').click()
            await calculated(page)
          },
          bars = () => page.locator('.twoBar > b').allInnerTexts(),
          to = async use => {
            await page.locator(`[data-key="use-${use}"]`).click()
            await calculated(page)
            expect(await page.locator(`[data-key="use-${use}"]`).getAttribute('aria-pressed')).toBe('true')
          }
        await open(withResults(mixed))
        // The study and ours for the building, then ours for the part on screen.
        const homes = await bars()
        expect(homes.length).toBe(3)
        for (const value of homes) expect(value).toMatch(/^\d/)
        expect(await page.locator('.homes').innerText()).toMatch(
          { fr: /celui du bâtiment entier.*aucune étude/, en: /that of the whole building.*any study/ }[language]
        )
        await sound(page, 'bbio of the homes')
        await to('offices')
        const offices = await bars()
        expect(offices.slice(0, 2)).toEqual(homes.slice(0, 2))
        expect(offices[2]).not.toBe(homes[2])
        // With the lowered summer of zone H1c our DH of these offices stays under its ceiling. By the text it is above it, and that
        // of the study is not: the line under the headline says whose it is.
        const whose = { fr: /Notre calcul, dépassement · DH/, en: /Our calculation, excess · DH/ }[language]
        expect(await page.locator('body').innerText()).toMatch(
          { fr: /Notre calcul, marge · DH/, en: /Our calculation, headroom · DH/ }[language]
        )
        await calculateBy(page, 'text')
        expect(await page.locator('body').innerText()).toMatch(whose)
        await calculateBy(page, 'closest')
        expect(await bars()).toEqual(offices)
        await sound(page, 'bbio of the offices')
        await view(page, 'calc')
        await sound(page, 'bbio of the offices, calculation')
        await page.locator('#tab-dh').click()
        await calculated(page)
        expect(await page.locator('#tab-dh').innerText()).toMatch(/640/)
        await sound(page, 'dh of the offices')
        await to('homes')
        expect(await page.locator('#tab-dh').innerText()).toMatch(/900/)
        await sound(page, 'dh of the homes')
        await page.locator('#tab-cep').click()
        expect(await page.locator('#image .reasons').innerText()).toMatch(
          { fr: /Le Cep est celui du bâtiment entier/, en: /Cep is that of the whole building/ }[language]
        )
        await sound(page, 'no cep')
        // After a reload the file is gone: its figures stay, and the other part waits for it.
        await page.locator('#tab-bbio').click()
        await page.reload()
        await calculated(page)
        expect(await bars()).toEqual(homes)
        expect(await page.locator('[data-key="use-offices"]').isDisabled()).toBe(true)
        await sound(page, 'after a reload')
        await open(onOneHeater)
        expect((await bars()).length).toBe(3)
        await page.locator('#tab-dh').click()
        expect(await page.locator('#image .reasons').innerText()).toMatch(
          { fr: /sert les logements et les bureaux/, en: /serves the homes and the offices/ }[language]
        )
        await sound(page, 'no dh')
        expect(errors).toEqual([])
        await close()
      }
    )
  it(
    'offices with cooling have a DH beside that of their file, and without a readable exchanger only a Bbio',
    { timeout: 240000 },
    async () => {
      const { page, errors, close } = await visit(widths[2]),
        open = async text => {
          await toFiles(page)
          await page
            .locator('#open-file')
            .setInputFiles({ name: 'bureaux.xml', mimeType: 'text/xml', buffer: Buffer.from(text) })
          await page.locator('#sheet [data-key="go-on"]').click()
          await calculated(page)
          await page.locator('#tab-dh').click()
        }
      await open(cooledOffice)
      expect(await page.locator('.homes').innerText()).toMatch(
        /Il y a une climatisation, mais le DH se calcule comme si elle était éteinte/
      )
      // That of the study and ours, against the ceiling of offices.
      expect(await page.locator('.twoBar').count()).toBe(2)
      expect(await page.locator('#tab-dh').innerText()).toMatch(/1\s150/)
      // Both calculations are there, with the one rule that offices have.
      await page.locator('[data-key="rules-why"]').click()
      await page.locator('#rules li').first().waitFor()
      expect(await page.locator('#rules').innerText()).toMatch(/facteur solaire/)
      await sound(page, 'dh of cooled offices')
      // Their Cep is that of the file alone, with the equipment that is not calculated.
      await page.locator('#tab-cep').click()
      expect(await page.locator('#image').innerText()).toMatch(/Notre calcul ne donne pas de Cep[^]*climatisation/)
      await sound(page, 'cep of cooled offices')
      await open(change(officeFile, ['<Epsilon>0.8<', '<Epsilon>0<']))
      expect(await page.locator('#tab-bbio').innerText()).toMatch(/\d/)
      expect(await page.locator('#image').innerText()).toMatch(/Notre calcul ne donne pas de DH[^]*échangeur/)
      await sound(page, 'refused offices')
      expect(errors).toEqual([])
      await close()
    }
  )
  it('cuts no amount beside a month of a large building, at any width', { timeout: 120000 }, async () => {
    for (const language of ['fr', 'en']) {
      const { page, errors, close } = await visit(widths[2], language)
      await toFiles(page)
      await page.locator('#open-file').setInputFiles({
        name: 'immeuble.xml',
        mimeType: 'text/xml',
        buffer: Buffer.from(homesFile(8, { usage: 2 }).replace(/<Choix_PM_GPM>2</, '<Choix_PM_GPM>1<'))
      })
      await page.locator('#sheet [data-key="go-on-without"]').click()
      await calculated(page)
      const units = new Set()
      for (const width of [768, 800, 880, 960, 1100, 1180, 1220, 1280, 1340, 1440, 1700]) {
        await page.setViewportSize({ width, height: 800 })
        // The line that opens the year goes away on a wide screen, with the next drawing.
        await calculated(page)
        await openYear(page)
        await expect
          .poll(() =>
            page.locator('.months > button').evaluateAll(all =>
              all.flatMap(month => {
                const end = month.getBoundingClientRect().right
                return [...month.children].some(word => word.getBoundingClientRect().right > end)
                  ? [month.innerText]
                  : []
              })
            )
          )
          .toEqual([])
        // On a narrow line there are no amounts, and so no unit.
        for (const unit of await page.locator('.months small').allInnerTexts()) if (unit) units.add(unit)
      }
      expect([...units].sort()).toEqual(['MWh', 'kWh'])
      expect(errors).toEqual([])
      await close()
    }
  })
  for (const [size, language] of [
    [widths[0], 'fr'],
    [widths[0], 'en'],
    [widths[2], 'fr'],
    [widths[2], 'en']
  ])
    it(`${size[0]} px, ${language}: a block of flats is never called a house`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size, language),
        houses = async where =>
          expect(
            (await allWords(page)).filter(text => /\bmaisons?\b|\bhouses?\b/i.test(text) && !ofOthers.test(text)),
            where
          ).toEqual([])
      await toFiles(page)
      await page.locator('#open-file').setInputFiles({
        name: 'immeuble.xml',
        mimeType: 'text/xml',
        buffer: Buffer.from(homesFile(8, { usage: 2 }).replace(/<Choix_PM_GPM>2</, '<Choix_PM_GPM>1<'))
      })
      // Its shutters have no settings: the page asks for them, and has no DH before the answer.
      await page.locator('#sheet [data-key="go-on-without"]').waitFor()
      await houses('what was read')
      await page.locator('#sheet [data-key="go-on-without"]').click()
      await calculated(page)
      await page.locator('#tab-dh').click()
      await houses('a question in the place of DH')
      await page.locator('[data-key="to-answer"]').click()
      await page.locator('#sheet [data-key="go-on"]').click()
      await calculated(page)
      for (const figure of ['bbio', 'dh', 'cep']) {
        await page.locator('#tab-' + figure).click()
        await calculated(page)
        // A phone shows the way back to the picture only from its calculation.
        if (await page.locator('[data-key="view-image"]').isVisible()) await view(page, 'image')
        const said = await page.locator('.homes').innerText()
        expect(said).toMatch({ fr: /^Un bâtiment de 8 logements\./, en: /^A building of 8 flats\./ }[language])
        // Bbio is drawn for the building, the other two for the average flat of 100 m².
        expect(/100 m²/.test(said), figure).toBe(figure !== 'bbio')
        await sound(page, figure + ' of flats')
        await houses(figure + ', picture')
        await view(page, 'calc')
        await houses(figure + ', calculation')
      }
      // The need of the building is brought to one flat before it stands beside the heating of one.
      const why = await page.locator('#image').innerText(),
        [, ours, need] = why.match(/(?:Pourquoi|Why) ([\d\s,.]+) kWh .*? (?:et|and) ([\d\s,.]+?) (?:dans|in)/),
        kwh = text => Number(text.replace(/\D/g, ''))
      expect(kwh(need) / kwh(ours)).toBeGreaterThan(0.5)
      expect(kwh(need) / kwh(ours)).toBeLessThan(2.5)
      if (!isPhone(size[0]))
        for (const figure of ['bbio', 'dh', 'cep']) {
          await page.locator('#tab-' + figure).click()
          await view(page, 'image')
          for (const period of { fr: ['Trois jours', 'Une heure'], en: ['Three days', 'One hour'] }[language]) {
            await zoomTo(page, period)
            await houses(figure + ', ' + period)
          }
        }
      // The library writes the envelope of a house only.
      await toSave(page, language)
      await houses('what can be saved')
      expect(await page.locator('#sheet').innerText()).not.toMatch(/RSEE/)
      expect(errors).toEqual([])
      await close()
    })
  it('a link made from a copy on disk is whole and holds no local path', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[3])
    expect(page.url()).toMatch(/^file:/)
    await toSave(page)
    // Without the right to copy, the link is given to be copied by hand.
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } })
    )
    await page.getByRole('button', { name: 'Copier le lien', exact: true }).click()
    const link = await page.locator('.answer textarea').inputValue()
    expect(link).toMatch(/^https:\/\/[^#]+\/#.{20,}$/)
    expect(link).not.toContain('file:')
    await close()
  })
  for (const size of [widths[0], widths[3]])
    it(
      `${size[0]} px: saves the envelope as an RSEE and says what the file leaves out`,
      { timeout: 120000 },
      async () => {
        const { page, errors, close } = await visitPlain(size)
        const bbio = await page.locator('#value-bbio').innerText()
        await toSave(page)
        await page.getByText('Données et formats techniques').click()
        const [file] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /RSEE/ }).click()
        ])
        expect(file.suggestedFilename()).toBe('atelier-plain-pied-rectangulaire-tours-enveloppe.xml')
        // Opened again, the file gives the same house: the page reads what it writes.
        expect(await page.locator('.exportNotes li').count()).toBeGreaterThan(6)
        await sound(page, 'files')
        await page.locator('dialog .close').click()
        await toFiles(page)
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

describe('A year on its way', () => {
  it('shows Bbio, then DH, before the rest, and the headline waits for all', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await fromMenu(page, 'entry')
    await page.locator('#own-width').fill('11')
    await page.locator('[data-key="described"]').click()
    await calculated(page)
    // Every state of the tabs, as it is drawn, until the picture is that of the new house.
    await page.evaluate(() => {
      window.states = []
      const text = selector => document.querySelector(selector)?.innerText
      const look = () => {
        const waits = document.body.dataset.stale === 'true',
          state = {
            waits,
            headline: text('#headline'),
            tabs: ['bbio', 'dh', 'cep'].map(key => [
              document.querySelector('#tab-' + key).classList.contains('ahead'),
              text('#value-' + key)
            ])
          }
        if (JSON.stringify(state) !== JSON.stringify(window.states.at(-1))) window.states.push(state)
      }
      look()
      new MutationObserver(look).observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true
      })
    })
    await choose(page, 'wall', 0)
    await calculated(page)
    const states = await page.evaluate(() => window.states),
      waiting = states.filter(({ waits }) => waits),
      ahead = ({ tabs }) => tabs.map(([early]) => early).join(),
      [first, last] = [states[0], states.at(-1)]
    expect([...new Set(waiting.map(ahead))]).toEqual(['false,false,false', 'true,false,false', 'true,true,false'])
    for (const { headline, tabs } of waiting) {
      expect(headline).toBe(first.headline)
      tabs.forEach(([early, value], i) => expect(value).toBe((early ? last : first).tabs[i][1]))
    }
    expect(last.tabs[0][1]).not.toBe(first.tabs[0][1])
    expect(errors).toEqual([])
    await close()
  })
})

const study = (name, options) => ({ name, mimeType: 'text/xml', buffer: Buffer.from(syntheticRsee(options)) })
const command = (page, name) => page.getByRole('button', { name, exact: true }).click()
/** Waits until a file is on the page, and goes on past what was read of a study, without an answer. */
async function past(page) {
  await page.waitForFunction(
    () => !document.querySelector('#sheet').open || document.querySelector('#sheet [data-key="go-on"]')
  )
  const step = page.locator('#sheet [data-key="go-on"]')
  if (!(await step.count())) return
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('#sheet').open)
}
/** Opens files through the sheet and waits for the year of the last one. */
async function open(page, files) {
  await toFiles(page)
  await page.locator('#open-file').setInputFiles(files)
  await past(page)
  await calculated(page)
}
/** The other houses of the list, by name. */
const elsewhere = '.houseItem:not([aria-current])'
const others = async page => {
  await openHouses(page)
  const names = await page.locator(elsewhere + ' b').allTextContents()
  await page.keyboard.press('Escape')
  return names
}
const swap = async page => {
  await openHouses(page)
  await page.locator(elsewhere).first().click()
  await calculated(page)
}
const headline = page => page.locator('#headline').innerText()
const value = page => page.locator('#value-bbio').innerText()
const focused = page => page.evaluate(() => document.activeElement.id)
/** A year with the columns of the method, one cold hour apart. */
const year = (name, rows = 8760, warm = 10) => ({
  name,
  mimeType: 'text/csv',
  buffer: Buffer.from(
    ['h,Te0,Teciel,Teau,IDn,Idi,Gamma,Psi,we0,Vent']
      .concat(Array.from({ length: rows }, (_, h) => `${h},${h === 5 ? 1 : warm},2,11,0,0,0,0,6,3`))
      .join('\n')
  )
})

describe('The example and the houses of the visitor', () => {
  it('each keeps its changes, its comparison and its year', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    expect(await others(page)).toEqual([])
    await choose(page, 'wall', 0)
    const mine = await value(page)
    await open(page, study('une.xml'))
    expect(await focused(page)).toBe('headline')
    expect(await headline(page)).toMatch(/^Dans l’étude, Bbio est sous/)
    expect(await page.locator('#aside .ofStudy').innerText()).toMatch(/une\.xml/)
    expect(await others(page)).toEqual(['La maison d’exemple'])
    // The change: the change is still on trial there, and nothing is calculated again.
    await swap(page)
    expect(await value(page)).toBe(mine)
    expect(await page.locator('.trial').count()).toBe(1)
    expect(await focused(page)).toBe('headline')
    expect(await others(page)).toEqual(['une.xml'])
    // The same study is not opened twice.
    await open(page, study('une.xml'))
    expect(await headline(page)).toMatch(/^Dans l’étude, Bbio est sous/)
    expect(await page.locator('#toast').isHidden()).toBe(true)
    expect(errors).toEqual([])
    await close()
  })

  it('variants of a house stand beside it, and are found again after a reload', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2]),
      chips = () => page.locator('.variants > button > span').allInnerTexts(),
      on = () => page.locator('.variants > [aria-pressed="true"] > span').innerText()
    expect(await page.locator('.variants').count()).toBe(0)
    const first = await value(page)
    await choose(page, 'wall', 0)
    const mine = await value(page),
      kept = await on()
    expect(kept).toMatch(/^Murs/)
    await page.locator('[data-key="variant-house"]').click()
    await calculated(page)
    expect(await value(page)).toBe(first)
    await page.reload()
    await calculated(page)
    expect(await chips()).toEqual(['L’exemple', kept])
    await page.locator('.variants > button').nth(1).click()
    await calculated(page)
    expect(await value(page)).toBe(mine)
    // It becomes a house of the visitor, and the example stays what it is.
    await page.locator('[data-key="make-mine"]').click()
    await calculated(page)
    expect(await value(page)).toBe(mine)
    expect(await page.locator('.houseActs > summary b').innerText()).toBe('Votre maison')
    expect(await page.locator('.variants').count()).toBe(0)
    expect(errors).toEqual([])
    await close()
  })
  it.each([widths[0], widths[2]])('a table compares them, at %i × %i', { timeout: 120000 }, async (...size) => {
    const { page, errors, close } = await visit(size),
      ready = () =>
        page.waitForFunction(() => !document.querySelector('.comparison .waiting'), null, { timeout: 60000 }),
      shown = key => page.locator(`tr.result:not(.rowName) .amount > b`).nth(key).innerText()
    if (isPhone(size[0])) await openSettings(page)
    await choose(page, 'wall', 0)
    if (await page.locator('#aside .close:visible').count()) await page.locator('#aside .close').click()
    await page.locator('[data-key="compare"]').click()
    await ready()
    expect(await page.locator('.columnName').allInnerTexts()).toEqual(['L’exemple', expect.stringMatching(/^Murs/)])
    expect(await page.locator('.conclusion').innerText()).toMatch(/Murs/)
    expect(await page.locator('.comparison .here').count()).toBeGreaterThan(5)
    const [before, after] = [await shown(0), await shown(1)]
    expect(before).not.toBe(after)
    // The page itself never scrolls sideways: the table does.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.locator('[data-key="compare-new"]').click()
    await ready()
    expect(await page.locator('.columnName').count()).toBe(3)
    // Its name leads to its picture, and the browser back to the table. The new one changed nothing, so it went.
    await page.locator('.columnName').nth(1).click()
    await calculated(page)
    expect(await page.locator('.comparison').count()).toBe(0)
    await page.goBack()
    await page.locator('.comparison').waitFor()
    await page.locator('[data-key^="drop-"]').first().click()
    expect(await page.locator('.columnName').count()).toBe(1)
    await page.locator('#toast .link').click()
    expect(await page.locator('.columnName').count()).toBe(2)
    expect(errors).toEqual([])
    await close()
  })
  it('an older house says that nothing insulates its floor, and keeps it', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await fromMenu(page, 'entry')
    await page.locator('#own-storeys').selectOption('two')
    await page.locator('[data-key="described"]').click()
    await calculated(page)
    const before = Number((await value(page)).replace(',', '.'))
    await choose(page, 'slab', 0)
    await calculated(page)
    expect(Number((await value(page)).replace(',', '.'))).toBeGreaterThan(before)
    expect(await page.locator('#aside').innerText()).toContain('Isolation du sol')
    await page.waitForTimeout(700)
    await page.reload()
    await calculated(page)
    expect(Number((await value(page)).replace(',', '.'))).toBeGreaterThan(before)
    expect(errors).toEqual([])
    await close()
  })
  it('any number of houses stand in a list, and can be named, removed and put back', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    // Three houses one after the other, each with an answer of its own.
    for (const width of ['14', '15', '16']) {
      await fromMenu(page, 'entry')
      await page.locator('#own-width').fill(width)
      await page.locator('#own-width').press('Tab')
      await page.locator('[data-key="described"]').click()
    }
    // The last one that was on screen comes first, under the example.
    expect(await others(page)).toEqual(['La maison d’exemple', 'Votre maison 2', 'Votre maison'])
    const widthOf = async name => {
      await openHouses(page)
      await page.locator('.houseItem', { hasText: name }).last().click()
      await fromMenu(page, 'own')
      const width = await page.locator('#own-width').inputValue()
      await page.locator('[data-key="described"]').click()
      return width
    }
    expect(await widthOf('Votre maison 2')).toBe('15')
    await fromMenu(page, 'house-rename')
    // Typed key by key: the page is drawn again in between, and leaves what is typed.
    await page.locator('#house-name').press('ControlOrMeta+a')
    for (const letter of 'Au bord du canal') {
      await page.locator('#house-name').press(letter === ' ' ? 'Space' : letter)
      await page.locator('header [lang="fr"][aria-pressed]').evaluate(button => {
        button.dispatchEvent(new window.MouseEvent('click'))
        return new Promise(done => window.requestAnimationFrame(() => window.requestAnimationFrame(done)))
      })
    }
    expect(await page.locator('#house-name').inputValue()).toBe('Au bord du canal')
    await page.locator('#house-name').press('Enter')
    expect(await page.locator('.houseActs > summary b').innerText()).toBe('Au bord du canal')
    await page.keyboard.press('Escape')
    // Escape in the box leaves the name, and the list open.
    await fromMenu(page, 'house-rename')
    await page.locator('#house-name').fill('Autre')
    await page.locator('#house-name').press('Escape')
    expect(await page.locator('.houseActs > summary b').innerText()).toBe('Au bord du canal')
    expect(await page.locator('.houseActs[open]').count()).toBe(1)
    // Every other house of the visitor can be renamed from its own row, which is shaded as a whole.
    const other = page.locator('.ownHouses li:not(.on)').first()
    await other.locator('.houseItem').hover()
    expect(await other.evaluate(row => getComputedStyle(row).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')
    await other.locator('[data-key^="rename-"]').click()
    await page.locator('#house-name').press('Escape')
    // The house on screen goes: the example takes its place, until that is undone.
    await page.locator('.ownHouses li.on [data-key^="remove-"]').click()
    expect(await page.locator('.houseActs > summary b').innerText()).toBe('L’exemple')
    expect(await page.locator('#toast').innerText()).toMatch(/Retirée de la liste\s: Au bord du canal/)
    await page.getByRole('button', { name: 'Annuler', exact: true }).click()
    expect(await widthOf('Au bord du canal')).toBe('15')
    expect((await others(page)).toSorted()).toEqual(['La maison d’exemple', 'Votre maison', 'Votre maison 3'])
    // Another tab has the same list. What it removes goes here too.
    await page.waitForTimeout(700)
    const tab = await page.context().newPage()
    await tab.goto(address)
    await openHouses(tab)
    expect(await tab.locator('.ownHouses b').allTextContents()).toEqual([
      'Au bord du canal',
      'Votre maison 3',
      'Votre maison'
    ])
    await tab.locator('.ownHouses li', { hasText: 'Votre maison 3' }).locator('[data-key^="remove-"]').click()
    await expect.poll(() => others(page)).toEqual(['La maison d’exemple', 'Votre maison'])
    expect(errors).toEqual([])
    await close()
  })

  it('the way back moves nothing and stays inside the page', { timeout: 240000 }, async () => {
    for (const size of [[360, 740], ...widths])
      for (const language of ['fr', 'en']) {
        const { page, errors, close } = await visit(size, language)
        await toFiles(page)
        await sound(page, 'open')
        await page.locator('#open-file').setInputFiles(study('une-etude-au-nom-vraiment-tres-long-pour-un-menu.xml'))
        await past(page)
        await calculated(page)
        await sound(page, 'a long name ' + size)
        const before = await top(page, '#image')
        await swap(page)
        await sound(page, 'the way back to a long name ' + size)
        // On a phone the headline of each house has its own number of lines.
        if (!isPhone(size[0])) expect(await top(page, '#image'), size + language).toBe(before)
        await toSave(page, language)
        await sound(page, 'save ' + size)
        expect(errors).toEqual([])
        await close()
      }
  })

  for (const size of desktop)
    it(
      `${size[0]} px: a change to a study leaves no word of the headline over another`,
      { timeout: 60000 },
      async () => {
        const { page, close } = await visit(size)
        const before = await top(page, '#image')
        await open(page, study('une-etude-au-nom-long.xml'))
        expect(await top(page, '#image')).toBe(before)
        await choose(page, 'future', 2)
        expect(await top(page, '#image')).toBe(before)
        const over = await page.evaluate(() => {
          const boxes = [...document.querySelectorAll('.verdictLine :is(h1, summary, button)')]
            .filter(node => node.checkVisibility() && !node.closest('.readings'))
            .map(node => [node.innerText, node.getBoundingClientRect()])
            .filter(([, box]) => box.width)
          return boxes.flatMap(([a, x], i) =>
            boxes
              .slice(i + 1)
              .flatMap(([b, y]) =>
                x.right > y.left + 1 && y.right > x.left + 1 && x.bottom > y.top + 1 && y.bottom > x.top + 1
                  ? [a + ' / ' + b]
                  : []
              )
          )
        })
        expect(over).toEqual([])
        await close()
      }
    )
})

describe('Opening', () => {
  it('a refusal names the file, changes nothing and leads to another choice', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    const before = await value(page)
    await toFiles(page)
    expect(await focused(page)).toBe('sheet-title')
    await page.locator('#open-file').setInputFiles([
      { name: 'devis.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') },
      { name: 'coupe.xml', mimeType: 'text/xml', buffer: Buffer.from(syntheticRsee().slice(0, 5000)) }
    ])
    await page.locator('.failed p').nth(1).waitFor()
    expect(await page.locator('.failed').innerText()).toMatch(/devis\.pdf[\s\S]*RSEE[\s\S]*coupe\.xml[\s\S]*incomplet/)
    await page.waitForFunction(() => document.activeElement.id === 'open-file')
    await sound(page, 'refused')
    await page.keyboard.press('Escape')
    expect(await value(page)).toBe(before)
    expect(await others(page)).toEqual([])
    expect(errors).toEqual([])
    await close()
  })
  it('a file dropped on a sheet or on the margin opens', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await fromTop(page, 'glossary', 'Glossaire')
    for (const [spot, name] of [
      ['#sheet', 'une.xml'],
      ['body', 'deux.xml']
    ]) {
      const over = await page.evaluate(
        ([spot, name, text]) => {
          const data = new DataTransfer()
          data.items.add(new File([text], name))
          const fire = type =>
            document
              .querySelector(spot)
              .dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }))
          fire('dragover')
          const shown = document.querySelector('#over').matches(':popover-open')
          return [shown, fire('drop'), document.querySelector('#over').matches(':popover-open')]
        },
        [spot, name, syntheticRsee({ results: name === 'une.xml' })]
      )
      expect(over).toEqual([true, false, false])
      await page.locator('.ofStudy', { hasText: name }).waitFor()
    }
    expect(errors).toEqual([])
    await close()
  })
  it('asks which house of several, and opens nothing before the answer', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await toFiles(page)
    await page.locator('#open-file').setInputFiles(study('lot.xml', { buildings: [{}, {}] }))
    await page.getByRole('heading', { name: 'Quel bâtiment ouvrir ?' }).waitFor()
    await page.keyboard.press('Escape')
    expect(await others(page)).toEqual([])
    await toFiles(page)
    await page.locator('#open-file').setInputFiles(study('lot.xml', { buildings: [{}, {}] }))
    await page.locator('.choices button').nth(1).click()
    await past(page)
    await calculated(page)
    expect(await others(page)).toEqual(['La maison d’exemple'])
    // The other house of the file is one choice away, beside the picture.
    const which = page.locator('#aside [data-key="building"]')
    expect(await which.inputValue()).toBe('1')
    await which.selectOption('0')
    await calculated(page)
    // It has nothing to ask that the first one had not.
    expect(await page.locator('#sheet').evaluate(sheet => sheet.open)).toBe(false)
    expect(await which.inputValue()).toBe('0')
    expect(await page.locator('#toast').isHidden()).toBe(true)
    expect(errors).toEqual([])
    await close()
  })
})

describe('The visitor’s own weather', () => {
  it('is checked in the sheet, used, saved without its files and asked for again', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await toFiles(page)
    await page.locator('#open-file').setInputFiles([year('Th-BC-x.csv', 902), year('Th-D-x.csv', 8760, 20)])
    await page.locator('.slot.wrong').waitFor()
    const use = page.getByRole('button', { name: 'Calculer avec ces années' })
    expect(await page.locator('.slot.wrong').innerText()).toMatch(/902 lignes/)
    expect(await use.isDisabled()).toBe(true)
    await page.locator('#year-bc').setInputFiles(year('Th-BC-x.csv'))
    await page.locator('.slot.wrong').waitFor({ state: 'detached' })
    await use.click()
    await page.waitForFunction(() => document.querySelector('#aside').innerText.includes('Th-BC-x.csv'))
    await calculated(page)
    const mine = await value(page)
    await toSave(page)
    expect(await page.locator('.way').first().innerText()).toMatch(/Pas de lien/)
    const [file] = await Promise.all([page.waitForEvent('download'), command(page, 'Enregistrer le fichier')])
    const saved = { name: 'gardee.json', mimeType: 'application/json', buffer: await readFile(await file.path()) }
    await page.locator('dialog .close').click()
    for (const own of [true, false]) {
      await toFiles(page)
      await page.locator('#open-file').setInputFiles({ ...saved, name: own ? 'a.json' : 'b.json' })
      await page.getByRole('heading', { name: 'Vos années météo' }).waitFor()
      if (own) {
        await page.getByRole('button', { name: 'Reprendre Th-BC-x.csv' }).click()
        await page.getByRole('button', { name: 'Reprendre Th-D-x.csv' }).click()
        await use.click()
      } else await command(page, 'Ouvrir avec la météo fournie')
      await page.waitForFunction(() => !document.querySelector('#sheet').open)
      await calculated(page)
      if (own) expect(await value(page)).toBe(mine)
      else expect(await value(page)).not.toBe(mine)
    }
    expect(errors).toEqual([])
    await close()
  })
})

/**
 * What the page of December 2026 wrote in a browser, in files and in links, with the figures that it showed for them.
 * The figures were taken again for AMB-217: windows open over 1 °C, for AMB-049: ceiling fans count in Cep, and for
 * AMB-238: the opening height of two storeys is the real one. The files do not hold a height, so they follow the rule.
 */
const earlier = JSON.parse(await readFile(new URL('../tests/old-page.json', import.meta.url), 'utf8'))
/** Opens the page in a browser that holds this already. */
async function comeBack(size, stored, language = 'fr') {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: 'reduce' }),
    page = await context.newPage(),
    errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(({ session, houses }) => {
    if (localStorage.getItem('seeded')) return
    localStorage.setItem('seeded', '1')
    if (session) sessionStorage.setItem('atelier.session', session)
    if (houses) localStorage.setItem('atelier.houses', houses)
  }, stored)
  await page.goto(address)
  await calculated(page)
  if (language === 'en') await toEnglish(page)
  return { page, errors, close: () => context.close() }
}
const figures = page => page.locator('.tabValue b').allInnerTexts()
/** Calculates by the published text, as the page of that time did, or close to official results. */
async function calculateBy(page, which) {
  const choice = page.locator('#rules .seg button').nth(which === 'text' ? 1 : 0)
  await choice.click()
  await page.waitForFunction(node => node.getAttribute('aria-pressed') === 'true', await choice.elementHandle())
  await calculated(page)
}
const undoIt = page => page.locator('[data-key="undo"]').click()

describe('What the page kept before', () => {
  for (const size of [widths[0], widths[2]]) {
    for (const name of ['loose', 'asked', 'variants', 'looseHere'])
      it(`${size[0]} px: ${name}, in the browser, has the figures it had`, { timeout: 60000 }, async () => {
        const { page, errors, close } = await comeBack(size, earlier[name])
        await calculateBy(page, 'text')
        expect(await figures(page)).toEqual((name === 'variants' ? earlier.second : earlier[name]).figures)
        expect(errors).toEqual([])
        await close()
      })
    for (const name of ['loose', 'variants', 'looseHere'])
      it(`${size[0]} px: ${name}, in a file, has the figures it had`, { timeout: 60000 }, async () => {
        const { page, errors, close } = await visit(size)
        await open(page, {
          name: 'avant.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(earlier[name].file))
        })
        await calculateBy(page, 'text')
        expect(await figures(page)).toEqual((name === 'variants' ? earlier.second : earlier[name]).figures)
        expect(errors).toEqual([])
        await close()
      })
    for (const name of ['loose', 'variants'])
      it(`${size[0]} px: ${name}, in a link, has the figures it had`, { timeout: 60000 }, async () => {
        const { page, errors, close } = await visit(size, 'fr', 'reduce', earlier[name].link)
        await calculateBy(page, 'text')
        expect(await figures(page)).toEqual((name === 'variants' ? earlier.second : earlier[name]).figures)
        expect(errors).toEqual([])
        await close()
      })
  }
})

describe('The two calculations', () => {
  for (const [size, language] of [
    [widths[0], 'fr'],
    [widths[2], 'en']
  ])
    it(
      `${size[0]} px, ${language}: the choice moves the figures and the picture, says why, and stays`,
      { timeout: 90000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          pressed = () => page.locator('#rules [aria-pressed="true"]').innerText(),
          near = await figures(page)
        expect(await pressed()).toMatch(/^(Proche de l’officiel|Close to official)$/)
        await page.locator('[data-key="rules-why"]').click()
        const why = page.locator('.rulesWhy .readings')
        await page.waitForFunction(() => {
          const words = document.querySelector('.rulesWhy .readings')?.textContent
          return words && !words.includes('…')
        })
        const said = await why.innerText()
        // DH has the longest list. On a computer all of it is within reach.
        if (size[0] > 959) {
          await page.locator('#tab-dh').click()
          await why.locator('.reasons li').nth(4).waitFor()
          expect(
            await why.evaluate(node => {
              node.scrollTop = node.scrollHeight
              const last = node.lastElementChild.getBoundingClientRect(),
                at = document.elementFromPoint(last.left + 5, last.bottom - 5)
              const edge = node.getBoundingClientRect().right - 3
              return (
                last.bottom <= innerHeight &&
                node.contains(at) &&
                node.contains(document.elementFromPoint(edge, last.bottom - 5))
              )
            })
          ).toBe(true)
          await page.locator('#tab-bbio').click()
        }
        expect(await why.locator('.reasons li').count()).toBeGreaterThan(0)
        expect(
          await why.evaluate(node => {
            const box = node.getBoundingClientRect()
            return box.left >= 0 && box.right <= innerWidth && node.scrollWidth <= node.clientWidth + 1
          })
        ).toBe(true)
        await page.locator('[data-key="rules-why"]').click()
        await calculateBy(page, 'text')
        const text = await figures(page)
        for (const [i, figure] of text.entries()) expect(figure).not.toBe(near[i])
        // The sentence named both figures before the choice was made.
        expect(said).toContain(near[0])
        expect(said).toContain(text[0])
        expect(await page.locator('.sum').first().innerText()).toContain(text[0])
        await page.reload()
        await calculated(page)
        expect(await pressed()).toMatch(/^(Selon le texte|By the text)$/)
        expect(await figures(page)).toEqual(text)
        await calculateBy(page, 'closest')
        expect(await figures(page)).toEqual(near)
        expect(errors).toEqual([])
        await close()
      }
    )

  for (const [size, language] of [
    [widths[0], 'en'],
    [widths[2], 'fr']
  ])
    it(
      `${size[0]} px, ${language}: in zone H1c the choice also changes the weather of the summer, and the page says so`,
      { timeout: 90000 },
      async () => {
        const inputs = { ...defaults, zone: 'H1c' },
          link = snapshot(true, { inputs, start: undefined, fig: 'dh', near: 0, hour: null }),
          { page, errors, close } = await visit(
            size,
            language,
            'reduce',
            '#study=' + encodeURIComponent(JSON.stringify(link))
          ),
          note = page.locator('#rules > .note'),
          near = await figures(page)
        expect(await note.innerText()).toMatch(/1[,.]095 °C/)
        expect(await note.locator('a').getAttribute('href')).toMatch(/errors-in-the-text(\.fr)?\.md#.*h1c$/)
        const box = await note.boundingBox(),
          choice = await page.locator('#rules .seg').boundingBox()
        // Under the choice and not beside it, where the column has no room.
        expect(box.y).toBeGreaterThanOrEqual(choice.y + choice.height)
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(size[0])
        // The way to the list stays beside the choice, and the end of the list within reach.
        const why = page.locator('[data-key="rules-why"]')
        expect(Math.abs((await why.boundingBox()).y - choice.y)).toBeLessThan(12)
        await why.click()
        const readings = page.locator('#rules .readings'),
          list = readings.locator('.reasons li')
        await list.first().waitFor()
        expect(await list.last().innerText()).toMatch(/1[,.]095 °C/)
        if (size[0] > 959) {
          const { y, height } = await readings.boundingBox()
          expect(y + height).toBeLessThanOrEqual(size[1])
        }
        await why.click()
        await calculateBy(page, 'text')
        expect(await note.count()).toBe(0)
        const text = await figures(page)
        expect(text[1]).not.toBe(near[1])
        await calculateBy(page, 'closest')
        expect(await figures(page)).toEqual(near)
        expect(await note.count()).toBe(1)
        // The step to a warmer climate says that a part of it is not the climate.
        await page.locator('#tab-bbio').click()
        expect(await note.count()).toBe(0)
        await page.locator('#tab-dh').click()
        if (isPhone(size[0])) await openSettings(page)
        await choose(page, 'future', 2)
        await page
          .locator('.because p')
          .filter({ hasText: /seul l’été d’aujourd’hui est abaissé de|only the summer of today is lowered by/ })
          .first()
          .waitFor()
        expect(errors).toEqual([])
        await close()
      }
    )
})

describe('Nothing is lost by a slip', () => {
  const words = {
    fr: { undone: /^Annulé\s: /, again: 'Rétablir', removed: /Retirées récemment \(1\)/, put: 'Remettre' },
    en: { undone: /^Undone: /, again: 'Redo', removed: /Recently removed \(1\)/, put: 'Put back' }
  }
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} px, ${language}: a house that was removed comes back after another change`,
        { timeout: 120000 },
        async () => {
          const { page, errors, close } = await visit(size, language)
          expect(await page.locator('[data-key="undo"]').isDisabled()).toBe(true)
          await describeOne(page, '14')
          const mine = await figures(page)
          await openHouses(page)
          await page.locator('.ownHouses li.on [data-key^="remove-"]').click()
          await page.keyboard.press('Escape')
          await calculated(page)
          const example = await figures(page)
          if (isPhone(size[0])) await openSettings(page)
          await choose(page, 'wall', 0)
          await toHouses(page)
          await undoIt(page)
          await calculated(page)
          expect(await figures(page)).toEqual(example)
          expect(await page.locator('#toast').innerText()).toMatch(words[language].undone)
          await sound(page, 'one step back')
          await undoIt(page)
          await calculated(page)
          expect(await figures(page)).toEqual(mine)
          // The way forward stands in the note.
          await page.locator('#toast').getByRole('button', { name: words[language].again, exact: true }).click()
          await calculated(page)
          expect(await figures(page)).toEqual(example)
          // Another visit has no way back, and still has the house.
          await page.waitForTimeout(700)
          await page.reload()
          await calculated(page)
          await openHouses(page)
          await page.locator('.houseList summary', { hasText: words[language].removed }).click()
          await sound(page, 'the removed houses')
          await page.getByRole('button', { name: new RegExp('^' + words[language].put) }).click()
          await calculated(page)
          expect(await figures(page)).toEqual(mine)
          await openHouses(page)
          expect(await page.locator('.houseList summary', { hasText: words[language].removed }).count()).toBe(0)
          expect(errors).toEqual([])
          await close()
        }
      )
  it('the keyboard goes back and forward, and leaves a field of text alone', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2]),
      first = await figures(page)
    await choose(page, 'wall', 0)
    const changed = await figures(page)
    await page.keyboard.press('ControlOrMeta+z')
    await calculated(page)
    expect(await figures(page)).toEqual(first)
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await calculated(page)
    expect(await figures(page)).toEqual(changed)
    await describeOne(page, '14')
    await fromMenu(page, 'house-rename')
    await page.locator('#house-name').fill('Au bord')
    await page.locator('#house-name').press('ControlOrMeta+z')
    expect(await page.locator('.houseActs > summary b').innerText()).toBe('Votre maison')
    expect(errors).toEqual([])
    await close()
  })
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: a form in which nothing is answered leaves no house`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size)
      const entry = async () => {
        await fromMenu(page, 'entry')
        await page.locator('#own-width').waitFor()
      }
      await entry()
      await sound(page, 'an empty form')
      await page.locator('[data-key="abandon"]').click()
      await calculated(page)
      expect(await others(page)).toEqual([])
      await entry()
      await page.goBack()
      await page.locator('#own-width').waitFor({ state: 'detached' })
      expect(await others(page)).toEqual([])
      await entry()
      await page.waitForTimeout(700)
      await page.reload()
      await calculated(page)
      expect(await others(page)).toEqual([])
      // One answer makes it a house.
      await entry()
      await page.locator('#own-width').fill('14')
      await page.locator('#own-width').press('Tab')
      expect(await page.locator('[data-key="abandon"]').count()).toBe(0)
      await page.goBack()
      await calculated(page)
      expect(await others(page)).toHaveLength(1)
      expect(errors).toEqual([])
      await close()
    })
  for (const language of ['fr', 'en'])
    it(`says what a full browser keeps, ${language}`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(widths[2], language)
      await describeOne(page, '14')
      await page.waitForTimeout(700)
      await openHouses(page)
      const kept = page.locator('.houseList > .keptHere')
      expect(await kept.innerText()).toMatch(
        { fr: /^Gardée dans ce navigateur/, en: /^Kept in this browser/ }[language]
      )
      // There is still room for what this tab holds, and none for the list.
      await page.evaluate(() => {
        const set = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
          if (this === localStorage && key === 'atelier.houses') throw new DOMException('full', 'QuotaExceededError')
          set.call(this, key, value)
        }
      })
      await fromMenu(page, 'own')
      await page.locator('#own-width').fill('15')
      await page.locator('#own-width').press('Tab')
      await page.locator('.toastNote', { hasText: { fr: /plus de place/, en: /no room left/ }[language] }).waitFor()
      expect(await page.locator('.houseActs > summary').innerText()).toMatch(
        { fr: /non gardée/, en: /not kept/ }[language]
      )
      await openHouses(page)
      expect(await kept.innerText()).not.toMatch(/^(Gardée|Kept)/)
      await sound(page, 'a list that is not kept')
      await page.keyboard.press('Escape')
      // The file comes before the link.
      await page
        .locator('#toast')
        .getByRole('button', { name: { fr: 'Enregistrer', en: 'Save' }[language] })
        .click()
      expect(await page.locator('#sheet .way h3').first().innerText()).toBe(
        { fr: 'Un fichier', en: 'A file' }[language]
      )
      expect(errors).toEqual([])
      await close()
    })
  it('a change that is being calculated stays when another tab writes the same house', { timeout: 90000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await describeOne(page, '14')
    const first = await figures(page)
    await page.waitForTimeout(900)
    await openRow(page, 'roof')
    // What another tab writes comes in at the moment of the click, long before the year is there.
    await page
      .getByRole('radio')
      .first()
      .evaluate(choice => {
        const key = 'atelier.houses',
          list = JSON.parse(localStorage.getItem(key)),
          [house] = list.houses
        house.ids = [77]
        house.saved.variants = [{ given: 'Devis', set: { wall: 0.1 } }]
        choice.click()
        localStorage.setItem(key, JSON.stringify(list))
        dispatchEvent(new StorageEvent('storage', { key }))
      })
    await page.locator('.variants', { hasText: 'Devis' }).waitFor()
    await calculated(page)
    expect(await figures(page)).not.toEqual(first)
    expect(await page.locator('.variants').innerText()).toMatch(/Devis[^]*Toiture|Toiture[^]*Devis/)
    expect(errors).toEqual([])
    await close()
  })
  it('two tabs that look at two variants of a house leave each other alone', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await describeOne(page, '14')
    await page.waitForTimeout(700)
    const tab = await page.context().newPage()
    await tab.goto(address)
    await calculated(tab)
    await openHouses(tab)
    await tab.locator('.ownHouses .houseItem').click()
    await calculated(tab)
    await choose(tab, 'wall', 0)
    await page.locator('.variants', { hasText: 'Murs' }).waitFor()
    // One is on its variant and the other on the house itself. They wrote over each other without end.
    const list = () => page.evaluate(() => localStorage.getItem('atelier.houses')),
      quiet = async () => {
        await page.waitForTimeout(1500)
        const before = await list(),
          writes = Promise.all(
            [page, tab].map(where =>
              where.evaluate(
                () =>
                  new Promise(done => {
                    let count = 0
                    addEventListener('storage', ({ key }) => key === 'atelier.houses' && count++)
                    setTimeout(() => done(count), 2000)
                  })
              )
            )
          )
        expect(await writes).toEqual([0, 0])
        expect(await list()).toBe(before)
      }
    await quiet()
    // A change that is on the list already, when the other tab writes a house that does not have it.
    await choose(page, 'roof', 0)
    const changed = await figures(page)
    await quiet()
    await tab.locator('[data-key="variant-house"]').click()
    await calculated(tab)
    await quiet()
    expect(await figures(page)).toEqual(changed)
    expect(await page.locator('.variants > [aria-pressed="true"]').innerText()).toMatch(/^Toiture/)
    expect(errors).toEqual([])
    await close()
  })
  it('two tabs each keep what the other one added to the same house', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await describeOne(page, '14')
    const first = await figures(page)
    await page.waitForTimeout(700)
    const tab = await page.context().newPage()
    await tab.goto(address)
    await calculated(tab)
    await openHouses(tab)
    await tab.locator('.ownHouses .houseItem').click()
    await calculated(tab)
    // The other tab adds a variant. Here nothing on screen changes.
    await choose(tab, 'wall', 0)
    const chips = where => where.locator('.variants > .variant').count()
    await expect.poll(() => chips(page)).toBe(2)
    expect(await figures(page)).toEqual(first)
    await choose(page, 'roof', 0)
    await expect.poll(() => chips(tab)).toBe(3)
    expect(await chips(page)).toBe(3)
    // A correction of the house comes here with a note, and can be taken back here.
    await page.locator('[data-key="variant-house"]').click()
    await tab.locator('[data-key="variant-house"]').click()
    await calculated(tab)
    await page.waitForTimeout(700)
    await fromMenu(tab, 'own')
    await tab.locator('#own-width').fill('16')
    await tab.locator('#own-width').press('Tab')
    const note = page.locator('.toastNote', { hasText: /dans un autre onglet/ })
    await note.waitFor()
    await calculated(page)
    expect(await figures(page)).not.toEqual(first)
    await note.locator('.link').click()
    await calculated(page)
    expect(await figures(page)).toEqual(first)
    await expect.poll(() => tab.locator('#own-width').inputValue()).toBe('14')
    expect(errors).toEqual([])
    await close()
  })
})
/** A house with variants that have names somebody gave them, as it stands in a file. */
const withVariants = (names, more = {}) => ({
  name: 'variantes.json',
  mimeType: 'application/json',
  buffer: Buffer.from(
    JSON.stringify({
      ...earlier.variants.file,
      current: earlier.variants.file.reference,
      reference: null,
      variant: undefined,
      variants: names.map((given, i) => ({ given, set: { wall: 0.1 + i / 100 } })),
      ...more
    })
  )
})
const tabsOf = page => page.locator('.variants > .variant')

describe('Every change is a variant', () => {
  const quotes = [
    'Poêle à granulés du premier devis, avec ballon séparé',
    'Murs en 14 cm de laine de bois',
    'Triple vitrage',
    'Sans volets au nord',
    'Toiture 40 cm',
    'Devis B'
  ]
  for (const size of [widths[0], [1024, 768], [1280, 720], [1440, 900]])
    for (const language of ['fr', 'en'])
      it(`${size.join(' × ')}, ${language}: six variants stand in one row`, { timeout: 90000 }, async () => {
        const { page, errors, close } = await visit(size, language)
        await open(page, withVariants(quotes))
        for (const fig of ['bbio', 'dh', 'cep']) {
          await page.locator('#tab-' + fig).click()
          const { row, others, tabs, under, compare } = await page.evaluate(() => {
            const box = node => {
                const { left, right, top, bottom } = node.getBoundingClientRect()
                return { left, right, top, bottom }
              },
              one = selector => box(document.querySelector(selector))
            return {
              row: one('.variants'),
              others: document.querySelector('.otherVariants').checkVisibility(),
              tabs: [...document.querySelectorAll('.variants > button')]
                .filter(node => node.checkVisibility())
                .map(box),
              under: one('#image .frame'),
              compare: one('[data-key="compare"]')
            }
          })
          for (const { top, bottom } of tabs) {
            expect(top).toBe(tabs[0].top)
            expect(bottom).toBeLessThanOrEqual(under.top)
          }
          expect(compare.left).toBeGreaterThanOrEqual(row.right)
          expect(compare.right).toBeLessThanOrEqual(size[0])
          expect(others).toBe(!isPhone(size[0]))
          if (!isPhone(size[0])) for (const { right } of tabs) expect(right).toBeLessThanOrEqual(row.right + 1)
        }
        await sound(page, 'six variants')
        // The last one can be reached, and is in sight when it is on screen.
        const last = tabsOf(page).nth(6)
        if (isPhone(size[0]) || (await last.isVisible())) await last.click()
        else {
          await page.locator('[data-key="other-variants"]').click()
          await page.locator('.otherVariants .item', { hasText: 'Devis B' }).click()
        }
        await calculated(page)
        expect(await last.getAttribute('aria-pressed')).toBe('true')
        expect(await last.isVisible()).toBe(true)
        await sound(page, 'the last variant')
        expect(errors).toEqual([])
        await close()
      })
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} px, ${language}: a change leaves the house alone, a second one joins it or stands apart`,
        { timeout: 120000 },
        async () => {
          const { page, errors, close } = await visit(size, language),
            settings = async () => {
              if (isPhone(size[0]) && !(await page.locator('#aside').isVisible())) await openSettings(page)
            }
          await describeOne(page, '14')
          const house = await figures(page)
          await settings()
          await choose(page, 'wall', 0)
          const walls = await figures(page)
          expect(await page.locator('.where').innerText()).toMatch(
            { fr: /^La maison n’a pas changé/, en: /^The house has not changed/ }[language]
          )
          expect(await tabsOf(page).count()).toBe(2)
          await goOn(page)
          await choose(page, 'roof', 0)
          expect(await tabsOf(page).count()).toBe(2)
          await sound(page, 'a second change')
          await page.locator('[data-key="set-apart"]').click()
          await calculated(page)
          expect(await tabsOf(page).count()).toBe(3)
          await sound(page, 'on its own')
          // The value is that of the variant. The page does not call it that of the house.
          expect(await page.locator('.knownHere').count()).toBe(0)
          if (isPhone(size[0])) await page.locator('#aside .close').click()
          await tabsOf(page).nth(1).click()
          await calculated(page)
          expect(await figures(page)).toEqual(walls)
          await page.locator('[data-key="variant-house"]').click()
          await calculated(page)
          expect(await figures(page)).toEqual(house)
          expect(errors).toEqual([])
          await close()
        }
      )
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: the house is corrected in one place, and its variants follow`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size)
      await open(page, withVariants(['Devis A', 'Devis B']))
      await tabsOf(page).nth(2).click()
      await calculated(page)
      const before = await figures(page)
      await page.locator('[data-key="correct"]').click()
      expect(await page.locator('.ofVariant').innerText()).toMatch(/Ses 2 variantes suivent/)
      await page.locator('#own-width').fill('16')
      await page.locator('#own-width').press('Tab')
      await page.locator('[data-key="described"]').click()
      await calculated(page)
      // The variant that was on screen is there again, on the corrected house.
      expect(await page.locator('.variants > [aria-pressed="true"]').innerText()).toMatch(/^Devis B/)
      expect(await figures(page)).not.toEqual(before)
      expect(errors).toEqual([])
      await close()
    })
  for (const size of [widths[0], widths[2]])
    for (const fans of [undefined, 'both'])
      it(
        `${size[0]} px, ${fans ? 'large fans' : 'no fans'}: to open the correction of the house changes no figure`,
        { timeout: 120000 },
        async () => {
          const { page, errors, close } = await visit(size),
            { reference } = earlier.variants.file
          await open(page, withVariants(['Devis A'], { current: { ...reference, ...(fans && { fans }) } }))
          const house = await figures(page)
          expect(house.length).toBe(3)
          const unmoved = async (shown, where) => {
            await page.locator('[data-key="correct"]').click()
            await page.locator('#own-width').waitFor()
            await calculated(page)
            // Also not a moment later, when what was asked for has come in.
            await page.waitForTimeout(800)
            expect(await figures(page), where + ', open').toEqual(house)
            await page.locator('[data-key="described"]').click()
            await calculated(page)
            expect(await figures(page), where + ', closed').toEqual(shown)
          }
          await unmoved(house, 'from the house')
          // From a variant it shows the house, which is what is corrected, and leads back to the variant.
          await tabsOf(page).nth(1).click()
          await calculated(page)
          const variant = await figures(page)
          expect(variant).not.toEqual(house)
          await unmoved(variant, 'from a variant')
          expect(await page.locator('.variants > [aria-pressed="true"]').innerText()).toMatch(/^Devis A/)
          expect(errors).toEqual([])
          await close()
        }
      )
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} px, ${language}: a variant that does not go with the house says why`,
        { timeout: 90000 },
        async () => {
          const { page, errors, close } = await visit(size, language),
            // Large ceiling fans and a stove are not known together.
            { reference: current } = earlier.variants.file
          await open(
            page,
            withVariants([], {
              current: { ...current, fans: 'both' },
              variants: [{ given: 'Poêle', set: { heat: 'pellet', water: 'heat-pump' } }]
            })
          )
          const house = await figures(page)
          await tabsOf(page).nth(1).click()
          expect(await page.locator('.gone h2').innerText()).toMatch(/Poêle/)
          expect((await page.locator('.gone p').first().innerText()).length).toBeGreaterThan(10)
          // No figure of the house stands beside the name of the variant.
          expect(await figures(page)).toEqual([])
          await sound(page, 'a variant without a year')
          await page.locator('[data-key="remove-gone"]').click()
          await calculated(page)
          expect(await figures(page)).toEqual(house)
          expect(await page.locator('.variants').count()).toBe(0)
          expect(errors).toEqual([])
          await close()
        }
      )
})
/** A house of the visitor with one answer: its width in metres. */
async function describeOne(page, width) {
  await fromMenu(page, 'entry')
  await page.locator('#own-width').fill(width)
  await page.locator('#own-width').press('Tab')
  await page.locator('[data-key="described"]').click()
  await calculated(page)
}

describe('A visitor with no file at hand', () => {
  it('downloads an example of a weather year, which opens as it is', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[3])
    await page
      .getByRole('button', { name: /climat d/ })
      .first()
      .click()
    await command(page, 'Vos années météo…')
    for (const year of ['Th-BC', 'Th-D']) {
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Télécharger un modèle, ' + year }).click()
      ])
      expect(file.suggestedFilename()).toBe(`modele-H2b-${year}.csv`)
      await page.locator(year === 'Th-D' ? '#year-d' : '#year-bc').setInputFiles({
        name: file.suggestedFilename(),
        mimeType: 'text/csv',
        buffer: await readFile(await file.path())
      })
    }
    await page.waitForFunction(() => document.querySelector('[data-key="use"]')?.disabled === false)
    expect(errors).toEqual([])
    await close()
  })
})

describe('A study that the visitor received', () => {
  const whole = study('etude.xml', { full: true })
  for (const size of widths)
    for (const language of ['fr', 'en'])
      it(`${size[0]} px, ${language}: its three figures are read from the file`, { timeout: 60000 }, async () => {
        const { page, errors, close } = await visit(size, language)
        await toFiles(page)
        await page.locator('#open-file').setInputFiles(whole)
        await past(page)
        await calculated(page)
        const at = await top(page, '#year')
        // Ours stands beside it, under its own name.
        const two = await page.locator('.twoBar').allInnerTexts()
        expect(two[0]).toMatch({ fr: /L’étude[\s\S]*72,0[\s\S]*75/, en: /The study[\s\S]*72\.0[\s\S]*75/ }[language])
        expect(two[1]).toMatch({ fr: /Notre calcul\s+\d/, en: /Our calculation\s+\d/ }[language])
        await sound(page, 'bbio')
        for (const [key, figure] of [
          ['bbio', /^72[.,]0$/],
          ['dh', /^600$/],
          ['cep', /^(60|50)[.,]0$/]
        ]) {
          await page.locator('#tab-' + key).click()
          expect(await page.locator('#value-' + key).innerText()).toMatch(figure)
          await sound(page, key)
          // Where there is a band of hours it lies under the picture and never over it, however low the screen.
          const over = await page.evaluate(() => {
            const band = document.querySelector('.strip')?.getBoundingClientRect(),
              picture = document.querySelector('#image > :last-child').getBoundingClientRect()
            return band ? picture.bottom - band.top : 0
          })
          expect(over, key).toBeLessThanOrEqual(1)
          if (!isPhone(size[0])) expect(Math.abs((await top(page, '#year')) - at), key).toBeLessThanOrEqual(1)
        }
        expect(errors).toEqual([])
        await close()
      })
  it('says which figure its file does not hold, and why ours is not there either', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await open(page, study('bbio.xml'))
    await page.locator('#tab-dh').click()
    expect(await page.locator('.studyOnly h2').innerText()).toBe('Pas de DH dans ce fichier')
    expect(await page.locator('.studyOnly h3').innerText()).toMatch(/^Notre calcul ne donne pas de DH$/)
    expect(await page.locator('.studyOnly .reasons li').count()).toBeGreaterThan(0)
    // The way back to what was read of the file.
    await page.locator('[data-key="to-report"]').click()
    expect(await page.locator('#sheet h2, #sheet h1').first().innerText()).toBe('Ce qui a été lu dans l’étude')
    expect(errors).toEqual([])
    await close()
  })
  const flats = options => ({
    name: 'immeuble.xml',
    mimeType: 'text/xml',
    buffer: Buffer.from(flatsInTwoParts(options))
  })
  /** What is free between the name of the machine and the sides of its box, in px. */
  const besideName = page =>
    page.evaluate(() => {
      const box = document.querySelector('svg.flow .machine').getBoundingClientRect()
      return Math.min(
        ...[...document.querySelectorAll('svg.flow .machineName')]
          .map(name => name.getBoundingClientRect())
          .flatMap(name => [name.left - box.left, box.right - name.right])
      )
    })
  /** The words of the picture that lie over other words, or partly outside it. */
  const wordsApart = page =>
    page.evaluate(() => {
      const svg = document.querySelector('svg.flow'),
        frame = svg.getBoundingClientRect(),
        words = [...svg.querySelectorAll('text')].map(node => ({
          text: node.textContent,
          box: node.getBoundingClientRect()
        }))
      return words.flatMap(({ text, box }, i) => [
        ...(box.left < frame.left - 1 || box.right > frame.right + 1 || box.bottom > frame.bottom + 1
          ? [text + ' leaves the picture']
          : []),
        ...words
          .slice(i + 1)
          .filter(
            ({ box: other }) =>
              Math.min(box.right, other.right) - Math.max(box.left, other.left) > 1 &&
              Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 4
          )
          .map(other => text + ' / ' + other.text)
      ])
    })
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} px, ${language}: sets no Cep of ours beside one without hot water`,
        { timeout: 180000 },
        async () => {
          const { page, errors, close } = await visit(size, language)
          await open(page, flats({ results: { O_B_Ecs_annuel: 0, O_Cef_imp_ecs_annuel: 0 } }))
          await page.locator('#tab-cep').click()
          const words = page.locator('.studyLead .besideKeys')
          const says = { fr: /Notre Cep, [\d,]+, la compte/, en: /Our Cep, [\d.]+, counts it/ }
          await expect.poll(() => words.innerText(), { timeout: 90000 }).toMatch(says[language])
          expect(await page.locator('.studyLead .twoBar').count()).toBe(1)
          await sound(page, 'cep beside a study without hot water')
          expect(errors).toEqual([])
          await close()
        }
      )
  const isChosen = (page, part) => page.locator(`[data-key="part-${part}"]`).getAttribute('aria-pressed')
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(`${size[0]} px, ${language}: shows the DH of each part of a building`, { timeout: 180000 }, async () => {
        const { page, errors, close } = await visit(size, language)
        await open(page, flats())
        await sound(page, 'bbio')
        expect(await page.locator('.partSwitch').count()).toBe(0)
        await page.locator('#tab-dh').click()
        const says = {
          fr: /^DH 1\s046 et 1\s186\s: tous deux sous le plafond$/,
          en: /^DH 1,046 and 1,186: both under the ceiling$/
        }
        expect(await page.locator('.studyLead h2').innerText()).toMatch(says[language])
        // The study and our calculation, for each part.
        expect(await page.locator('.twoBar').count()).toBe(4)
        expect(await page.locator('.twoOver').count()).toBe(2)
        const own = async () => page.locator('.twoBar > b').allInnerTexts(),
          [, first, , second] = await own(),
          value = () => page.locator('#value-dh').innerText()
        expect([first, second].every(text => /\d/.test(text))).toBe(true)
        // The part closest to its ceiling comes first, and stays the one at the side.
        expect(await isChosen(page, 1)).toBe('true')
        expect(await value()).toMatch(/^1\D186$/)
        const title = page.locator('.stageHead h2').first(),
          before = await title.innerText()
        await sound(page, 'dh')
        await page.locator('[data-key="part-0"]').click()
        expect(await isChosen(page, 0)).toBe('true')
        expect(await title.innerText()).not.toBe(before)
        expect(await value()).toMatch(/^1\D186$/)
        await sound(page, 'dh of the other part')
        // The calculation is that of the chosen part, and the switch stays over it.
        const digits = text => Number(text.replace(/\D/g, '')),
          // The calculation has one decimal, and the bar has none.
          totals = async () =>
            ((await page.locator('#numbers').innerText()).match(/\d[\d \u00a0\u202f,]*[.,]\d(?!\d)/g) ?? []).map(
              text => digits(text) / 10
            ),
          // Of 960.46 the bar says 960 and the calculation 960.5.
          holds = async shown => (await totals()).some(total => Math.abs(total - digits(shown)) <= 0.5)
        await view(page, 'calc')
        expect(await holds(first)).toBe(true)
        await page.locator('[data-key="part-1"]').click()
        expect(await holds(second)).toBe(true)
        await sound(page, 'calculation of dh')
        await view(page, 'image')
        // Cep is of both together.
        await page.locator('#tab-cep').click()
        expect(await page.locator('.twoBar').count()).toBeGreaterThan(1)
        expect((await own()).at(-1)).toMatch(/\d/)
        expect(await page.locator('.absent').count()).toBe(0)
        expect(await page.locator('svg.flow').count()).toBe(1)
        expect(await page.locator('svg.flow .edge').count()).toBe(0)
        await sound(page, 'cep')
        await view(page, 'calc')
        await sound(page, 'calculation of cep')
        await view(page, 'image')
        await page.locator('#tab-dh').click()
        await page.locator('[data-key="part-0"]').click()
        // It is still there after a reload.
        await page.waitForTimeout(1200)
        await page.reload()
        await calculated(page)
        expect(await isChosen(page, 0)).toBe('true')
        expect((await own())[1]).toBe(first)
        expect(errors).toEqual([])
        await close()
      })
  for (const size of [[320, 700], widths[0], widths[2]])
    it(`${size[0]} px: draws a plant that also serves another building once`, { timeout: 180000 }, async () => {
      const { page, errors, close } = await visit(size)
      await toFiles(page)
      await page.locator('#open-file').setInputFiles({
        name: 'deux.xml',
        mimeType: 'text/xml',
        buffer: Buffer.from(onFirstPlant(inTwoBuildings(sharedPump(2), sharedPump(3))))
      })
      await page.locator('.choices button').first().click()
      await past(page)
      await calculated(page)
      await page.locator('#tab-cep').click()
      const picture = page.locator('svg.flow')
      await picture.waitFor()
      expect(await picture.locator('.machine').count()).toBe(1)
      const machine = 'Pompe à chaleur commune'
      expect((await picture.locator('.machineName').allTextContents()).join(' ')).toBe(machine)
      expect(await picture.locator('.ofOthers').count()).toBeGreaterThan(1)
      const says = await picture.locator('text').allTextContents()
      expect(says.filter(text => /^L’autre/.test(text))).toHaveLength(1)
      expect(says).toContain('Ce bâtiment, 2 logements')
      await sound(page, 'cep')
      // No two words of the picture lie over each other, and none leaves it.
      expect(await wordsApart(page)).toEqual([])
      expect(await besideName(page)).toBeGreaterThanOrEqual(11.5)
      await toEnglish(page)
      await calculated(page)
      expect(await wordsApart(page)).toEqual([])
      expect(await besideName(page)).toBeGreaterThanOrEqual(11.5)
      await view(page, 'calc')
      await sound(page, 'calculation of cep')
      expect(errors).toEqual([])
      await close()
    })
  it('shows the one part that can be calculated, and why the other cannot', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await open(page, flats({ change: [text => text, unventilated] }))
    await page.locator('#tab-dh').click()
    expect(await isChosen(page, 0)).toBe('true')
    expect(await page.locator('.stageHead h2').count()).toBeGreaterThan(0)
    await page.locator('[data-key="why-no-part"]').click()
    expect(await isChosen(page, 1)).toBe('true')
    expect(await page.locator('.ofPart h3').innerText()).toBe(
      'Notre calcul ne donne pas le DH de la partie non traversante'
    )
    expect(await page.locator('.ofPart .reasons li').count()).toBeGreaterThan(0)
    await sound(page, 'part without a calculation')
    // The saved file has the parts and not the study. What it says of the ceilings is of the building.
    await toSave(page)
    expect(await page.locator('#sheet').innerText()).toMatch(/Pour rouvrir ce bâtiment ici plus tard/)
    const [file] = await Promise.all([page.waitForEvent('download'), command(page, 'Enregistrer le fichier')]),
      saved = { name: 'garde.json', mimeType: 'application/json', buffer: await readFile(await file.path()) },
      again = await visit(widths[2])
    await open(again.page, saved)
    expect(await again.page.locator('h1').innerText()).toMatch(/plafond pour ce bâtiment/)
    expect(await isChosen(again.page, 1)).toBe('true')
    await again.page.locator('[data-key="part-0"]').click()
    expect(await again.page.locator('.stageHead h2').innerText()).toMatch(/heures/)
    await sound(again.page, 'saved building')
    expect(again.errors).toEqual([])
    await again.close()
    expect(errors).toEqual([])
    await close()
  })
  const equipped = {
    full: true,
    buildings: [{ exact: true, energy: true }]
  }
  // A shutter that is managed by itself, of which the file does not give the settings.
  const asking = {
    ...study('volets.xml', equipped),
    buffer: Buffer.from(syntheticRsee(equipped).replace(/<Choix_PM_GPM>2</, '<Choix_PM_GPM>1<'))
  }
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} px, ${language}: asks for the settings of its shutters, then draws its DH and its Cep`,
        { timeout: 120000 },
        async () => {
          const { page, errors, close } = await visit(size, language)
          await toFiles(page)
          await page.locator('#open-file').setInputFiles(asking)
          await page.locator('#sheet [data-key="go-on-without"]').waitFor()
          await sound(page, 'the step')
          expect(await page.locator('#sheet .rseeAuto').innerText()).toMatch(
            { fr: /Ces valeurs sont supposées/, en: /These values are assumed/ }[language]
          )
          // Nothing is supposed before the visitor agrees to it.
          await page.locator('#sheet [data-key="go-on-without"]').click()
          await calculated(page)
          await page.locator('#tab-dh').click()
          expect(await page.locator('.twoBar').count()).toBe(1)
          await sound(page, 'a question in the place of DH')
          await page.locator('[data-key="to-answer"]').click()
          await page.locator('[name="tophLimHighC"]').fill('20')
          await page.locator('#sheet [data-key="go-on"]').click()
          expect(await page.locator('#sheet .bad').first().innerText()).toMatch(/lux/)
          await page.locator('[name="tophLimHighC"]').fill('27')
          await page.locator('#sheet [data-key="go-on"]').click()
          await calculated(page)
          for (const [figure, printed] of [
            ['dh', /600/],
            ['cep', /[56]0[.,]0/]
          ]) {
            await page.locator('#tab-' + figure).click()
            const two = await page.locator('.studyLead .twoBar').allInnerTexts()
            expect(two[0], figure).toMatch(printed)
            expect(two[0], figure).toMatch(/plafond|ceiling/)
            // A ceiling is that of the file, and never stands at our own figure.
            expect(two[1], figure).toMatch({ fr: /^Notre calcul/, en: /^Our calculation/ }[language])
            expect(two.at(-1), figure).toMatch(/\d/)
            expect(two.at(-1), figure).not.toMatch(/plafond|ceiling/)
            // The file has a Cep of 60 and a Cep,nr of 50 under 55. The ceiling in the tab says which of the two it judges.
            if (figure === 'cep' && isPhone(size[0]))
              expect(await page.locator('#tab-cep .max').innerText()).toMatch(/^Cep,nr 50[.,]0 (sur|of) 55$/)
            expect(await page.locator('.ours').innerText()).toMatch(
              { fr: /réglages des volets donnés ici/, en: /shutter settings given here/ }[language]
            )
            // On a phone the band of hours is folded.
            if (!isPhone(size[0])) expect(await page.locator('.strip').count(), figure).toBeGreaterThan(0)
            await sound(page, figure)
          }
          expect(errors).toEqual([])
          await close()
        }
      )
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} px, ${language}: calculates its Bbio and DH by the other rules as well, and only ours follows the choice`,
        { timeout: 120000 },
        async () => {
          const { page, errors, close } = await visit(size, language)
          // Two storeys: under 3 m of zone height the assumption for Bbio changes nothing.
          await open(page, {
            ...study('etages.xml', equipped),
            buffer: Buffer.from(syntheticRsee(equipped).replace('<Hauteur_Zone>2.6<', '<Hauteur_Zone>5.6<'))
          })
          await page.locator('[data-key="rules-why"]').click()
          const why = page.locator('.rulesWhy .readings')
          for (const [figure, short] of [
            ['bbio', 'Bbio'],
            ['dh', 'DH']
          ]) {
            await page.locator('#tab-' + figure).click()
            await page.waitForFunction(short => {
              const words = document.querySelector('.rulesWhy .readings')?.textContent
              return words?.includes(short) && !words.includes('…')
            }, short)
            const [near, text] = await why.locator('b').allInnerTexts()
            // The first is the figure of our calculation over the picture.
            expect(near, figure).toBe((await page.locator('.studyLead .twoBar b').allTextContents())[1])
            expect(text, figure).toMatch(/\d/)
            expect(text, figure).not.toBe(near)
            expect(await why.locator('.reasons li').count(), figure).toBeGreaterThan(0)
            await sound(page, figure)
          }
          // The figures of the study do not follow the choice, ours does.
          await page.locator('[data-key="rules-why"]').click()
          const two = () => page.locator('.studyLead .twoBar b').allTextContents(),
            [printed, ours] = await two(),
            other = page.locator('#rules .seg button').nth(1)
          await other.click()
          await page.waitForFunction(
            ours => document.querySelectorAll('.studyLead .twoBar b')[1]?.textContent !== ours,
            ours,
            { timeout: 60000 }
          )
          expect((await two())[0]).toBe(printed)
          expect(errors).toEqual([])
          await close()
        }
      )
  it('uses the answers for one house of a file for the next', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    const lot = {
        full: true,
        buildings: [
          { exact: true, energy: true },
          { exact: true, summer: true },
          { exact: true, summer: true }
        ]
      },
      which = page.locator('#aside [data-key="building"]'),
      step = page.locator('#sheet [data-key="go-on"]')
    await toFiles(page)
    await page.locator('#open-file').setInputFiles({
      ...study('lot.xml'),
      buffer: Buffer.from(syntheticRsee(lot).replaceAll('<Choix_PM_GPM>2<', '<Choix_PM_GPM>1<'))
    })
    await page.locator('.choices button').first().click()
    await page.locator('[name="tophLimHighC"]').fill('27')
    await step.click()
    await calculated(page)
    // The next house has the settings. It opens the step for a Cep that cannot be calculated, which is new.
    await which.selectOption('1')
    await step.waitFor()
    expect(await page.locator('[name="tophLimHighC"]').inputValue()).toBe('27')
    await step.click()
    await calculated(page)
    // The third one has nothing new.
    await which.selectOption('2')
    await calculated(page)
    expect(await page.locator('#sheet').evaluate(sheet => sheet.open)).toBe(false)
    await page.locator('#tab-dh').click()
    expect(await page.locator('.ours').innerText()).toMatch(/réglages des volets donnés ici/)
    expect(await page.locator('.studyLead .twoBar').count()).toBe(2)
    expect(errors).toEqual([])
    await close()
  })
  for (const size of [widths[0], widths[2]])
    it(
      `${size[0]} px: asks for the date of the permit, and takes only one it has rules for`,
      { timeout: 90000 },
      async () => {
        const { page, errors, close } = await visit(size)
        await toFiles(page)
        await page.locator('#open-file').setInputFiles({
          ...study('permis.xml'),
          buffer: Buffer.from(syntheticRsee(equipped).replace(/<Date_depot_PC>.*?<\/Date_depot_PC>/, ''))
        })
        const date = page.locator('[name="permit"]'),
          step = page.locator('#sheet [data-key="go-on"]')
        await date.waitFor()
        expect(await date.inputValue()).toBe('2025-01-01')
        await sound(page, 'the date of the permit')
        await date.fill('2021-05-01')
        await step.click()
        expect(await page.locator('#sheet .bad').first().innerText()).toMatch(/2022/)
        await date.fill('2025-06-15')
        await step.click()
        await calculated(page)
        await page.locator('#tab-cep').click()
        expect(await page.locator('.studyLead .twoBar').last().innerText()).toMatch(/^Notre calcul[\s\S]*\d/)
        if (isPhone(size[0])) await openSettings(page)
        await page.locator('[data-key="report"]:visible').first().click()
        expect(await page.locator('.otherwise').first().innerText()).toMatch(/Date du permis\s+15\/06\/2025/)
        expect(errors).toEqual([])
        await close()
      }
    )
  it(
    'keeps the climate that is tried a change, whatever is answered about the study',
    { timeout: 180000 },
    async () => {
      const { page, errors, close } = await visit(widths[2])
      const changes = page.locator('.changes li'),
        warmer = [expect.stringMatching(/^Climat Aujourd’hui → France à \+2,7 °C/)],
        lot = syntheticRsee({ full: true, buildings: [0, 1].map(() => ({ exact: true, energy: true })) }),
        answer = async tab => {
          await page.locator('#tab-' + tab).click()
          await page.locator('[data-key="to-answer"]').click()
          if (tab === 'dh') await page.locator('[name="tophLimHighC"]').fill('27')
          await page.locator('#sheet [data-key="go-on"]').click()
        }
      for (const [name, xml, act] of [
        ['volets.xml', asking.buffer, () => answer('dh')],
        ['permis.xml', syntheticRsee(equipped).replace(/<Date_depot_PC>.*?<\/Date_depot_PC>/, ''), () => answer('cep')],
        ['lot.xml', lot, () => page.locator('#aside [data-key="building"]').selectOption('1')]
      ]) {
        await toFiles(page)
        await page.locator('#open-file').setInputFiles({ ...study(name), buffer: Buffer.from(xml) })
        if (name === 'lot.xml') await page.locator('.choices button').first().click()
        await past(page)
        await calculated(page)
        await choose(page, 'future', 2)
        expect(await changes.allInnerTexts(), name).toEqual(warmer)
        if (await page.locator('#aside .back:visible').count()) await page.locator('#aside .back').first().click()
        await act()
        await past(page)
        await calculated(page)
        expect(await changes.allInnerTexts(), name + ', answered').toEqual(warmer)
        // It can still be taken back, to the weather of today with the answer.
        await changes.locator('button').first().click()
        await calculated(page)
        expect(await changes.count(), name + ', taken back').toBe(0)
        expect(await page.locator('[data-key="to-answer"]').count(), name).toBe(0)
      }
      expect(errors).toEqual([])
      await close()
    }
  )
  it('shows what an air conditioner uses, and no allowance for the summer', { timeout: 90000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await toFiles(page)
    await page.locator('#open-file').setInputFiles({ ...study('clim.xml'), buffer: Buffer.from(cooled()) })
    await calculated(page)
    await page.locator('#tab-cep').click()
    await calculated(page)
    expect(await page.locator('.sum').innerText()).toMatch(/froid/)
    await page.locator('#tab-dh').click()
    await calculated(page)
    expect(await page.locator('.sum').innerText()).toMatch(/premier seuil 350/)
    expect(errors).toEqual([])
    await close()
  })
  it('keeps the figures of the file under another climate', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    await open(page, whole)
    const ours = () => page.locator('.twoBar b').last().innerText(),
      before = await ours()
    await choose(page, 'future', 2)
    expect(await ours()).not.toBe(before)
    expect(await page.locator('#value-bbio').innerText()).toBe('72,0')
    await close()
  })
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: a side of the building stands in its heat picture`, { timeout: 60000 }, async () => {
      const { page, errors, close } = await visit(size)
      await open(page, whole)
      expect(await page.locator('#image .house3d, #image .unfolded').count()).toBe(0)
      expect(await page.locator('#image .legend').innerText()).toMatch(/Il n’a pas de plan/)
      // Every loss of the winter can be reached with the keyboard, and gives its amount.
      for (const part of ['roof', 'air', 'windows', 'walls', 'bridges', 'floor']) {
        const drawn = page.locator(`.facades .stream[data-half="left"][data-part="${part}"]`)
        expect(await drawn.count(), part).toBe(1)
        await drawn.focus()
        expect(await page.locator(`.stream.on[data-part="${part}"]`).count(), part).toBeGreaterThan(0)
        expect(await drawn.getAttribute('aria-label'), part).toMatch(/kWh/)
      }
      const touching = () =>
        page.locator('.facades').evaluate(svg => {
          const boxes = [...svg.querySelectorAll('.name text')].map(node => node.getBoundingClientRect())
          return boxes.filter((x, i) =>
            boxes.some(
              (y, j) => i < j && x.left < y.right && y.left < x.right && x.top < y.bottom - 5 && y.top < x.bottom - 5
            )
          ).length
        })
      expect(await touching()).toBe(0)
      // Another side has other windows and the same heat.
      const amounts = () => page.locator('.facades .name').allInnerTexts(),
        before = await amounts()
      await page.locator('.facadeSides button').first().click()
      expect(await amounts()).toEqual(before)
      expect(await touching()).toBe(0)
      // The table counts a door to an unheated space with the walls, as the picture does, and says so.
      if (isPhone(size[0])) await openSettings(page)
      expect(await page.locator('.made').innerText()).toMatch(/Murs\s+dont 2\s+m² de portes ou fenêtres/)
      expect(errors).toEqual([])
      await close()
    })
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: can be tried from the first screen without a file`, { timeout: 60000 }, async () => {
      const { page, errors, close } = await visit(size)
      await toFiles(page)
      expect(await page.locator('#sheet').innerText()).toMatch(/fichier RSEE[\s\S]*envoyé nulle part/)
      await page.locator('[data-key="example"]').click()
      await page.waitForFunction(() => !document.querySelector('#sheet').open)
      await calculated(page)
      expect(await page.locator('#verdict').innerText()).toMatch(/Exemple d’étude/)
      expect(await headline(page)).toMatch(/^Dans l’étude, /)
      // Both come from the same calculation of the same house. It has nothing to ask, so no step comes before it.
      const same = async figure => {
        const [its, ours] = await page.locator('.twoBar b').allInnerTexts()
        expect(ours, figure).toBe(its)
      }
      await same('bbio')
      for (const figure of ['dh', 'cep']) {
        await page.locator('#tab-' + figure).click()
        await page.locator('.studyLead').waitFor()
        await same(figure)
        await sound(page, 'the study, ' + figure)
      }
      await page.locator('#tab-bbio').click()
      // The page says so again after a reload.
      await page.reload()
      await calculated(page)
      if (isPhone(size[0])) await openSettings(page)
      expect(await page.locator('.ofStudy').innerText()).toContain('écrit par l’Atelier')
      expect(errors).toEqual([])
      await close()
    })
})

describe('The visitor’s own house', () => {
  /** The questions stand in the place of the picture. On a phone its sheet closes over them. */
  /** Whether the form says that this answer is only assumed. */
  const assumed = async (page, key) =>
    (await page
      .locator('.ask', { has: page.locator('#own-' + key) })
      .locator('.assumed')
      .count()) > 0
  const describeIt = async page => {
    await fromMenu(page, 'entry')
    await calculated(page)
  }
  it(
    'says that an answer failed for a reason nobody foresaw, and keeps the one before',
    { timeout: 60000 },
    async () => {
      const { page, close } = await visit(widths[2])
      await describeIt(page)
      const width = page.locator('#own-width'),
        before = await width.inputValue()
      // Once only, so that the page can draw again.
      await page.evaluate(() => {
        const { hypot } = Math
        Math.hypot = () => {
          Math.hypot = hypot
          throw new TypeError('on purpose')
        }
      })
      await width.fill('11')
      await width.press('Enter')
      expect(await page.locator('.own .bad').innerText()).toMatch(/l’erreur est de notre côté/)
      expect(await page.locator('#own-width').inputValue()).toBe(before)
      await page.locator('#own-width').fill('11')
      await page.locator('#own-width').press('Enter')
      await calculated(page)
      expect(await page.locator('.own .bad').count()).toBe(0)
      expect(await page.locator('#own-width').inputValue()).toBe('11')
      await close()
    }
  )
  for (const size of widths)
    for (const language of ['fr', 'en'])
      it(`${size[0]} px, ${language}: is drawn and judged from its answers`, { timeout: 120000 }, async () => {
        const { page, errors, close } = await visit(size, language)
        await describeIt(page)
        const first = await value(page)
        await sound(page, 'the first questions')
        // On a computer the house stands beside its plan, and follows the answers.
        const windows = () => page.locator('.ownViews .house3d').getAttribute('data-windows').then(Number)
        expect(await page.locator('.ownViews .house3d').count()).toBe(isPhone(size[0]) ? 0 : 1)
        const drawn = isPhone(size[0]) ? 0 : await windows()
        await page.locator('#own-storeys').selectOption('two')
        if (!isPhone(size[0])) expect(await windows()).toBeGreaterThan(drawn)
        await page.locator('[data-key="more-shape"]').click()
        await page.locator('#own-corner').selectOption('front-right')
        await page.locator('#own-front').selectOption('45')
        await page.locator('[data-key="more-sides"]').click()
        await page.locator('#own-leftBeside').selectOption('joined')
        await page.locator('#own-backBeside').selectOption('trees')
        await calculated(page)
        expect(await value(page)).not.toBe(first)
        // The part that was opened stays open, and the first answer still counts as given.
        expect(await page.locator('#image .fold[open]').count()).toBe(2)
        expect(await assumed(page, 'storeys')).toBe(false)
        await page.locator('[data-key="more-daily"]').click()
        expect(await page.locator('.honest').innerText()).toMatch(/heures de chauffe|tank heating hours/)
        await page.locator('#own-recharge').selectOption('night')
        await calculated(page)
        expect(await assumed(page, 'recharge')).toBe(false)
        expect(await page.locator('.honest').innerText()).not.toMatch(/heures de chauffe|tank heating hours/)
        await page.locator('[data-key="more-inside"]').click()
        await sound(page, 'every question')
        const wide = await page.evaluate(() => {
          const room = document.querySelector('#stage').getBoundingClientRect().right
          return [...document.querySelectorAll('.own :is(input, select, .assumed, .given)')]
            .filter(node => node.getBoundingClientRect().right > room - 8)
            .map(node => node.id || node.className)
        })
        expect(wide).toEqual([])
        // An L has two hips, a valley and two more slopes: at least two of its four planes face the viewer.
        await page.locator('[data-key="described"]').click()
        expect(await page.locator('#image [data-id^="roof:"]').count()).toBeGreaterThanOrEqual(2)
        await sound(page, 'its pictures')
        expect(errors).toEqual([])
        await close()
      })
  it('says what is wrong with an answer, and takes back one that was given', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[3])
    await describeIt(page)
    await page.locator('#own-width').fill('2')
    await page.locator('#own-width').press('Tab')
    expect(await page.locator('.own .bad').innerText()).toMatch(/De 5 à 20/)
    await page.locator('#own-width').fill('15')
    await page.locator('#own-width').press('Tab')
    await calculated(page)
    expect(await page.locator('.own .bad').count()).toBe(0)
    expect(await page.locator('.plan').textContent()).toMatch(/15 × 9 m/)
    expect(await assumed(page, 'width')).toBe(false)
    await page.locator('#own-width').fill('')
    await page.locator('#own-width').press('Tab')
    await calculated(page)
    expect(await page.locator('#own-width').inputValue()).toBe('12')
    expect(await page.locator('.own .bad').count()).toBe(0)
    expect(errors).toEqual([])
    await close()
  })
  it('keeps a field that is being filled in while new figures arrive', { timeout: 120000 }, async () => {
    const { page, close } = await visit(widths[3])
    await describeIt(page)
    await page.locator('#own-storeys').selectOption('two')
    await calculated(page)
    await page.locator('#own-width').fill('13')
    await page.waitForFunction(() => document.querySelector('.reachTrack .span'), null, { timeout: 100000 })
    expect(await page.locator('#own-width').inputValue()).toBe('13')
    expect(await focused(page)).toBe('own-width')
    await close()
  })
  it('lets equipment that no longer goes with the answers give way, and says so', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[3])
    await describeIt(page)
    await page.locator('[data-key="more-inside"]').click()
    await page.locator('#own-rooms').selectOption('6')
    await page.locator('#own-wet').selectOption('shared')
    await calculated(page)
    expect(await page.locator('.own .follows').innerText()).toMatch(/Ventilation\s:\ssimple flux à débit fixe/)
    await close()
  })
  for (const size of [widths[0], widths[2]])
    it(
      size[0] + ' px: gives automatic shutters as a range, and asks what heats the water',
      { timeout: 240000 },
      async () => {
        const { page, errors, close } = await visit(size),
          ranged = () =>
            page.waitForFunction(
              () =>
                ['bbio', 'dh', 'cep'].every(key =>
                  /^[\d\s,]+–[\d\s,]+$/.test(document.getElementById('value-' + key)?.textContent)
                ),
              null,
              { timeout: 100000 }
            )
        await describeIt(page)
        await page.locator('[data-key="more-daily"]').click()
        await page.locator('#own-shutters').selectOption('auto')
        await calculated(page)
        await ranged()
        expect(await assumed(page, 'shutters')).toBe(false)
        await sound(page, 'the form with a range')
        // Nobody has decided the heating: gas for the water brings its boiler, and the page says so.
        await page.locator('#own-water').selectOption('gas')
        await calculated(page)
        expect(await page.locator('.own .follows').innerText()).toMatch(/Chauffage\s:\schaudière gaz/)
        expect(await page.locator('#own-water').inputValue()).toBe('gas')
        await page.locator('[data-key="described"]').click()
        await ranged()
        expect(await page.locator('#image .caveat').innerText()).toMatch(/se fermer souvent/)
        const cut = await page.evaluate(() =>
          [...document.querySelectorAll('.tab .tabValue')]
            .filter(node => node.getBoundingClientRect().right > node.closest('.tab').getBoundingClientRect().right)
            .map(node => node.innerText)
        )
        expect(cut).toEqual([])
        await sound(page, 'the pictures with a range')
        expect(errors).toEqual([])
        await close()
      }
    )
  it('stands beside the example, takes trials and is found again after a reload', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[3])
    await describeIt(page)
    await page.locator('#own-place').selectOption('67')
    await calculated(page)
    // How far it was from real studies is said where the figures are read.
    const honest = (await page.locator('.honest').innerText()).replaceAll('\u00a0', ' ')
    expect(honest).toContain('Près d’un plafond')
    expect(honest).toContain(`${-compared.bbio.low} % trop bas`)
    expect(honest).toContain(`le DH de ${-compared.dh.low} % trop bas`)
    // What is chosen beside the questions is an answer, and no change to measure.
    await choose(page, 'roof', 3)
    await goOn(page)
    expect(await page.locator('.changes').count()).toBe(0)
    await page.locator('[data-key="described"]').click()
    expect(await others(page)).toEqual(['La maison d’exemple'])
    // One answer of its own: the place. The rest is counted as assumed.
    await fromMenu(page, 'own')
    expect(await page.locator('.ownHead').innerText()).toMatch(/\d+ valeurs supposées/)
    await page.locator('[data-key="described"]').click()
    // How close it is opens in the column, whole.
    await page.locator('.exactly summary').click()
    const note = await page.locator('.exactly .readings').boundingBox()
    expect(note.x).toBeGreaterThanOrEqual(0)
    expect(await page.locator('.exactly .readings').innerText()).toMatch(/Bbio de [^\n]+ trop bas/)
    await page.locator('.exactly summary').click()
    await fromMenu(page, 'own')
    expect(await page.locator('#own-place').inputValue()).toBe('67')
    await page.locator('[data-key="described"]').click()
    await choose(page, 'wall', 0)
    const tried = await value(page)
    await page.waitForTimeout(600)
    await page.reload()
    await calculated(page)
    expect(await value(page)).toBe(tried)
    // The change is still on trial, with its choices open.
    await page.locator('.back').click()
    await fromMenu(page, 'own')
    expect(await page.locator('#own-place').inputValue()).toBe('67')
    expect(errors).toEqual([])
    await close()
  })
})

describe('The plan of the visitor’s house', () => {
  const drawIt = async page => {
    await fromMenu(page, 'entry')
    await calculated(page)
    await page.locator('[data-key="draw-plan"]').click()
  }
  /**
   * The figure of the house once its plan is in use. The first change puts its windows on whole centimetres, which moves the
   * figure by a hundredth or so. What is added after that and taken away again has to leave it as it is.
   */
  const inCentimetres = async (page, thing) => {
    const figure = async () => Number((await value(page)).replace(',', '.')),
      before = await figure()
    await page.locator(`[data-key="plan-${thing}-add"]`).click()
    await calculated(page)
    await page.locator(`[data-key="plan-${thing}-gone"]`).click()
    await calculated(page)
    expect(Math.abs((await figure()) - before)).toBeLessThan(0.11)
    return value(page)
  }
  const lengths = page => page.locator('.planLength').evaluateAll(nodes => nodes.map(node => node.value))
  const hint = page => page.locator('.planHint').innerText()
  /** Lengths that lie over a door, over each other or off the sheet. */
  const hidden = page =>
    page.evaluate(() => {
      const boxOf = node => node.getBoundingClientRect(),
        meet = (a, b) => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2,
        sheet = boxOf(document.querySelector('.planSheet')),
        fields = [...document.querySelectorAll('.planLength:not(:focus)')],
        doors = [...document.querySelectorAll('.planOpening.door .pane')].map(boxOf)
      return fields
        .filter((node, i) => {
          const box = boxOf(node)
          return (
            box.left < sheet.left ||
            box.right > sheet.right ||
            doors.some(door => meet(box, door)) ||
            fields.some((other, k) => k > i && meet(box, boxOf(other)))
          )
        })
        .map(node => node.value)
    })
  /** The round of an L of 12 × 9.50 m, from a paper plan. */
  const goRound = async page => {
    await page.locator('[data-key="plan-walk"]').click()
    for (const [length, way] of [
      ['8,40', 'right'],
      ['3,2', 'up'],
      ['3.6', 'right'],
      ['6,30', 'up']
    ]) {
      await page.locator('#plan-leg').fill(length)
      await page.locator(`[data-key="plan-way-${way}"]`).click()
    }
  }
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} px, ${language}: starts from the answers and is typed from paper`,
        { timeout: 120000 },
        async () => {
          const { page, errors, close } = await visit(size, language)
          await drawIt(page)
          const first = await value(page)
          expect(await page.locator('.planLength.guess').count()).toBe(4)
          expect(await page.locator('.planOpening.guess').count()).toBeGreaterThan(4)
          await sound(page, 'the first plan')
          await goRound(page)
          await sound(page, 'the round')
          await page.locator('[data-key="plan-finish"]').click()
          await calculated(page)
          const dot = text => text.replace(',', '.')
          expect((await lengths(page)).map(dot)).toEqual(['8.40', '3.20', '3.60', '6.30', '12.00', '9.50'])
          expect(await page.locator('.planLength.guess').count()).toBe(0)
          expect(await hidden(page)).toEqual([])
          expect(await value(page)).not.toBe(first)
          for (const part of ['wall-m1', 'corner-1', 'north-north']) {
            await page.locator(`[data-key="plan-${part}"]`).focus()
            await page.keyboard.press('Enter')
            await sound(page, part)
          }
          await page.locator('[data-key="plan-upstairs"]').click()
          await sound(page, 'no upper floor')
          if (isPhone(size[0]))
            expect(
              await page.evaluate(() =>
                [...document.querySelectorAll('.planEditor :is(button, select), .planSide input')]
                  .filter(node => node.offsetHeight && node.offsetHeight < 44)
                  .map(node => node.dataset.key ?? node.id)
              )
            ).toEqual([])
          expect(errors).toEqual([])
          await close()
        }
      )
  it('is typed wall after wall with the keyboard, and a refused length says why', { timeout: 90000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await drawIt(page)
    await page.locator('#plan-length-m0').focus()
    await page.keyboard.type('10,40')
    await page.keyboard.press('Enter')
    expect(await focused(page)).toBe('plan-length-m1')
    await page.keyboard.type('8,2')
    await page.keyboard.press('Tab')
    await calculated(page)
    expect(await lengths(page)).toEqual(['10,40', '8,20', '10,40', '8,20'])
    await page.locator('#plan-length-m0').fill('0,1')
    await page.keyboard.press('Enter')
    expect(await hint(page)).toMatch(/de 0,30 à 40 m/)
    expect(await focused(page)).toBe('plan-length-m0')
    // An arrow moves the wall by ten centimetres, and an opening along its wall.
    await page.locator('[data-key="plan-wall-m1"]').focus()
    await page.keyboard.press('ArrowRight')
    await page.locator('[data-key="plan-opening-g0"]').focus()
    await page.keyboard.press('ArrowLeft')
    await calculated(page)
    expect((await lengths(page))[0]).toBe('10,50')
    expect(await page.locator('[data-key="plan-opening-g0"]').getAttribute('class')).not.toMatch(/guess/)
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+z')
    await calculated(page)
    expect((await lengths(page))[0]).toBe('10,40')
    expect(await page.locator('.planOpening:not(.guess)').count()).toBe(0)
    await page.locator('[data-key="plan-redo"]').click()
    expect((await lengths(page))[0]).toBe('10,50')
    expect(errors).toEqual([])
    await close()
  })
  it(
    'asks of a drawn plan too when its tank heats, and keeps that open until it is said',
    { timeout: 120000 },
    async () => {
      const { page, errors, close } = await visit(widths[2])
      await drawIt(page)
      await page.locator('#plan-length-m0').fill('10,40')
      await page.keyboard.press('Enter')
      await calculated(page)
      await page.locator('[data-key="plan-done"]').click()
      if (!(await page.locator('section.own').count())) await fromMenu(page, 'own')
      const open = /heures de chauffe/
      expect(await page.locator('.honest').innerText()).toMatch(open)
      await page.locator('[data-key="more-daily"]').click()
      expect(await page.locator('#own-recharge').inputValue()).toBe('any')
      await page.locator('#own-recharge').selectOption('day')
      await calculated(page)
      expect(await page.locator('.honest').innerText()).not.toMatch(open)
      // The answer leaves the plan alone.
      expect(await page.locator('[data-key="draw-plan"]').count()).toBe(1)
      expect(await page.locator('.plan').textContent()).toMatch(/10,4/)
      expect(errors).toEqual([])
      await close()
    }
  )
  it('pulls a wall by mouse and goes back when it is taken back', { timeout: 90000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await drawIt(page)
    const corner = await page.locator('[data-key="plan-corner-1"] .dot').boundingBox()
    await page.mouse.move(corner.x + 4, corner.y - 20)
    await page.mouse.down()
    await page.mouse.move(corner.x + 50, corner.y - 20, { steps: 5 })
    await page.mouse.up()
    await calculated(page)
    expect(Number((await lengths(page))[0].replace(',', '.'))).toBeGreaterThan(12.5)
    await page.locator('[data-key="plan-undo"]').click()
    await calculated(page)
    expect((await lengths(page))[0]).toBe('12,00')
    // The arrow keys go on with the window that was clicked.
    const bay = page.locator('[data-key="plan-opening-g0"]')
    await bay.click()
    const before = (await bay.boundingBox()).x
    await page.keyboard.press('ArrowLeft')
    await calculated(page)
    expect((await bay.boundingBox()).x).toBeLessThan(before)
    expect(errors).toEqual([])
    await close()
  })
  it('is one description with the questions, there and back and after a reload', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await drawIt(page)
    // What the questions can say goes to them.
    await page.locator('#plan-length-m0').fill('13,4')
    await page.keyboard.press('Tab')
    await calculated(page)
    await page.locator('[data-key="plan-done"]').click()
    expect(await page.locator('#own-width').inputValue()).toBe('13.4')
    await page.locator('#own-depth').fill('8')
    await page.locator('#own-depth').press('Tab')
    await calculated(page)
    await page.locator('[data-key="draw-plan"]').click()
    expect(await lengths(page)).toEqual(['13,40', '8,00', '13,40', '8,00'])
    // What they cannot say stays with the plan, and no field would write over it.
    await page.locator('#plan-length-m1').click()
    await page.locator('[data-key="plan-add-window"]').click()
    await calculated(page)
    const figure = await value(page),
      count = await page.locator('.planOpening').count()
    await page.locator('[data-key="plan-done"]').click()
    expect(await page.locator('#own-width, #own-rightGlass').count()).toBe(0)
    expect(await page.locator('section.own').innerText()).toMatch(/13,40 × 8,00 m/)
    await page.locator('#own-place').selectOption('67')
    await calculated(page)
    expect(await value(page)).not.toBe(figure)
    await page.locator('#own-place').selectOption('37')
    await calculated(page)
    expect(await value(page)).toBe(figure)
    await page.waitForTimeout(600)
    await page.reload()
    await calculated(page)
    expect(await value(page)).toBe(figure)
    await fromMenu(page, 'own')
    await page.locator('[data-key="draw-plan"]').click()
    expect(await page.locator('.planOpening').count()).toBe(count)
    // The way back of the browser leaves the plan for the questions.
    await page.goBack()
    await page.locator('[data-key="drop-plan"]').click()
    await calculated(page)
    expect(await page.locator('#own-width').inputValue()).toBe('13.4')
    await page.locator('[data-key="plan-back"]').click()
    await calculated(page)
    expect(await value(page)).toBe(figure)
    expect(errors).toEqual([])
    await close()
  })
  it('gives automatic shutters as a range, and says what it does not calculate', { timeout: 240000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await fromMenu(page, 'entry')
    await calculated(page)
    await page.locator('[data-key="more-daily"]').click()
    await page.locator('#own-shutters').selectOption('auto')
    await page.locator('#own-storeys').selectOption('slopes')
    await calculated(page)
    await page.locator('[data-key="draw-plan"]').click()
    await page.locator('#plan-length-m0').fill('10,40')
    await page.keyboard.press('Tab')
    await page.waitForFunction(() => /\d–\d/.test(document.getElementById('value-dh')?.textContent), null, {
      timeout: 100000
    })
    await page.locator('[data-key="plan-corner-2"]').click()
    await page.locator('[data-key="plan-cut"]').click()
    expect(await hint(page)).toMatch(/un rectangle seulement/)
    expect(errors).toEqual([])
    await close()
  })
  for (const [size, language] of [
    [widths[0], 'fr'],
    [widths[2], 'en']
  ])
    it(
      `${size[0]} px, ${language}: has a smaller upper floor and a garage, and marks what is assumed`,
      { timeout: 120000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          part = key => page.locator(`[data-key="plan-${key}"]`)
        await drawIt(page)
        await part('upstairs').click()
        await part('upper-two').click()
        await page.locator('#plan-length-m0').fill('7')
        await page.locator('#plan-length-m0').press('Enter')
        await calculated(page)
        const figure = await value(page)
        expect(await page.locator('.planOther').count()).toBeGreaterThan(0)
        await sound(page, 'the upper floor')
        // Over the open air it cannot be: the figures stay those of the last house that can.
        await page.locator('#plan-length-m0').fill('13')
        await page.locator('#plan-length-m0').press('Enter')
        expect(await hint(page)).toMatch(/au-dessus du vide|open air/)
        expect(await value(page)).toBe(figure)
        await page.keyboard.press('Escape')
        await part('close').click()
        await sound(page, 'the lower roof')
        expect(await page.locator('.planSide select.guess').count()).toBe(2)
        await part('downstairs').click()
        await part('garage-add').click()
        await calculated(page)
        await sound(page, 'the garage')
        // What grey means is said once, and again only where a phone has the small house far below.
        expect((await page.locator('.planEditor').innerText()).match(/en gris|in grey/gi)).toHaveLength(
          isPhone(size[0]) ? 2 : 1
        )
        expect(await page.locator('.planGarage.guess').count()).toBe(1)
        await page.locator('#plan-garage-height').fill('3,2')
        await page.locator('#plan-garage-height').press('Enter')
        expect(await page.locator('.planSide .bad').innerText()).toMatch(/étage|upper floor/)
        // The assumed garage moves Bbio by less than the page shows. One along 4 m of the wall moves it by 0.4.
        await page.locator('#plan-garage-w').fill('4')
        await page.locator('#plan-garage-w').press('Enter')
        await calculated(page)
        expect(await value(page)).not.toBe(figure)
        await part('undo').click()
        await calculated(page)
        expect(await page.locator('.planGarage.guess').count()).toBe(1)
        // A plan sounds no surer than the short questions.
        expect(await page.locator('h1').innerText()).toMatch(/^(Trop tôt pour dire|Too early to say) /)
        await part('done').click()
        await calculated(page)
        expect(await page.locator('.honest').innerText()).toMatch(/n’est pas mesuré|is not measured/)
        await sound(page, 'the questions')
        expect(await page.locator('.own .plan .garage.guess').count()).toBe(1)
        if (!isPhone(size[0])) {
          const model = page.locator('.own .house3d')
          expect(Number(await model.getAttribute('data-assumed'))).toBeGreaterThan(2)
          expect(await model.getAttribute('data-garage')).toBe('')
        }
        expect(errors).toEqual([])
        await close()
      }
    )
  it('says what is in the way of soil on a plan that nobody changed yet', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2], 'fr')
    await drawIt(page)
    await page.locator('[data-key="plan-wall-m2"]').focus()
    await page.keyboard.press('Enter')
    await page.locator('[data-key="plan-soil-here"]').click()
    expect(await page.locator('.planSide .bad').innerText()).toMatch(/terre/)
    expect(errors).toEqual([])
    await close()
  })
  for (const [size, language] of [
    [widths[0], 'en'],
    [widths[2], 'fr']
  ])
    it(`${size[0]} px, ${language}: insulates one wall otherwise`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size, language)
      await drawIt(page)
      await calculated(page)
      const figure = await value(page),
        select = page.locator('#plan-wall-u')
      await page.locator('[data-key="plan-wall-m2"]').focus()
      await page.keyboard.press('Enter')
      await select.selectOption('0.1')
      await calculated(page)
      await sound(page, 'one wall')
      expect(await page.locator('.planU').allInnerTexts()).toHaveLength(1)
      expect(await value(page)).not.toBe(figure)
      await select.selectOption('')
      await calculated(page)
      expect(await page.locator('.planU').count()).toBe(0)
      expect(await value(page)).toBe(figure)
      expect(errors).toEqual([])
      await close()
    })
  for (const [size, language] of [
    [widths[0], 'en'],
    [widths[2], 'fr']
  ])
    it(`${size[0]} px, ${language}: has rooms that are open up to the roof`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size, language),
        part = key => page.locator(`[data-key="plan-${key}"]`)
      await drawIt(page)
      await calculated(page)
      const figure = await value(page),
        choose = async wall => {
          await part(wall).focus()
          await page.keyboard.press('Enter')
        }
      // The front has no gable.
      await choose('wall-m0')
      expect(await part('open-here').count()).toBe(0)
      await choose('wall-m1')
      await part('open-here').click()
      await calculated(page)
      await sound(page, 'open rooms')
      expect(await value(page)).not.toBe(figure)
      expect(await page.locator('.planOpen.guess').count()).toBe(1)
      await page.locator('#plan-open-far').fill('1')
      await page.locator('#plan-open-far').press('Enter')
      expect(await page.locator('.planSide .bad').innerText()).toMatch(/1[.,]50/)
      await page.locator('#plan-open-far').fill('4')
      await page.locator('#plan-open-far').press('Enter')
      await calculated(page)
      expect(await page.locator('.planOpen:not(.guess)').count()).toBe(1)
      await part('open-gone').click()
      await calculated(page)
      expect(await page.locator('.planOpen').count()).toBe(0)
      expect(await value(page)).toBe(figure)
      expect(errors).toEqual([])
      await close()
    })
  for (const [size, language] of [
    [widths[0], 'en'],
    [widths[2], 'fr']
  ])
    it(`${size[0]} px, ${language}: has a garage that leans against the house`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size, language),
        part = key => page.locator(`[data-key="plan-${key}"]`)
      await drawIt(page)
      await calculated(page)
      await part('garage-add').click()
      await page.locator('#plan-garage-roof').selectOption('lean')
      await page.locator('#plan-garage-high').fill('3.4')
      await page.locator('#plan-garage-high').press('Enter')
      await calculated(page)
      await sound(page, 'one slope')
      const figure = await value(page)
      // The page placed a door for a car. A window comes beside it, and no figure moves.
      expect(await part('garage-opening-0').count()).toBe(1)
      await part('garage-add-window').click()
      await page.locator('#plan-garage-opening-side').selectOption('2')
      await calculated(page)
      await sound(page, 'a window of the garage')
      expect(await value(page)).toBe(figure)
      expect(await page.locator('.planGarage .pane').count()).toBe(2)
      await page.locator('#plan-garage-opening-h').fill('3.2')
      await page.locator('#plan-garage-opening-h').press('Enter')
      expect(await page.locator('.planSide .bad').innerText()).toMatch(/plus haut|higher/)
      await page.keyboard.press('Escape')
      await part('garage-opening-gone').click()
      expect(await page.locator('.planGarage .pane').count()).toBe(1)
      expect(errors).toEqual([])
      await close()
    })
  for (const [size, language] of [
    [widths[0], 'en'],
    [widths[2], 'fr']
  ])
    it(`${size[0]} px, ${language}: has a pergola before the windows`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size, language),
        part = key => page.locator(`[data-key="plan-${key}"]`),
        cover = page.locator('#plan-pergola-cover'),
        note = () => page.locator('.planSide .planNote').last().innerText()
      await drawIt(page)
      await calculated(page)
      const figure = await inCentimetres(page, 'pergola')
      await part('pergola-add').click()
      await calculated(page)
      await sound(page, 'the pergola')
      expect(await value(page)).not.toBe(figure)
      expect(await page.locator('.planGarage.airy.guess').count()).toBe(1)
      expect(await note()).toMatch(/20\s%/)
      // Plants have no seasons in the method: one of the two choices counts for nothing, and says so.
      await cover.selectOption('none')
      await calculated(page)
      expect(await value(page)).toBe(figure)
      expect(await note()).toMatch(/ne change rien|changes nothing/)
      await cover.selectOption('full')
      await calculated(page)
      expect(await value(page)).not.toBe(figure)
      await sound(page, 'a solid roof')
      await page.locator('#plan-pergola-at').fill('0')
      await page.locator('#plan-pergola-at').press('Enter')
      expect(await page.locator('.planSide .bad').innerText()).toMatch(/en partie|partly/)
      await page.keyboard.press('Escape')
      await part('pergola-sure').click()
      expect(await page.locator('.planGarage.airy.guess').count()).toBe(0)
      // Another one takes a wall that is free, and each is chosen and removed by itself.
      await part('close').click()
      await part('pergola-add').click()
      await calculated(page)
      expect(await page.locator('.planGarage.airy').count()).toBe(2)
      expect(await page.locator('.planGarage.airy.on').count()).toBe(1)
      await sound(page, 'two pergolas')
      await part('pergola-gone').click()
      await calculated(page)
      expect(await page.locator('.planGarage.airy').count()).toBe(1)
      await part('pergola-open').click()
      await part('pergola-gone').click()
      await calculated(page)
      expect(await page.locator('.planGarage.airy').count()).toBe(0)
      expect(await value(page)).toBe(figure)
      expect(errors).toEqual([])
      await close()
    })
  for (const [size, language] of [
    [widths[0], 'en'],
    [widths[2], 'fr']
  ])
    it(`${size[0]} px, ${language}: has a sunspace against the house`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size, language),
        part = key => page.locator(`[data-key="plan-${key}"]`)
      await drawIt(page)
      await calculated(page)
      const figure = await inCentimetres(page, 'sunspace')
      await part('sunspace-add').click()
      await calculated(page)
      await sound(page, 'the sunspace')
      expect(await value(page)).not.toBe(figure)
      expect(await page.locator('.planGarage.glazed.guess').count()).toBe(1)
      // The whole of it is on the sheet, and no length lies over its name.
      expect(
        await page.evaluate(() => {
          const boxOf = node => node.getBoundingClientRect(),
            sheet = boxOf(document.querySelector('.planSheet')),
            own = boxOf(document.querySelector('.glazed .body')),
            name = boxOf(document.querySelector('.glazed text')),
            over = node =>
              boxOf(node).left < name.right &&
              name.left < boxOf(node).right &&
              boxOf(node).top < name.bottom - 2 &&
              name.top < boxOf(node).bottom - 2
          return own.bottom <= sheet.bottom && ![...document.querySelectorAll('.planLength')].some(over)
        })
      ).toBe(true)
      // A window that it would cut in two is refused in words.
      await page.locator('#plan-sunspace-at').fill('0')
      await page.locator('#plan-sunspace-at').press('Enter')
      expect(await page.locator('.planSide .bad').innerText()).toMatch(/en partie|partly/)
      await page.keyboard.press('Escape')
      await part('sunspace-sure').click()
      expect(await page.locator('.planGarage.glazed.guess').count()).toBe(0)
      await part('sunspace-gone').click()
      await calculated(page)
      expect(await page.locator('.planGarage.glazed').count()).toBe(0)
      expect(await value(page)).toBe(figure)
      expect(errors).toEqual([])
      await close()
    })
  for (const [size, language] of [
    [widths[2], 'fr'],
    [widths[2], 'en'],
    [widths.find(([width]) => isPhone(width)), 'fr'],
    [widths.find(([width]) => isPhone(width)), 'en']
  ])
    it(`${size[0]} px, ${language}: takes a window in the roof, or says why not`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size, language),
        part = key => page.locator(`[data-key="plan-${key}"]`),
        front = async () => {
          await part('wall-m0').focus()
          await page.keyboard.press('Enter')
        }
      await drawIt(page)
      // Nothing is said yet: what is assumed is grey on the plan and in the small house alike, before any change.
      const sure = () =>
        page.evaluate(() => {
          const { windows, known } = document.querySelector('.planEditor .house3d').dataset
          return [
            ...['.planSheet .planOpening', '.planSheet .planWall'].map(kind => [
              document.querySelectorAll(kind).length > 0,
              document.querySelectorAll(kind + ':not(.guess)').length
            ]),
            [Number(windows) > 0, Number(known)]
          ]
        })
      const grey = Array(3).fill([true, 0])
      expect(await sure()).toEqual(grey)
      await part('upstairs').click()
      await part('upper-two').click()
      await calculated(page)
      expect(await sure()).toEqual(grey)
      const attic = await value(page)
      await front()
      await part('add-roof').click()
      expect(await page.locator('.planSide .bad').innerText()).toMatch(/chauffés|not heated/)
      expect(await value(page)).toBe(attic)
      await part('close').click()
      await part('upper-gone').click()
      await part('upstairs').click()
      await part('upper-slopes').click()
      await calculated(page)
      const bare = await value(page)
      await front()
      await part('add-roof').click()
      await calculated(page)
      expect(await value(page)).not.toBe(bare)
      expect(await page.locator('.planOpening.guess[data-key="plan-opening-s2"]').count()).toBe(1)
      expect(Number(await page.locator('.planEditor .house3d').getAttribute('data-assumed'))).toBeGreaterThan(0)
      await sound(page, 'the roof window')
      const sill = page.locator('#plan-s-s2')
      await sill.fill('0,5')
      await sill.press('Enter')
      expect(await page.locator('.planSide .bad').innerText()).toMatch(/pente commence|slope begins/)
      await sill.fill('1,6')
      await sill.press('Enter')
      expect(await page.locator('.planOpening.guess[data-key="plan-opening-s2"]').count()).toBe(0)
      await part('done').click()
      await calculated(page)
      expect(await page.locator('.own .plan .skylight').count()).toBe(1)
      await sound(page, 'the questions')
      // The line of the front names the windows of the wall and of the roof. The setback of a joined house stands with them.
      await page.locator('[data-key="more-sides"]').click()
      await page.locator('#own-rightBeside').selectOption('joined')
      await page.locator('#own-rightShift').fill('2')
      await page.locator('#own-rightShift').press('Tab')
      await calculated(page)
      expect(await page.locator('.own .plan .skylight').count()).toBe(1)
      await sound(page, 'the windows and the neighbour')
      expect(errors).toEqual([])
      await close()
    })
  it(
    'stays clear while the figures are made again, and these go pale after half a second',
    { timeout: 90000 },
    async () => {
      const { page, errors, close } = await visit(widths[2])
      await drawIt(page)
      await calculated(page)
      await page.evaluate(() => {
        window.seen = { image: 1, tooSoon: false }
        const from = performance.now(),
          look = () => {
            const { pale } = document.body.dataset
            if (pale === 'true' && performance.now() - (window.since ?? from) < 400) window.seen.tooSoon = true
            window.seen.image = Math.min(window.seen.image, getComputedStyle(document.getElementById('image')).opacity)
            requestAnimationFrame(look)
          }
        // From the act itself: a frame can come late while the page draws.
        addEventListener('change', () => (window.since ??= performance.now()), true)
        look()
      })
      await page.locator('#plan-length-m0').fill('10,4')
      await page.keyboard.press('Tab')
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.tabValue')).opacity < 0.6)
      // Pale is old: a word says so, where a grey bar says that nothing can be concluded.
      expect(await page.locator('.tab .again').evaluateAll(nodes => nodes.map(node => node.checkVisibility()))).toEqual(
        [true, true, true]
      )
      // The plan takes the next length meanwhile.
      await page.locator('#plan-length-m1').fill('8,2')
      await page.keyboard.press('Tab')
      expect(await lengths(page)).toEqual(['10,40', '8,20', '10,40', '8,20'])
      await calculated(page)
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.tabValue')).opacity === '1')
      expect(await page.evaluate(() => window.seen)).toEqual({ image: 1, tooSoon: false })
      expect(await page.locator('.tab .again').first().isVisible()).toBe(false)
      expect(errors).toEqual([])
      await close()
    }
  )
  it('refuses a window that cannot be, and a ceiling too low for one', { timeout: 90000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await drawIt(page)
    await page.locator('[data-key="plan-opening-g0"]').focus()
    await page.keyboard.press('Enter')
    await calculated(page)
    const figure = await value(page),
      high = page.locator('.planSide li.on input').nth(1),
      was = await high.inputValue()
    await high.fill('2,9')
    await high.press('Enter')
    expect(await page.locator('.planSide .bad').innerText()).toMatch(/plafond.*Au plus/s)
    expect(await page.locator('.planSide li.on input').nth(1).inputValue()).toBe(was)
    expect(await value(page)).toBe(figure)
    // One that fits holds the ceiling up from then on.
    await high.fill('2,4')
    await high.press('Enter')
    await calculated(page)
    await page.locator('[data-key="plan-done"]').click()
    const lower = await value(page)
    await page.locator('[data-key="more-shape"]').click()
    await page.locator('#own-ceiling').fill('2.3')
    await page.locator('#own-ceiling').press('Tab')
    expect(await page.locator('.own .bad').first().innerText()).toMatch(/plafond.*Au moins 2,45 m? ?ici/s)
    expect(await page.locator('#own-ceiling').inputValue()).toBe('2.5')
    expect(await value(page)).toBe(lower)
    expect(errors).toEqual([])
    await close()
  })
})
describe('The example', () => {
  for (const [size, language] of [
    [widths[0], 'en'],
    [widths[2], 'fr']
  ])
    it(
      `${size[0]} px, ${language}: can be changed in its plan and taken from the start again`,
      { timeout: 120000 },
      async () => {
        const { page, errors, close } = await visit(size, language),
          first = await value(page),
          acts = async key => {
            if (isPhone(size[0])) await openSettings(page)
            await page.locator(`[data-key="${key}"]`).click()
          }
        // Nothing in it is assumed: its verdict is not that of an estimate.
        const verdict = await page.locator('h1').innerText()
        expect(verdict).toMatch(language === 'fr' ? /^Sous ses plafonds/ : /^Under its/)
        await acts('vary-plan')
        await page.locator('[data-key="draw-plan"]').click()
        await page.locator('[data-key="plan-opening-g0"]').focus()
        await page.keyboard.press('Enter')
        await page.locator('#plan-over-g0').fill('0')
        await page.locator('#plan-over-g0').press('Enter')
        await calculated(page)
        expect(await value(page)).not.toBe(first)
        expect(await page.locator('h1').innerText()).toBe(verdict)
        await sound(page, 'the plan of the example')
        await page.locator('[data-key="plan-done"]').click()
        await page.locator('[data-key="described"]').click()
        // Another plan is a variant like any other change: the example is one step away, as it came.
        await page.locator('[data-key="variant-house"]').click()
        await calculated(page)
        expect(await value(page)).toBe(first)
        expect(errors).toEqual([])
        await close()
      }
    )
})
describe('A useful area of one’s own', () => {
  for (const size of [widths[0], widths[3]])
    it(
      size[0] + ' px: is typed, refused when out of range, and keeps the names apart',
      { timeout: 60000 },
      async () => {
        const { page, errors, close } = await visitPlain(size)
        if (isPhone(size[0])) await openSettings(page)
        await command(page, /76 m²/)
        await page.locator('#exact-size').fill('12')
        await command(page, 'Essayer')
        expect(await page.locator('.exact .bad').innerText()).toMatch(/40 à 200/)
        await page.locator('#exact-size').fill('200')
        await command(page, 'Essayer')
        await page.locator('.trial.done').waitFor({ timeout: 40000 })
        await calculated(page)
        const hits = await page.evaluate(() => {
          const box = node => node.getBoundingClientRect()
          return [...document.querySelectorAll('.half')].flatMap(half => {
            const title = box(half.querySelector('figcaption b'))
            return [...half.querySelectorAll('g.name')]
              .filter(
                name => box(name).left < title.right && box(name).top < title.bottom - 2 && box(name).bottom > title.top
              )
              .map(name => name.textContent)
          })
        })
        expect(hits).toEqual([])
        expect(errors).toEqual([])
        await close()
      }
    )
  it('keeps what is being typed, and what was wrong with it, while results come in', { timeout: 90000 }, async () => {
    const { page, close } = await visitPlain([1440, 900])
    // A place that did not come with the page: its results come one by one while the visitor types.
    await page.locator('[data-key="set-zone"]').click()
    await page.locator('#aside .option[aria-checked="false"]').last().click()
    await goOn(page)
    await page.locator('[data-key="set-size"]').click()
    const field = page.locator('#exact-size'),
      seen = () => page.locator('#aside .option').evaluateAll(all => all.map(item => item.textContent).join())
    await field.click()
    await field.press('Control+A')
    const before = await seen()
    for (const [i, digit] of ['1', '2', '3'].entries()) {
      await page.keyboard.press(digit)
      await page.waitForTimeout(1200)
      expect(await field.inputValue()).toBe('123'.slice(0, i + 1))
    }
    await field.fill('12')
    await field.press('Enter')
    await expect.poll(seen, { timeout: 40000 }).not.toBe(before)
    await page.waitForTimeout(600)
    expect(await page.locator('.exact .bad').innerText()).toMatch(/40 à 200/)
    await close()
  })
  it(
    'keeps what is typed in the form, and a button under the finger, while results come in',
    { timeout: 90000 },
    async () => {
      const { page, errors, close } = await visit([1440, 900])
      await fromMenu(page, 'entry')
      const field = page.locator('#own-width'),
        reach = () => page.locator('.reach').innerHTML(),
        // Another place: the years of the range come one by one.
        elsewhere = i => page.locator('#own-place').selectOption({ index: i })
      await elsewhere(3)
      await field.fill('1')
      const before = await reach()
      await expect.poll(reach, { timeout: 40000 }).not.toBe(before)
      expect(await field.inputValue()).toBe('1')
      await field.fill('12')
      await field.press('Enter')
      await elsewhere(5)
      await page.locator('[data-key="draw-plan"]').hover()
      await page.mouse.down()
      const pressed = await reach()
      await expect.poll(reach, { timeout: 40000 }).not.toBe(pressed)
      await page.mouse.up()
      await page.locator('.planEditor').waitFor()
      expect(errors).toEqual([])
      await close()
    }
  )
})

describe('A reload', () => {
  it('keeps a change that was calculated', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visitPlain(widths[2])
    await choose(page, 'wall', 0)
    await goOn(page)
    const mine = await value(page)
    await openRow(page, 'bay')
    await page.getByRole('radio').last().click()
    await page.locator('.trial.done').waitFor({ timeout: 60000 })
    await calculated(page)
    const answered = await value(page)
    expect(answered).not.toBe(mine)
    await page.waitForTimeout(600)
    await page.reload()
    await calculated(page)
    expect(await value(page)).toBe(answered)
    // Both stand in the variant.
    await goOn(page)
    await calculated(page)
    await expect.poll(() => page.locator('.changes li').count()).toBe(2)
    expect(errors).toEqual([])
    await close()
  })

  it('finds the last change again with those before it, and each can be taken back', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    const changes = page.locator('.changes li'),
      again = async () => {
        await page.waitForTimeout(600)
        await page.reload()
        await page.locator('.trial.done').waitFor({ timeout: 60000 })
        await calculated(page)
      }
    // The only change of a variant: without it nothing is left.
    const first = await value(page)
    await choose(page, 'wall', 0)
    const tried = await value(page)
    await again()
    expect(await value(page)).toBe(tried)
    await giveBack(page, 'wall')
    await calculated(page)
    expect(await value(page)).toBe(first)
    expect(await changes.count()).toBe(0)
    // With another change before it, that one stays.
    await choose(page, 'wall', 0)
    await goOn(page)
    await choose(page, 'roof', 0)
    const both = await value(page)
    for (const [key, left, figure] of [
      ['giveback', 1, tried],
      ['keep', 2, both]
    ]) {
      await again()
      expect(await value(page)).toBe(both)
      // The last change is measured from the house it was tried on, and both stand in the list.
      expect(await page.locator('.trial').count()).toBe(1)
      expect(await page.locator('.inVariant').innerText()).toMatch(/Murs \+ Toiture/)
      await (key === 'keep' ? goOn(page) : giveBack(page, 'roof'))
      await calculated(page)
      expect(await value(page), key).toBe(figure)
      await expect.poll(() => page.locator('.changes li').count(), key).toBe(left)
      if (key === 'giveback') await choose(page, 'roof', 0)
    }
    expect(errors).toEqual([])
    await close()
  })
  it('finds the changed example again in this tab, and the list in every tab', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await choose(page, 'wall', 0)
    const mine = await value(page)
    await open(page, study('une.xml'))
    const read = await value(page)
    await page.reload()
    await calculated(page)
    expect(await value(page)).toBe(read)
    expect(await page.locator('#toast').innerText()).toMatch(/a été retrouvée/)
    // The original file is not kept, what it said is.
    expect(await page.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }]))).not.toMatch(
      /Entree_Projet/
    )
    expect(await page.locator('.twoBars').innerText()).toMatch(/72,0/)
    await swap(page)
    expect(await value(page)).toBe(mine)
    expect(await page.locator('.trial').count()).toBe(1)
    const tab = await page.context().newPage()
    await tab.goto(address)
    await calculated(tab)
    // Another tab has the list, and the example as it opens.
    expect(await others(tab)).toEqual(['une.xml'])
    expect(errors).toEqual([])
    await close()
  })
  it('says that a house cannot be kept, offers the file and asks before it is lost', { timeout: 120000 }, async () => {
    for (const language of ['fr', 'en']) {
      const { page, errors, close } = await visit(widths[2], language)
      await page.evaluate(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException('full', 'QuotaExceededError')
        }
      })
      const note = page.locator('.toastNote', {
        hasText: { fr: /ne peut rien garder ici/, en: /cannot keep anything here/ }[language]
      })
      // The example as it came is no loss.
      await page.locator('#tab-dh').click()
      await page.waitForTimeout(700)
      expect(await note.count()).toBe(0)
      await fromMenu(page, 'entry')
      await page.locator('#own-width').fill('14')
      await page.locator('#own-width').press('Tab')
      await note.waitFor()
      const asked = []
      page.once('dialog', async dialog => {
        asked.push(dialog.type())
        await dialog.dismiss()
      })
      await page.close({ runBeforeUnload: true })
      await expect.poll(() => asked).toEqual(['beforeunload'])
      await note.locator('.link').click()
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        command(page, { fr: 'Enregistrer le fichier', en: 'Save the file' }[language])
      ])
      await page.keyboard.press('Escape')
      // Once it is in a file there is nothing to say.
      await note.waitFor({ state: 'detached' })
      const saved = { name: 'gardee.json', mimeType: 'application/json', buffer: await readFile(await file.path()) }
      await page.reload()
      await calculated(page)
      expect(await others(page)).toEqual([])
      await open(page, saved)
      await fromMenu(page, 'own')
      expect(await page.locator('#own-width').inputValue()).toBe('14')
      expect(errors).toEqual([])
      await close()
    }
  })
  it(
    'shows the changed example at once after a reload, but not the year of another version',
    { timeout: 60000 },
    async () => {
      const { page, errors, close } = await visit(widths[2])
      await page.addInitScript(() => {
        window.workers = 0
        const Real = Worker
        window.Worker = class extends Real {
          constructor(...of) {
            super(...of)
            // What is asked for first is the year on screen; the list of settings asks for its figures after that.
            const send = this.postMessage.bind(this)
            this.postMessage = message => {
              if (message.type === 'run') window.workers++
              send(message)
            }
          }
        }
      })
      await choose(page, 'wall', 0)
      await goOn(page)
      await calculated(page)
      await page.waitForFunction(() => sessionStorage.getItem('atelier.year'))
      const figures = () => page.locator('.tabValue b').allInnerTexts(),
        before = await figures()
      await page.reload()
      await calculated(page)
      expect(await figures()).toEqual(before)
      expect(await page.evaluate(() => window.workers)).toBe(0)
      // The page of another version calculates the year itself.
      await page.evaluate(() =>
        addEventListener('pagehide', () =>
          sessionStorage.setItem('atelier.year', sessionStorage.getItem('atelier.year').replace(/^[^\n]*/, 'another'))
        )
      )
      await page.reload()
      await calculated(page)
      expect(await figures()).toEqual(before)
      expect(await page.evaluate(() => window.workers)).toBe(1)
      expect(errors).toEqual([])
      await close()
    }
  )
  it('opens the list of houses that an earlier version of the page kept in this tab', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await choose(page, 'wall', 0)
    await goOn(page)
    await open(page, study('une.xml'))
    await page.waitForTimeout(700)
    // As it was written then: any number of houses, numbered in the order they were opened, without marks.
    await page.evaluate(() => {
      const session = JSON.parse(sessionStorage.getItem('atelier.session')),
        [example, one] = session.houses.map(house => ({ ...house, start: undefined, mark: undefined }))
      delete session.replaced
      window.before = JSON.stringify({
        ...session,
        house: 4,
        houses: [example, { ...one, id: 2 }, { ...one, id: 4, name: 'deux.xml' }]
      })
      addEventListener('pagehide', () => {
        sessionStorage.setItem('atelier.session', window.before)
        localStorage.removeItem('atelier.houses')
      })
    })
    await page.reload()
    await calculated(page)
    expect(await page.locator('.ofStudy').innerText()).toContain('deux.xml')
    expect(await others(page)).toEqual(['La maison d’exemple', 'une.xml'])
    await openHouses(page)
    await page.locator('.houseItem', { hasText: 'une.xml' }).click()
    await calculated(page)
    expect(await page.locator('.ofStudy').innerText()).toContain('une.xml')
    expect(errors).toEqual([])
    await close()
  })
  it('prefers what the tab held to its link, and opens another link', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await choose(page, 'wall', 0)
    const first = await copiedLink(page)
    await page.locator('button.back').click()
    await choose(page, 'roof', 0)
    const second = await copiedLink(page)
    await page.goto('about:blank')
    await page.evaluate(() => 0)
    await page.goto(address + first)
    await calculated(page)
    // The house of a link that starts from the example is the example, changed.
    const changed = page.locator('.changes li')
    expect(await changed.allInnerTexts()).toEqual([expect.stringMatching(/^Murs/)])
    await page.evaluate(hash => (location.hash = hash), second)
    // The second change joined the first, and the link holds the variant with both.
    await changed.filter({ hasText: /^Toiture/ }).waitFor()
    await calculated(page)
    const both = await value(page)
    await page.reload()
    await calculated(page)
    expect(await value(page)).toBe(both)
    expect(await changed.allInnerTexts()).toEqual([expect.stringMatching(/^Murs/), expect.stringMatching(/^Toiture/)])
    await page.evaluate(() => (location.hash = '#study=abc'))
    await page.getByText('Ce lien est incomplet ou abîmé.').waitFor()
    expect(errors).toEqual([])
    await close()
  })
})

describe('Nothing changes or misleads unannounced', () => {
  it(
    'on a phone a line of the list opens its choices by name, and only a choice changes the house',
    { timeout: 60000 },
    async () => {
      const { page, errors, close } = await visit(widths[0])
      await openSettings(page)
      const figures = () => page.locator('.tabValue b').allInnerTexts(),
        own = await figures()
      await page.locator('[data-key="set-wall"] .leverTrack').click()
      await page.locator('.choose').waitFor()
      await calculated(page)
      expect(await figures()).toEqual(own)
      expect(await page.locator('.choose .option').count()).toBeGreaterThan(3)
      expect(await page.locator('.choose .cell').first().innerText()).toMatch(/\d/)
      await page.getByRole('radio').nth(3).click()
      await calculated(page)
      expect(await figures()).not.toEqual(own)
      expect(errors).toEqual([])
      await close()
    }
  )
  it('keeps the time chosen from one figure to the next', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[3]),
      time = () => page.locator('.timeHead h2').innerText()
    await page.getByRole('button', { name: 'Pic de froid' }).click()
    for (const zoom of zooms.fr) {
      await page.locator('#tab-bbio').click()
      await zoomTo(page, zoom)
      const chosen = await time()
      for (const figure of ['dh', 'cep', 'bbio']) {
        await page.locator('#tab-' + figure).click()
        expect(await time(), figure).toBe(chosen)
      }
    }
    await close()
  })
  for (const size of [widths[0], [1280, 720]])
    it(
      size[0] + ' px: goes from a time that DH does not count to its peak, says so and comes back',
      { timeout: 60000 },
      async () => {
        const { page, errors, close } = await visit(size),
          time = () => page.locator('.timeHead h2').innerText(),
          zoom = name => zoomTo(page, name),
          note = page.locator('.movedNote')
        for (const name of ['Une heure', 'Trois jours', 'Un mois']) {
          await page.locator('#tab-bbio').click()
          await zoom('L’année')
          await page.getByRole('button', { name: 'Pic de chauffage' }).click()
          await zoom(name)
          const chosen = await time()
          expect(chosen, name).toMatch(/décembre|janvier|février|hiver/i)
          await page.locator('#tab-dh').click()
          expect(await time(), name).toMatch(/juin|juillet|août|septembre/i)
          expect(await note.innerText()).toMatch(/Le DH ne compte rien .*\s: voici le pic d’inconfort/)
          expect(await page.locator('.stageHead h2').innerText()).not.toMatch(/Hors de la période comptée/)
          await page.locator('#tab-cep').click()
          expect(await time(), name).toBe(chosen)
          expect(await note.count()).toBe(0)
        }
        // Another time that is chosen in DH stays with the other figures.
        await page.locator('#tab-bbio').click()
        await zoom('Un mois')
        await page.locator('#tab-dh').click()
        await zoom('L’année')
        await page.locator('#tab-bbio').click()
        expect(await time()).toBe('L’année entière')
        expect(errors).toEqual([])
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

describe('A year that cannot be calculated', () => {
  it('is judged by nothing, says so and leads back or on', { timeout: 60000 }, async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }),
      page = await context.newPage()
    page.setDefaultTimeout(10000)
    // The calculation stops as when the browser has no memory left for it.
    await page.addInitScript(() => {
      window.stopped = true
      // The page comes with the year of its example: without it, as for any other house, the first one is calculated.
      const find = Document.prototype.getElementById
      Document.prototype.getElementById = function (id) {
        return id === 'opening-year' ? null : find.call(this, id)
      }
      const send = Worker.prototype.postMessage
      Worker.prototype.postMessage = function (...message) {
        if (window.stopped) setTimeout(() => this.onerror?.({ message: 'No memory left' }))
        else send.apply(this, message)
      }
    })
    await page.goto(address)
    const again = page.getByRole('button', { name: 'Réessayer' })
    await again.waitFor()
    expect(await page.locator('.absent').innerText()).toContain('No memory left.')
    await page.evaluate(() => (window.stopped = false))
    await again.click()
    await calculated(page)
    const line = await page.locator('h1').innerText()
    await page.locator('[data-key="set-wall"]').click()
    await page.evaluate(() => (window.stopped = true))
    await page.locator('#exact-wall').fill('0.27')
    const back = page.getByRole('button', { name: 'Revenir à la maison d’avant' })
    await back.waitFor()
    // The figures on screen are still those of the house before, and so is the headline.
    expect(await page.locator('h1').innerText()).toBe(line)
    await sound(page, 'a failed change')
    await back.click()
    await calculated(page)
    expect(await page.locator('#busy').innerText()).toBe('')
    await context.close()
  })
})

describe('Another house', () => {
  const figures = page => page.locator('#tabs').innerText()
  /** Holds back every calculation, or lets it fail, from the moment it is asked for. */
  const hold = page =>
    page.addInitScript(() => {
      const send = Worker.prototype.postMessage
      window.mode = ''
      window.held = []
      Worker.prototype.postMessage = function (...message) {
        if (window.mode === 'hold') window.held.push(() => send.apply(this, message))
        else if (window.mode === 'fail') setTimeout(() => this.onerror?.({ message: 'No memory left' }))
        else send.apply(this, message)
      }
      window.release = () => {
        window.mode = ''
        for (const go of window.held.splice(0)) go()
      }
    })
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: shows nothing of the house before until its own year is there`, { timeout: 90000 }, async () => {
      const context = await browser.newContext({ viewport: { width: size[0], height: size[1] } }),
        page = await context.newPage()
      page.setDefaultTimeout(10000)
      await hold(page)
      await page.goto(address)
      await calculated(page)
      const before = await figures(page)
      // A change to the same house keeps its figures.
      await page.evaluate(() => (window.mode = 'hold'))
      if (isPhone(size[0])) await openSettings(page)
      await openRow(page, 'inertia')
      await page.getByRole('radio').first().click()
      expect(await page.locator('body').getAttribute('data-stale')).toBe('true')
      expect(await page.locator('h1').innerText()).not.toMatch(/^Calcul/)
      expect(await page.locator('.absent.first').count()).toBe(0)
      await toFiles(page)
      await page.locator('#open-file').setInputFiles(study('autre.xml'))
      expect(await page.locator('.absent.first').innerText()).toMatch(/L’année se calcule/)
      for (const words of before.match(/\d[\d\u202f ]*,\d/g) ?? []) expect(await figures(page)).not.toContain(words)
      await page.evaluate(() => window.release())
      await calculated(page)
      expect(await page.locator('.absent').count()).toBe(0)
      await context.close()
    })
  it(
    'that cannot be calculated leads back to the one before, also from its description',
    { timeout: 90000 },
    async () => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }),
        page = await context.newPage()
      page.setDefaultTimeout(10000)
      await hold(page)
      await page.goto(address)
      await calculated(page)
      const line = await page.locator('h1').innerText()
      await page.evaluate(() => (window.mode = 'fail'))
      await fromMenu(page, 'entry')
      await expect.poll(() => page.locator('#busy').innerText()).toContain('No memory left')
      expect(await page.locator('#busy').innerText()).not.toContain('maison d’avant')
      await page.evaluate(() => (window.mode = ''))
      await page.locator('#busy button').last().click()
      await calculated(page)
      expect(await page.locator('h1').innerText()).toBe(line)
      // A file has no figures of its own: the place of the picture says it, and leads back as well.
      await page.evaluate(() => (window.mode = 'fail'))
      await toFiles(page)
      await page.locator('#open-file').setInputFiles(study('autre.xml'))
      await past(page)
      await expect.poll(() => page.locator('.absent.first').innerText()).toContain('No memory left')
      await page.evaluate(() => (window.mode = ''))
      await page.locator('.absent.first .second').click()
      await calculated(page)
      expect(await page.locator('h1').innerText()).toBe(line)
      await context.close()
    }
  )
})

describe('While a year is calculated', () => {
  const places = page =>
      page.evaluate(() =>
        ['#tabs', '#image', '#year', '.canvas'].map(name =>
          Math.round(document.querySelector(name).getBoundingClientRect().top + scrollY)
        )
      ),
    done = page =>
      page.evaluate(() =>
        ['bbio', 'dh', 'cep'].map(key => Number(document.getElementById('tabs').style.getPropertyValue('--' + key)))
      ),
    change = async page => {
      await page.locator('[data-key="set-wall"]').click()
      const before = await places(page)
      await page.locator('.choose .option').first().click()
      return before
    }
  it('each figure fills its line in turn, and nothing covers or moves the picture', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    const before = await change(page)
    await page.waitForFunction(() => {
      const { style } = document.getElementById('tabs'),
        at = key => Number(style.getPropertyValue('--' + key))
      return at('bbio') === 1 && at('dh') > 0 && at('dh') < 1
    })
    expect((await done(page))[2]).toBe(0)
    expect(await places(page)).toEqual(before)
    expect(await page.locator('#busy').evaluate(node => node.offsetWidth)).toBeLessThan(2)
    await calculated(page)
    expect(await places(page)).toEqual(before)
    expect(await page.locator('.strip .veil').isHidden()).toBe(true)
    await page.waitForFunction(() => !document.body.dataset.work)
    expect(errors).toEqual([])
    await close()
  })
  it('the new year is written across the strip, once', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2], 'fr', 'no-preference')
    await page.locator('.strip .sweep').waitFor({ state: 'hidden' })
    await change(page)
    await page.evaluate(() => {
      window.seen = []
      new MutationObserver(() =>
        window.seen.push(parseFloat(document.querySelector('.strip .sweep').style.left))
      ).observe(document.querySelector('.strip .sweep'), { attributes: true, attributeFilter: ['style'] })
    })
    await calculated(page)
    await page.locator('.strip .sweep').waitFor({ state: 'hidden' })
    await page.waitForFunction(() => window.seen.at(-1) === 100 && document.querySelector('.strip .sweep').hidden)
    const seen = await page.evaluate(() => window.seen)
    expect(seen.length).toBeGreaterThan(3)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
    expect(errors).toEqual([])
    await close()
  })
})

describe('On a low screen', () => {
  it('the year does not lie over a picture', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit([1280, 720])
    for (const figure of ['bbio', 'dh', 'cep']) {
      await page.locator('#tab-' + figure).click()
      const [picture, year] = await page.evaluate(() => [
        Math.max(
          ...[...document.querySelectorAll('#image .half, #image .frame > svg')].map(
            node => node.getBoundingClientRect().bottom
          )
        ),
        document.querySelector('.strip').getBoundingClientRect().top
      ])
      expect(picture, figure).toBeGreaterThan(300)
      expect(picture, figure).toBeLessThanOrEqual(year)
    }
    expect(errors).toEqual([])
    await close()
  })
  for (const size of [
    [1024, 768],
    [1280, 720],
    [1440, 760],
    [1440, 900]
  ])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} × ${size[1]} px, ${language}: the switch of the picture lies over nothing that a study says`,
        { timeout: 60000 },
        async () => {
          const { page, errors, close } = await visit(size, language)
          await toFiles(page)
          await page.locator('#sheet [data-key="example"]').click()
          await calculated(page)
          for (const figure of ['bbio', 'dh', 'cep']) {
            await page.locator('#tab-' + figure).click()
            await page.locator('.studyLead .twoBar b').last().waitFor()
            const [covered, year] = await page.evaluate(() => {
              const at = document.querySelector('.viewSwitch').getBoundingClientRect(),
                said = [...document.querySelectorAll('.studyLead :is(h2, p, span, b, small, .twoTrack, button)')]
              return [
                said
                  .filter(node => {
                    const box = node.getBoundingClientRect()
                    return box.right > at.left && box.left < at.right && box.bottom > at.top && box.top < at.bottom
                  })
                  .map(node => node.textContent || node.className),
                document.querySelector('.strip').getBoundingClientRect().bottom
              ]
            })
            expect(covered, figure).toEqual([])
            expect(year, figure).toBeLessThanOrEqual(size[1] + 1)
          }
          expect(errors).toEqual([])
          await close()
        }
      )
  it(
    'the reason stands under the choice it is about, in sight with it, and the picture keeps still',
    { timeout: 60000 },
    async () => {
      const { page, errors, close } = await visit([1280, 720])
      for (const setting of ['wall', 'glass']) {
        await page.locator(`[data-key="set-${setting}"]`).click()
        const at = await top(page, '#image .frame')
        await page.locator('.choose .option').last().click()
        await calculated(page)
        await page.locator('.whyHere .because').waitFor()
        // Nothing moved, and nothing is asked.
        expect(Math.abs((await top(page, '#image .frame')) - at), setting).toBeLessThanOrEqual(1)
        expect(await page.locator('[data-key="keep"], [data-key="giveback"]').count()).toBe(0)
        const [choice, column, under, reason, answer, picture, year] = await page.evaluate(() => [
          document.querySelector('.option[aria-checked="true"]').getBoundingClientRect().top,
          document.querySelector('.sideScroll').getBoundingClientRect().top,
          document.querySelector('.whyHere').getBoundingClientRect().top -
            document.querySelector('.option[aria-checked="true"]').getBoundingClientRect().bottom,
          // The sentence. The quantities under it may take a scroll here.
          document.querySelector('.whyHere p').getBoundingClientRect().bottom,
          document.querySelector('.trial').getBoundingClientRect().bottom,
          document.querySelector('#image .frame').getBoundingClientRect().top,
          document.querySelector('.strip').getBoundingClientRect().bottom
        ])
        expect(choice, setting).toBeGreaterThanOrEqual(column - 1)
        expect(Math.abs(under), setting).toBeLessThanOrEqual(1)
        expect(reason, setting).toBeLessThanOrEqual(721)
        expect(answer, setting).toBeLessThanOrEqual(picture + 1)
        expect(year, setting).toBeLessThanOrEqual(721)
        await goOn(page)
      }
      // Both are there, each with its cross. Without the last one there is no variant, and the house is on screen.
      expect(await page.locator('.changes li').count()).toBe(2)
      await page.locator('[data-key="undo-wall"]').click()
      await calculated(page)
      expect(await page.locator('.changes li').count()).toBe(1)
      const start = '46,1'
      await page.locator('[data-key="undo-glass"]').click()
      await calculated(page)
      expect(await page.locator('.changes').count()).toBe(0)
      expect(await value(page)).toBe(start)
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
    for (const svg of document.querySelectorAll('#image .frame > svg, #image .names, #image svg.lanes')) {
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
          await zoomTo(page, zoom)
          // The widest watts of the network of Bbio are those of the hour that needs most cooling.
          if (figure === 'bbio' && zoom === zooms[language][4]) await page.locator('.peaks .jump').nth(1).click()
          const seen = {}
          for (const width of [360, 390, 600, 860, 910, 960, 1024, 1181, 1280, 1440, 1920, 2560]) {
            await page.setViewportSize({ width, height: 900 })
            await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
            const { sizes, faults } = await words(page),
              where = [figure, zoom, width].join(', '),
              // Upright on a phone, small where two houses share a narrow column, large elsewhere.
              kind = await page
                .locator('#image')
                .evaluate(node => node.dataset.narrow + (node.querySelector('.flow.small') ? ', small' : ''))
            expect(faults, where).toEqual([])
            expect(sizes[0], where).toBeGreaterThanOrEqual(11)
            // Each kind has its own sizes, whatever the width.
            seen[kind] ??= sizes
            expect(sizes, where).toEqual(seen[kind])
          }
          expect(Object.keys(seen).length).toBeGreaterThanOrEqual(2)
        }
      await close()
    })
})

describe('A phone', () => {
  /** What is drawn past the edge of its picture: a band, a dashed outline, the machine or a word. */
  const outside = page =>
    page.evaluate(() =>
      [...document.querySelectorAll('#image .frame > svg')].flatMap(svg => {
        const frame = svg.getBoundingClientRect()
        return [...svg.querySelectorAll('path, rect, text')]
          .map(node => [node.textContent || node.dataset.part || node.classList.value, node.getBoundingClientRect()])
          .filter(([, box]) => box.width && (box.left < frame.left - 0.5 || box.right > frame.right + 0.5))
          .map(
            ([name, box]) => `${name}: ${Math.round(box.left - frame.left)} to ${Math.round(box.right - frame.left)}`
          )
      })
    )
  // Every source, the most names at once, and a change that leaves a dashed outline wider than its band.
  const kits = [
    { heat: 'gas', water: 'same' },
    { heat: 'gas', water: 'same', cooling: true, solar: true },
    { heat: 'pellet', water: 'tank', vent: 'fixed' },
    { heat: 'ground', water: 'same', cooling: true, solar: true },
    { heat: 'panels', water: 'solar', solar: true },
    { heat: 'gas', water: 'same', from: { heat: 'panels', water: 'tank' } },
    {
      heat: 'air-living',
      water: 'heat-pump-extract',
      cooling: true,
      solar: true,
      from: { heat: 'panels', water: 'tank' }
    }
  ]
  for (const { from, ...kit } of kits)
    it(
      `keeps the energy inside its picture: ${Object.values({ ...kit, ...(from && { from: from.heat }) }).join(', ')}`,
      { timeout: 240000 },
      async () => {
        const house = describedInputs({}),
          link =
            '#study=' +
            encodeURIComponent(
              JSON.stringify(
                snapshot(true, {
                  inputs: { ...house, ...kit },
                  start: from && { inputs: { ...house, ...from } },
                  fig: 'cep',
                  near: 0,
                  hour: null
                })
              )
            )
        for (const language of ['fr', 'en']) {
          const { page, errors, close } = await visit([390, 844], language, 'reduce', link)
          expect(await page.locator('#image svg.energy').count()).toBe(1)
          for (const width of [320, 340, 360, 390, 412, 430, 480]) {
            await page.setViewportSize({ width, height: 844 })
            await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
            expect(await outside(page), [language, width].join(', ')).toEqual([])
            expect((await words(page)).faults, [language, width].join(', ')).toEqual([])
          }
          expect(errors).toEqual([])
          await close()
        }
      }
    )
  it('has room for whose figures those of a study are', { timeout: 240000 }, async () => {
    for (const results of [false, true])
      for (const language of ['fr', 'en']) {
        const { page, errors, close } = await visit([390, 844], language)
        await open(page, study('maison.xml', { full: true, buildings: [{ exact: true, energy: true }], results }))
        await calculated(page)
        for (const width of [320, 360, 390, 480]) {
          await page.setViewportSize({ width, height: 844 })
          const tabs = await page.locator('#tabs .tab').evaluateAll(all =>
            all.map(tab => {
              const box = tab.getBoundingClientRect(),
                edge = box.right - parseFloat(getComputedStyle(tab).paddingRight)
              return {
                whose: Boolean(tab.querySelector('.whose')),
                over: Math.max(
                  0,
                  ...[...tab.querySelectorAll('.tabValue > *')].map(node =>
                    Math.round(node.getBoundingClientRect().right - edge)
                  )
                ),
                off: box.right > innerWidth + 0.5
              }
            })
          )
          const where = [language, width, results].join(', ')
          expect(
            tabs.some(tab => tab.whose),
            where
          ).toBe(true)
          for (const { over, off } of tabs) expect([over, off], where).toEqual([0, false])
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), where).toBeLessThan(1)
        }
        expect(errors).toEqual([])
        await close()
      }
  })
})

describe('The house of the visitor', () => {
  it('has its entry at the top of a phone, in 44 px', { timeout: 60000 }, async () => {
    for (const language of ['fr', 'en']) {
      const { page, errors, close } = await visit(widths[0], language),
        entry = page.locator('.houses [data-key="describe"]')
      expect((await entry.boundingBox()).height).toBeGreaterThanOrEqual(44)
      await entry.click()
      expect(await page.locator('#sheet [data-key="own-file"]').isVisible()).toBe(true)
      await page.locator('#sheet [data-key="entry"]').click()
      await page.locator('#own-width').waitFor()
      // From here on the page names the house itself.
      expect(await entry.count()).toBe(0)
      expect(errors).toEqual([])
      await close()
    }
  })
  it('has its place next to the example, beside the calculation as well', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    await view(page, 'calc')
    expect(await page.locator('[data-key="describe"]').isVisible()).toBe(true)
    await openHouses(page)
    expect(await page.locator('.houses [data-key="own-file"]').isVisible()).toBe(true)
    // It closes with Escape, and hands the focus back.
    await page.keyboard.press('Escape')
    expect(await page.locator('.houseActs[open]').count()).toBe(0)
    await close()
  })
  it('is drawn as it is and named in full, as the example is', { timeout: 120000 }, async () => {
    for (const width of widths)
      for (const language of ['fr', 'en']) {
        const { page, errors, close } = await visit(width, language),
          lines = key => page.locator(`[data-key="${key}"] .portrait`).evaluate(node => node.innerHTML),
          cut = () =>
            page.evaluate(() =>
              [
                document.documentElement.scrollWidth > document.documentElement.clientWidth ? 'the page' : '',
                ...[...document.querySelectorAll('.houses > button :is(b, small), .houseActs > summary :is(b, small)')]
                  .filter(node => node.scrollWidth > node.clientWidth)
                  .map(node => node.textContent)
              ].filter(Boolean)
            )
        expect(await cut(), [width, language].join()).toEqual([])
        const first = await lines('houses')
        await fromMenu(page, 'entry')
        const before = await lines('houses')
        expect(before).not.toBe(first)
        await page.locator('#own-storeys').selectOption({ index: 1 })
        await expect.poll(() => lines('houses')).not.toBe(before)
        expect(await cut(), [width, language].join()).toEqual([])
        expect(errors).toEqual([])
        await close()
      }
  })
})
it('shows the keyboard on the house as a thin line around its picture', { timeout: 60000 }, async () => {
  const { page, close } = await visit(widths[2])
  await page.locator('#image .house3d').first().focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  const seen = await page.evaluate(() => {
    const house = document.activeElement
    return [
      house.matches('.house3d'),
      getComputedStyle(house).outline,
      house.getBoundingClientRect().width === house.closest('.flowBox').getBoundingClientRect().width
    ]
  })
  expect(seen).toEqual([true, expect.stringMatching(/solid 2px|^2px solid/), true])
  await close()
})
describe('The first screen of a laptop', () => {
  /** The height of a picture at each of these sizes: it leads, and gives nothing up for the rest. */
  const least = { bbio: [285, 314, 321, 285], dh: [310, 310, 321, 310], cep: [326, 326, 326, 326] }
  const sizes = [
    [1280, 720],
    [1280, 800],
    [1440, 900],
    [1024, 768]
  ]
  for (const [i, size] of sizes.entries())
    for (const language of ['fr', 'en'])
      it(`${size.join(' × ')}, ${language}: holds the picture and the whole year`, { timeout: 90000 }, async () => {
        const { page, errors, close } = await visit(size, language)
        const places = {}
        const holds = async (figure, where) => {
          await page.locator('#tab-' + figure).click()
          await page.evaluate(() => scrollTo(0, 0))
          const { foot, tall, end, top, at, cut } = await page.evaluate(() => {
            const strip = document.querySelector('.strip').getBoundingClientRect()
            return {
              at: document.querySelector('#image .frame').getBoundingClientRect().top,
              // A name is whole or it is not there.
              cut: [...document.querySelectorAll('.peaks .jump, .place > span')]
                .filter(node => node.scrollWidth > node.clientWidth + 1)
                .map(node => node.textContent),
              foot: strip.bottom,
              top: strip.top,
              end: document.querySelector('#image > :last-child').getBoundingClientRect().bottom,
              tall: document
                .querySelector('#image .flowBox, #image .facadeBox, #image .frame > svg, #image svg.lanes')
                .getBoundingClientRect().height
            }
          })
          expect(foot, where + figure).toBeLessThanOrEqual(size[1])
          expect(end, where + figure + ': under the year').toBeLessThanOrEqual(top)
          expect(cut, where + figure).toEqual([])
          if (!where.startsWith('a study'))
            expect(at, where + figure + ': moved').toBeCloseTo((places[figure] ??= at), 0)
          expect(Math.round(tall), where + figure + ': the picture').toBeGreaterThanOrEqual(least[figure][i])
        }
        for (const figure of ['bbio', 'dh', 'cep']) await holds(figure, 'on opening, ')
        // The words that gave way stand over the accounts, once. The others stay with the picture.
        await page.locator('#tab-bbio').click()
        const lead = page.getByText(
            language === 'fr' ? /Mai, entre les deux, (n’)?ajoute/ : /May, between the two, adds/
          ),
          stays = (await lead.count()) > 0
        await view(page, 'calc')
        expect(await lead.count()).toBe(1)
        expect(await lead.isVisible()).toBe(!stays)
        await view(page, 'image')
        await choose(page, 'wall', 0)
        for (const figure of ['bbio', 'dh', 'cep']) await holds(figure, 'a change on trial, ')
        await page.locator('#aside .back').click()
        await toFiles(page)
        await page.locator('[data-key="example"]').click()
        await page.waitForFunction(() => !document.querySelector('#sheet').open)
        await calculated(page)
        await holds('bbio', 'a study, ')
        expect(errors).toEqual([])
        await close()
      })
})

describe('is drawn once, and not again and again as its scrollbar comes and goes', () => {
  // The browsers of these checks hide their scrollbars, and most visitors have one that takes room.
  let own
  beforeAll(async () => {
    own = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
  })
  afterAll(() => own?.close())
  it.each([900, 1380, 1460, 1500, 1540, 1609])('in a window %i px high', { timeout: 90000 }, async height => {
    const page = await own.newPage({ viewport: { width: 1537, height } })
    await page.goto(address)
    await calculated(page)
    await choose(page, 'wall', 0)
    await calculated(page)
    await page.waitForTimeout(500)
    const drawings = await page.evaluate(
      () =>
        new Promise(done => {
          let count = 0
          new MutationObserver(() => count++).observe(document.querySelector('#image'), { childList: true })
          setTimeout(() => done(count), 600)
        })
    )
    expect(drawings).toBe(0)
    await page.close()
  })
})
describe('The figure as a picture or as its calculation', () => {
  it('changes nothing beside it, and a row leads to its part of the picture', { timeout: 90000 }, async () => {
    const { page, errors, close } = await visit([1440, 900])
    const beside = () =>
      page.evaluate(() => {
        const { left, width } = document.querySelector('#stage').getBoundingClientRect()
        return [left, width, document.querySelector('#aside').innerText]
      })
    const before = await beside()
    await view(page, 'calc')
    expect(await beside()).toEqual(before)
    expect(await page.locator('#image .flowBox').first().isVisible()).toBe(false)
    // Lighting is no part of the heat picture.
    expect(await page.locator('#numbers tr.leads').count()).toBe(2)
    await page.locator('#numbers tr.leads').first().click()
    expect(await page.locator('#image .flowBox').first().isVisible()).toBe(true)
    // The part stays lit until a click elsewhere.
    expect(await page.locator('#image svg.lit').count()).toBeGreaterThan(0)
    await page.locator('.stageHead h2').click()
    expect(await page.locator('#image svg.lit').count()).toBe(0)
    // The address leads to it, the way back too.
    await view(page, 'calc')
    expect(page.url()).toMatch(/calcul$/)
    await page.goBack()
    expect(await page.locator('#numbers').count()).toBe(0)
    expect(errors).toEqual([])
    await close()
  })
  it(
    'lights the part of the picture that a part of the sum stands for, and only that',
    { timeout: 60000 },
    async () => {
      const { page, errors, close } = await visit(widths[3])
      const lit = () =>
          page
            .locator('#image svg .on[data-part]')
            .evaluateAll(all => [...new Set(all.map(node => node.dataset.part))].sort()),
        point = tone => page.locator(`#sum-parts [data-tone="${tone}"]`).hover()
      expect(await lit()).toEqual([])
      for (const tone of ['heating', 'cooling']) {
        await point(tone)
        expect(await lit()).toEqual([tone])
        // Both seasons step back as one, with their names, also the one that has nothing of it.
        expect(await page.locator('#image svg.flow:not(.lit)').count()).toBe(0)
      }
      // Lighting is in the sum and not in the balance of the house.
      await point('sun')
      expect(await lit()).toEqual([])
      expect(await page.locator('#sum-parts.lit').count()).toBe(0)
      await page.locator('#tab-cep').click()
      await point('use-heating')
      expect(await lit()).toContain('use-heating')
      await page.locator('.judgesHere').hover()
      expect(await lit()).toEqual([])
      expect(errors).toEqual([])
      await close()
    }
  )
  it('shows every other series of the year on the first screen', { timeout: 90000 }, async () => {
    for (const size of [
      [1024, 768],
      [1440, 900],
      [1537, 1609]
    ]) {
      const { page, close } = await visit(size)
      for (const figure of ['bbio', 'dh', 'cep']) {
        await page.locator('#tab-' + figure).click()
        await page.evaluate(() => scrollTo(0, 0))
        const { bottom, first, last, series } = await page.evaluate(() => {
          const chips = [...document.querySelectorAll('.layers .chip')],
            row = document.querySelector('.layers')
          return {
            bottom: row.getBoundingClientRect().bottom,
            first: row.scrollHeight,
            last: row.clientHeight,
            series: chips.length
          }
        })
        expect(series, figure).toBeGreaterThan(3)
        expect(bottom, size + ', ' + figure).toBeLessThanOrEqual(size[1])
        expect(first, size + ', ' + figure + ': a row is cut').toBeLessThanOrEqual(last + 1)
      }
      await close()
    }
  })
  for (const [size, language] of [
    [widths[0], 'en'],
    [widths[3], 'fr']
  ])
    it(size[0] + ' px, ' + language + ': draws several series over one time', { timeout: 90000 }, async () => {
      const { page, errors, close } = await visit(size, language)
      if (isPhone(size[0])) await page.locator('.yearLine').click()
      const add = key => page.locator(`[data-key="series-${key}"]`).click(),
        place = () => page.locator('[data-key="series-need.mass"]').evaluate(node => node.getBoundingClientRect().top),
        names = () => page.locator('.bandName b').allInnerTexts()
      expect(await page.locator('.bandName').isVisible()).toBe(false)
      const before = await place()
      // Whatever is asked for first, they stand in the order of the buttons.
      await add('need.mass')
      if (!isPhone(size[0])) expect(Math.abs((await place()) - before)).toBeLessThanOrEqual(1)
      await add('need.out')
      expect(await names()).toEqual(
        {
          fr: ['Bbio', 'Température dehors', 'Température de la masse'],
          en: ['Bbio', 'Outside temperature', 'Temperature of the mass']
        }[language]
      )
      // The bands have one width, and one frame goes through all of them.
      const [lefts, high] = await page.evaluate(() => [
        [...document.querySelectorAll('.hours')].map(node => Math.round(node.getBoundingClientRect().left)),
        document.querySelector('.canvas .frame').offsetHeight - document.querySelector('#year-band').offsetHeight
      ])
      expect(new Set(lefts).size).toBe(1)
      expect(high).toBeGreaterThanOrEqual(0)
      if (!isPhone(size[0])) {
        const last = page.locator('.hours').last()
        await last.scrollIntoViewIfNeeded()
        await last.hover({ position: { x: 400, y: 20 } })
        const hours = await page.locator('.mark').evaluateAll(marks => marks.map(({ style }) => style.left + style.top))
        expect(hours).toHaveLength(3)
        expect(new Set(hours).size).toBe(1)
        expect((await page.locator('.tip').innerText()).match(/°C/g)).toHaveLength(2)
      }
      await sound(page, 'several series')
      // Closer, the picture is not covered by them.
      await page.locator('[data-key="width-days"]').click()
      await page.waitForTimeout(300)
      const [picture, year] = await page.evaluate(() =>
        ['#image', '.strip'].map(name => document.querySelector(name).getBoundingClientRect().toJSON())
      )
      expect(year.top).toBeGreaterThanOrEqual(picture.bottom - 2)
      expect(errors).toEqual([])
      await close()
    })
  it('keeps the charts of three days still, whatever the sun does', { timeout: 90000 }, async () => {
    const { page, close } = await visit([1440, 900])
    for (const figure of ['bbio', 'dh', 'cep']) {
      await page.locator('#tab-' + figure).click()
      await zoomTo(page, 'Trois jours')
      const chart = page.locator('#image svg.lanes').first(),
        places = new Set(),
        words = new Set()
      const { width, height } = await chart.boundingBox()
      for (const share of [0.12, 0.2, 0.28, 0.36, 0.44, 0.52]) {
        await chart.hover({ position: { x: width * share, y: height / 2 } })
        await page.waitForTimeout(80)
        words.add(await page.locator('.heliodon .sunWords > :first-child').innerText())
        const { y, height: tall } = await chart.boundingBox()
        places.add([Math.round(y), Math.round(tall)].join())
      }
      expect(words.size, figure).toBeGreaterThan(1)
      expect([...places], figure).toHaveLength(1)
    }
    await close()
  })

  for (const language of ['fr', 'en'])
    it('the whole year stays on the first screen at 1024 px, ' + language, { timeout: 90000 }, async () => {
      const { page, errors, close } = await visit([1024, 768], language)
      await view(page, 'calc')
      for (const figure of ['bbio', 'dh', 'cep']) {
        await page.locator('#tab-' + figure).click()
        for (const zoom of zooms[language].slice(0, 3)) {
          await zoomTo(page, zoom)
          await page.evaluate(() => scrollTo(0, 0))
          const foot = await page.locator('.strip').evaluate(node => node.getBoundingClientRect().bottom)
          expect(foot, figure + ', ' + zoom).toBeLessThanOrEqual(768)
        }
        await zoomTo(page, zooms[language][0])
      }
      // The names of a season stay apart in its narrower column.
      await page.locator('#tab-bbio').click()
      const touching = await page.locator('.half').evaluateAll(halves =>
        halves.flatMap(half => {
          const boxes = [...half.querySelectorAll('.name text')].map(node => node.getBoundingClientRect())
          return boxes.filter((x, i) =>
            boxes.some(
              (y, j) => i < j && x.left < y.right && y.left < x.right && x.top < y.bottom - 5 && y.top < x.bottom - 5
            )
          )
        })
      )
      expect(touching).toHaveLength(0)
      expect(errors).toEqual([])
      await close()
    })
})

describe('The largest loss', () => {
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: is named under the picture, and is the largest one in it`, { timeout: 90000 }, async () => {
      const { page, close } = await visit(size)
      const agrees = async where => {
        await openReading(page)
        const said = await page.locator('.largest').innerText(),
          number = text => Number(text.replace(/\D/g, '')),
          losses = await page
            .locator('.half.winter .name')
            .evaluateAll(names =>
              names
                .filter(({ dataset }) => ['roof', 'air', 'windows', 'walls', 'bridges', 'floor'].includes(dataset.part))
                .map(name => [...name.querySelector('.val').childNodes].find(node => node.nodeType === 3).textContent)
            )
        expect(number(/, ([\d\s]+)kWh/.exec(said)[1]), where).toBe(Math.max(...losses.map(number)))
      }
      await agrees('on opening')
      if (isPhone(size[0])) await openSettings(page)
      await choose(page, 'wall', 0)
      await agrees('with poor walls')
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
          bottom: document.querySelector('#image .frame > :first-child').getBoundingClientRect().bottom,
          bar: document.querySelector('#foot').getBoundingClientRect().top,
          strip: document.querySelector('.strip')?.getBoundingClientRect().top
        }))
        expect(bottom, figure).toBeLessThanOrEqual(bar)
        // The year waits behind its line until it is asked for.
        expect(strip, figure).toBe(undefined)
      }
      // That the tool is not official is said without a scroll, and leads to its limits.
      const notice = page.locator('.unofficial'),
        { y, height } = await notice.boundingBox()
      expect(await notice.innerText()).toBe(language === 'fr' ? 'non officiel' : 'unofficial')
      expect(y).toBeGreaterThanOrEqual(0)
      expect(height).toBeGreaterThanOrEqual(44)
      await page.locator('#tab-bbio').click()
      await notice.click()
      expect(await page.locator('#sheet').isVisible()).toBe(true)
      await close()
    })

  it('has room for the links beside the name and the language', { timeout: 60000 }, async () => {
    for (const width of [360, 390])
      for (const language of ['fr', 'en']) {
        const { page, close } = await visit([width, 800], language)
        const { brand, links, nav, end } = await page.evaluate(() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect()
          return {
            brand: box('.unofficial').right,
            links: document.querySelectorAll('#top nav > .link, #top nav > .more').length,
            nav: box('#top nav').left,
            end: box('#top nav').right
          }
        })
        expect(links).toBe(2)
        expect(brand, width + ' px').toBeLessThanOrEqual(nav)
        expect(end, width + ' px').toBeLessThanOrEqual(width - 8)
        await close()
      }
  })
})

describe('The equipment', () => {
  for (const size of [widths[0], widths[2]])
    it(
      `${size[0]} px: shows what cannot be calculated and what follows, by keyboard and by touch`,
      { timeout: 60000 },
      async () => {
        const { page, close } = await visit(size)
        if (isPhone(size[0])) await openSettings(page)
        await openRow(page, 'water')
        const gas = page.locator('[data-key="watergas"]')
        expect(await gas.getAttribute('aria-disabled')).toBe('true')
        // Beside the picture every choice says it; in the row of a phone the one that is pressed does.
        const said = choice => (isPhone(size[0]) ? page.locator('.choiceNote') : choice).innerText()
        await gas.click({ force: true })
        expect(await said(gas)).toContain('ne connaît pas cette paire')
        expect(await page.locator('.option[aria-checked="true"]').getAttribute('data-key')).toBe('watersame')
        await page.locator('button.back').click()
        await openRow(page, 'heat')
        const radios = page.getByRole('radio')
        expect(await radios.count()).toBe(4)
        const heaters = page.locator('[data-key="heatelectric"]')
        // The arrows walk through the choices without starting a year; Enter takes one.
        await radios.first().focus()
        for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
        expect(await page.evaluate(() => document.activeElement.dataset.key)).toBe('heatelectric')
        expect(await radios.first().getAttribute('aria-checked')).toBe('true')
        await page.keyboard.press('Enter')
        await calculated(page)
        expect(await heaters.getAttribute('aria-checked')).toBe('true')
        expect(await said(heaters)).toContain('L’eau chaude suit')
        // What is asked about the kind stands under it, and an answer takes the place of the one on trial.
        const answer = page.locator('[data-key="heatform1certified"]')
        expect(await answer.getAttribute('aria-pressed')).toBe('false')
        await answer.click()
        await calculated(page)
        expect(await answer.getAttribute('aria-pressed')).toBe('true')
        expect(await heaters.getAttribute('aria-checked')).toBe('true')
        await sound(page, 'a choice in two steps')
        await page.locator('button.back').click()
        expect(await page.locator('[data-key="set-water"]').textContent()).toContain('thermodynamique')
        await close()
      }
    )
})

describe('One choice changes one thing', () => {
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: the type of house, the equipment and the shutters`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visitPlain(size),
        phone = isPhone(size[0])
      // Every setting with its value, but for the one that is changed.
      const settings = async but => {
        if (phone) await openSettings(page)
        const rows = await page
          .locator('.lever, .context .setting')
          .evaluateAll(list =>
            list.map(n => [n.dataset.key, n.querySelector('.leverNow')?.textContent ?? n.textContent]).sort()
          )
        if (phone) await page.locator('#aside .close').click()
        return rows.filter(([key]) => key !== 'set-' + but)
      }
      for (const [setting, choice] of [
        ['shutters', 1],
        ['shutters', 0],
        ['vent', 2],
        ['shutters', 1]
      ]) {
        const before = await settings(setting)
        await pickSetting(page, phone, setting, choice)
        expect(await settings(setting), setting).toEqual(before)
      }
      // The effect of each type of house stands beside it before one is chosen.
      // Only the rectangle has a useful area and a side to choose. Above an unheated attic the colour of the roof counts for nothing.
      const values = async () =>
        (await settings('example')).filter(([key]) => !/width|open|size|turn|roofColour/.test(key))
      const kept = await values()
      if (phone) await openSettings(page)
      await page.locator('[data-key="set-example"]').click()
      expect(await page.locator('.house.choose > p').first().innerText()).toContain('Le reste ne change pas')
      await page.locator('[data-key="exampleattic"]').click()
      await calculated(page)
      await page.locator('.back').click()
      if (phone) await page.locator('#aside .close').click()
      expect(await values()).toEqual(kept)
      expect((await settings('example')).map(([key]) => key)).not.toContain('set-roofColour')
      await sound(page, 'an attic house')
      expect(errors).toEqual([])
      await close()
    })
  it('the types of house come with their figures', { timeout: 60000 }, async () => {
    const { page, close } = await visitPlain(widths[2])
    await page.locator('[data-key="set-example"]').click()
    expect(await page.locator('.option .cell').count()).toBe(15)
    // A shell has a Bbio and nothing else.
    // These figures did not come with the page: they are calculated first.
    await expect
      .poll(async () => (await page.locator('.option .cell').allInnerTexts()).filter(text => text === '–').length, {
        timeout: 40000
      })
      .toBe(2)
    await close()
  })
})

describe('At the edges', () => {
  it(
    'as soon as there is room for it beside the settings, the picture is the wide one',
    { timeout: 60000 },
    async () => {
      const { page, close } = await visit([1181, 900])
      expect(await page.locator('#image').getAttribute('data-narrow')).toBe('false')
      await close()
    }
  )
  it(
    'four exceeded ceilings leave room for the changes and margins under the headline',
    { timeout: 60000 },
    async () => {
      for (const size of [widths[2], widths[3]]) {
        const { page, close } = await visitPlain(size)
        await choose(page, 'shutters', 1)
        await page.locator('button.back').click()
        await choose(page, 'heat', 2)
        expect(await page.locator('h1').innerText()).toContain('quatre plafonds')
        const parts = await page.evaluate(() =>
          [...document.querySelectorAll('.verdictLine h1, .verdictLine > .exactly > summary')]
            .map(part => part.getBoundingClientRect())
            .map(({ left, right, top, bottom }) => ({ left, right, top, bottom }))
        )
        // One stands under the other, and all of them over the figures.
        const figures = await page.locator('#tabs').evaluate(node => node.getBoundingClientRect().top)
        expect(parts.length).toBe(2)
        expect(parts[1].top, size[0] + ' px').toBeGreaterThanOrEqual(parts[0].bottom - 1)
        for (const { left, right, bottom } of parts) {
          expect(left).toBeGreaterThanOrEqual(0)
          expect(right).toBeLessThanOrEqual(await page.locator('#rail').evaluate(node => node.offsetWidth))
          expect(bottom).toBeLessThanOrEqual(figures + 1)
        }
        await close()
      }
    }
  )
})

describe('A change on trial', () => {
  const values = page => page.locator('.tabValue b').allInnerTexts()
  for (const size of [widths[0], widths[2], widths[3]])
    it(
      `${size[0]} px: answers and gives the house back, with the picture in its place`,
      { timeout: 120000 },
      async () => {
        const { page, errors, close } = await visitPlain(size),
          phone = isPhone(size[0])
        await pickSetting(page, phone, 'inertia', 4)
        const own = await values(page)
        if (phone) await openSettings(page)
        await openRow(page, 'bay')
        const frame = await top(page, '#image .frame'),
          still = async where => {
            expect(await top(page, '#image .frame'), where).toBe(frame)
            // The house in winter is whole over the answer. That in summer is under it, one move of the thumb away.
            if (phone)
              expect(
                await page.evaluate(
                  () =>
                    document.querySelector('#image .winter').getBoundingClientRect().bottom -
                    document.querySelector('#aside').getBoundingClientRect().top
                ),
                where
              ).toBeLessThanOrEqual(0)
            await sound(page, where)
          }
        await page.getByRole('radio').last().click()
        await still('running')
        await page.locator('.trial.done').waitFor({ timeout: 60000 })
        await calculated(page)
        expect(await page.locator('.because').innerText()).toContain('le chauffage en moins l’emporte')
        expect(await page.locator('#said').textContent()).toMatch(/^Le Bbio .+→/)
        await still('answered')
        await giveBack(page, 'bay')
        await calculated(page)
        expect(await values(page)).toEqual(own)
        expect(await page.locator('.trial').count()).toBe(0)
        expect(errors).toEqual([])
        await close()
      }
    )
})

describe('A changed figure', () => {
  for (const language of ['fr', 'en'])
    it('stands after the one before it, whole in its tab, ' + language, { timeout: 120000 }, async () => {
      const { page, close } = await visit(widths[2], language)
      const own = await page.locator('.tabValue b').allInnerTexts()
      await choose(page, 'wall', 0)
      await page.locator('.back').click()
      const now = await page.locator('.tabValue b').allInnerTexts(),
        said = await page.locator('.tabValue').evaluateAll(nodes => nodes.map(node => node.textContent))
      const [first, then] = language === 'fr' ? ['avant ', ', maintenant '] : ['before ', ', now ']
      expect(said).toEqual(own.map((value, i) => first + value + ' → ' + then + now[i]))
      // The widest pair that a house can show.
      for (const width of [360, 390, 700, 960, 1024, 1181, 1280, 1440, 1520]) {
        await page.setViewportSize({ width, height: 844 })
        // Found and measured in one step: a new width draws the tabs again, and one taken away measures nothing.
        const out = await page.evaluate(
          wide =>
            [...document.querySelectorAll('.tab')].filter(tab => {
              const value = tab.querySelector('.tabValue')
              if (!value) return false
              value.querySelector('em').childNodes[1].textContent = wide[0]
              value.querySelector('b').textContent = wide[1]
              const box = tab.getBoundingClientRect(),
                parts = [value.querySelector('em'), value.querySelector('b')].map(part => part.getBoundingClientRect()),
                range = document.createRange()
              range.selectNodeContents(tab.querySelector('.tabName'))
              const name = range.getBoundingClientRect()
              return (
                parts[0].left < box.left + 4 ||
                parts[1].right > box.right - 4 ||
                name.right > box.right - 4 ||
                parts[0].right > parts[1].left + 1 ||
                (name.right > parts[0].left && name.bottom > parts[0].top + 4 && name.top < parts[0].bottom - 4)
              )
            }).length,
          language === 'fr' ? ['1 250', '1 346'] : ['1,250', '1,346']
        )
        expect(out, width + ' px').toBe(0)
        // The three values stand on one line, however long the name above one of them. In the column of a computer they stand
        // under one another and end on one line.
        const lines = await page
          .locator('.tabValue')
          .evaluateAll(
            (all, side) => all.map(node => node.getBoundingClientRect()[side]),
            width < 960 ? 'top' : 'right'
          )
        expect(Math.max(...lines) - Math.min(...lines), width + ' px').toBeLessThanOrEqual(1)
      }
      await close()
    })
  it('shows its difference beside every loss on a phone', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[0])
    await pickSetting(page, true, 'wall', 0)
    for (const part of ['Air', 'Murs', 'Sol']) {
      const label = page.locator('#image .name').filter({ hasText: new RegExp('^' + part + ' ') })
      // Once in winter, once in summer.
      expect(await label.locator('.change').count(), part).toBe(2)
    }
    await close()
  })
  it('stands whole with the settings, and over the picture where they are closed', { timeout: 120000 }, async () => {
    /** What stands outside its own line or block. */
    const cut = page =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('.verdictLine h1, .changes li, .changes button')].filter(node => {
            if (!node.checkVisibility()) return false
            const own = node.getBoundingClientRect(),
              around = node.closest('.changes, .verdictLine').getBoundingClientRect()
            return (
              own.left < around.left - 1 ||
              own.right > around.right + 1 ||
              own.top < around.top - 4 ||
              own.bottom > around.bottom + 4
            )
          }).length
      )
    for (const size of [[1181, 800], ...desktop]) {
      const { page, close } = await visit(size)
      await choose(page, 'future', 1)
      await goOn(page)
      await calculated(page)
      expect(await page.locator('#aside .changes li').count()).toBe(1)
      expect(await page.locator('#verdict .changes, .stageHead .changes').count()).toBe(0)
      expect(await cut(page), size[0] + ' px').toBe(0)
      // The settings always stand there. The change takes no height of the picture: the year stays on the first screen.
      expect(await page.locator('#aside .close').count()).toBe(0)
      const foot = await page.locator('.strip').evaluate(node => node.getBoundingClientRect().bottom)
      expect(foot, size[0] + ' px').toBeLessThanOrEqual(size[1] + 1)
      await close()
    }
  })
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: shows the house and its variant, and says which`, { timeout: 60000 }, async () => {
      const { page, errors, close } = await visit(size)
      if (isPhone(size[0])) await openSettings(page)
      await choose(page, 'wall', 3)
      await goOn(page)
      await calculated(page)
      if (isPhone(size[0])) await page.locator('#aside .close').click()
      const values = () => page.locator('.tabValue b').allInnerTexts(),
        after = await values()
      const on = () => page.locator('.variants > [aria-pressed="true"]').innerText()
      expect(await on()).toMatch(/^Murs/)
      await page.locator('[data-key="variant-house"]').click()
      expect(await values()).not.toEqual(after)
      expect(await headline(page)).toMatch(/^Sous ses plafonds/)
      expect(await on()).toMatch(/^L’exemple/)
      await page.locator('.variants > .variant').nth(1).click()
      expect(await values()).toEqual(after)
      expect(errors).toEqual([])
      await close()
    })
  it('has the former width of a band that moved clearly, and of no other', { timeout: 120000 }, async () => {
    const { page, close } = await visit(widths[2])
    expect(await page.locator('.former, .formerKey').count()).toBe(0)
    await choose(page, 'wall', 3)
    // The walls and the heating in winter, and the walls in summer where the picture is large.
    expect(await page.locator('#image path.former').count()).toBeGreaterThanOrEqual(2)
    expect(await page.locator('#image path.former').count()).toBeLessThan(8)
    expect(await page.locator('.formerKey').count()).toBe(1)
    await page.locator('#tab-cep').click()
    expect(await page.locator('#image path.former').count()).toBeGreaterThan(0)
    // The house before the change has nothing to be compared with.
    await page.locator('[data-key="variant-house"]').click()
    expect(await page.locator('.former, .formerKey').count()).toBe(0)
    await close()
  })
})

describe('A phone', () => {
  for (const height of [844, 664])
    it(`390 × ${height}: keeps the choices, the answer and the house together`, { timeout: 90000 }, async () => {
      const { page, errors, close } = await visit([390, height])
      // The list has the room under the figures, which stay in sight.
      await openSettings(page)
      const [figures, list] = [await page.locator('#tabs').boundingBox(), await page.locator('#aside').boundingBox()]
      expect(figures.y).toBeGreaterThanOrEqual(0)
      expect(Math.abs(list.y - figures.y - figures.height)).toBeLessThanOrEqual(2)
      expect(Math.abs(list.y + list.height - height)).toBeLessThanOrEqual(1)
      await openRow(page, 'wall')
      const inSight = () =>
        page.evaluate(() => {
          // What is asked is what a finger would touch there.
          const seen = node => {
            const { left, top, width } = node.getBoundingClientRect()
            return node.contains(document.elementFromPoint(left + width / 2, top + 6))
          }
          return Object.fromEntries(
            ['#aside [role="radio"]', '#answer', '.cause', '.where', '.half.winter svg'].map(part => [
              part,
              [...document.querySelectorAll(part)].filter(node => node.checkVisibility()).map(seen)
            ])
          )
        })
      // One choice after the other, without a scroll in between.
      for (const choice of [0, 3]) {
        await page.getByRole('radio').nth(choice).click()
        await calculated(page)
        await page.locator('.trial.done .cause:not(.coming)').waitFor()
        const seen = await inSight()
        expect(seen['#aside [role="radio"]'], 'the choices').toEqual([true, true, true, true])
        for (const [part, all] of Object.entries(seen)) expect(all[0], part).toBe(true)
      }
      // The three figures of every choice are one step away.
      expect(await page.locator('.option .cell:visible').count()).toBe(4)
      await page.locator('[data-key="all3"]').click()
      expect(await page.locator('.option .cell:visible').count()).toBe(12)
      await sound(page, 'all three figures')
      expect(errors).toEqual([])
      await close()
    })
  it('opens the year when a part of it is asked for, and keeps it open', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[0]),
      open = () => page.locator('.canvas').isVisible()
    expect(await open()).toBe(false)
    await zoomTo(page, 'Un mois')
    await page.getByRole('button', { name: 'L’année', exact: true }).click()
    expect(await open()).toBe(true)
    await page.locator('.yearLine').click()
    expect(await open()).toBe(false)
    expect(errors).toEqual([])
    await close()
  })
  it('says all that a computer says, one step further', { timeout: 90000 }, async () => {
    const told = async (size, before) => {
      const { page, errors, close } = await visit(size)
      const said = {}
      for (const house of ['example', 'mine']) {
        if (house === 'mine') {
          await fromMenu(page, 'entry')
          await page.locator('[data-key="described"]').click()
          await calculated(page)
        }
        await before(page)
        // The words of the picture and the amounts under the ceilings, the opened ones included.
        said[house] = await page
          .locator('.stageHead p:not(.ours), .flowLead, .largest, .readings span, .readings p')
          .evaluateAll(nodes => nodes.map(node => node.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean))
      }
      expect(errors).toEqual([])
      await close()
      return said
    }
    const wide = await told(widths[3], async page => page.locator('.exactly summary').click())
    const small = await told(widths[0], async page => {
      await openReading(page)
      const amounts = page.locator('[data-key="amounts"], .exactly summary').first()
      if (!(await amounts.evaluate(node => node.closest('details').open))) await amounts.click()
    })
    for (const house of ['example', 'mine']) {
      expect(wide[house].length, house).toBeGreaterThan(3)
      for (const words of wide[house]) expect(small[house], house).toContain(words)
    }
  })
})

describe('What a figure judges', () => {
  for (const size of widths)
    for (const language of ['fr', 'en'])
      it(`is said whole at ${size[0]} px, ${language}`, { timeout: 60000 }, async () => {
        const { page, close } = await visit(size, language)
        for (const fig of ['bbio', 'dh', 'cep']) {
          await page.locator('#tab-' + fig).click()
          const told = page.locator('.judgesHere')
          expect(await told.innerText()).toMatch(language === 'fr' ? / juge / : / judges /)
          expect(await told.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
        }
        await close()
      })
})

describe('An estimate', () => {
  it('concludes nothing from what is assumed, in the headline or in the tabs', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    await fromMenu(page, 'entry')
    await calculated(page)
    expect(await headline(page)).toMatch(/^Trop tôt pour dire si la maison respecte ses plafonds$/)
    for (const words of await page.locator('.tab .standing').allInnerTexts())
      expect(words).toMatch(/^Sous ou au-dessus (du plafond )?de /)
    expect(await page.locator('.tab .gauge i:not(.plain, .limit)').count()).toBe(0)
    await close()
  })
  for (const size of [widths[0], widths[2]])
    it(
      `${size[0]} px: says beside the question what the answer brought, and moves neither the picture nor the choices`,
      { timeout: 240000 },
      async () => {
        const { page, errors, close } = await visit(size),
          gain = page.locator('#aside .answerGain p'),
          places = () =>
            page.evaluate(() => [
              document.querySelector('#tabs').offsetTop,
              document.querySelector('#stage').offsetTop,
              document.querySelector('.answerGain').offsetHeight
            ])
        await fromMenu(page, 'entry')
        await calculated(page)
        await page.locator('[data-key="described"]').click()
        await page.locator('[data-key="next"]').click()
        await expect.poll(() => gain.innerText(), { timeout: 100000 }).toContain('selon ce qui reste à décider')
        const before = await places()
        await page.locator('#aside [data-key="known"]').click()
        await calculated(page)
        await expect.poll(() => gain.innerText(), { timeout: 100000 }).toMatch(/^Votre réponse .* la fourchette\./)
        expect(await places()).toEqual(before)
        const question = page.locator('#aside :is(.choose h2, .back + h2)').first(),
          name = await question.innerText()
        await page.locator('[data-key="after-answer"]').click()
        expect(await question.innerText()).not.toBe(name)
        expect(errors).toEqual([])
        await close()
      }
    )
  for (const [size, fast] of [
    [widths[0], true],
    [widths[2], true],
    [widths[0], false],
    [widths[2], false]
  ])
    it(
      `${size[0]} px${fast ? '' : ', the library alone'}: has one next step until it can conclude, and never asks what is answered`,
      { timeout: 120000 },
      async () => {
        const { page, errors, close } = await visit(size),
          next = page.locator('[data-key="next"]'),
          // What the rail holds stays on the screen, whatever the page scrolled.
          figures = () => page.locator('#tabs').evaluate(node => node.offsetTop),
          question = async () => {
            await next.click()
            return page.locator(isPhone(size[0]) ? '#aside .sideHead h2' : '#aside .choose h2').innerText()
          }
        if (!fast) await libraryAlone(page)
        await fromMenu(page, 'entry')
        await calculated(page)
        await page.locator('[data-key="described"]').click()
        const at = await figures(),
          leave = async () => {
            if (isPhone(size[0])) await page.locator('#aside .close').click()
          }
        // Left without an answer, a question makes place for another one.
        const left = await question()
        await leave()
        const seen = []
        // Every open setting is asked once, and the one that was left comes last.
        for (let turn = undecided(describedInputs({})).length; turn > 0; turn--) {
          const name = await question()
          expect(seen).not.toContain(name)
          seen.push(name)
          if (turn === 1) break
          await page.locator('#aside [data-key="known"]').click()
          await leave()
          expect(await figures()).toBe(at)
        }
        expect(seen.at(-1)).toBe(left)
        // The hours of the tank keep this house on one side of its ceilings. The fast calculation has shown that by now, so
        // the last answer ends the questions.
        if (fast) {
          await page.locator('#aside [data-key="known"]').click()
          await leave()
        } else {
          // The last answer and the next step in one go. Once this house is calculated more answers do not help, so the button may be gone at once.
          const asked = await page.evaluate(async () => {
            const frame = () => new Promise(requestAnimationFrame)
            document.querySelector('#aside [data-key="known"]').click()
            await frame()
            if (!document.querySelector('[data-key="next"]')?.checkVisibility()) {
              document.querySelector('#aside .close')?.click()
              await frame()
            }
            const button = document.querySelector('[data-key="next"]')
            button?.click()
            await frame()
            return button !== null
          })
          // The hours of the tank are asked in the description, which opens there.
          if (asked) {
            await expect.poll(() => page.evaluate(() => document.activeElement.id)).toBe('own-recharge')
            await page.locator('#own-recharge').selectOption('night')
            await calculated(page)
          }
        }
        await expect.poll(() => headline(page), { timeout: 40000 }).toMatch(/pour conclure$/)
        // More answers do not help near a ceiling.
        expect(await next.count()).toBe(0)
        expect(await figures()).toBe(at)
        expect(errors).toEqual([])
        await close()
      }
    )
})

describe('The year chooses the time', () => {
  const shown = page => page.locator('.timeHead h2').textContent()
  /** A move is drawn with the next frame of the browser, which can take a while on a busy machine. */
  const becomes = (page, words) =>
    expect
      .poll(() => shown(page), { timeout: 4000 })
      .toEqual(words instanceof RegExp ? expect.stringMatching(words) : words)
  /** Where a day of the year is on the screen. */
  const spot = async (page, day, down = 0.5) => {
    await page.locator('#year-band').evaluate(node => node.scrollIntoView({ block: 'center' }))
    const { x, y, width, height } = await page.locator('#year-band').boundingBox()
    return [x + (width * day) / 365, y + height * down]
  }
  const drag = async (page, from, to) => {
    await page.mouse.move(...from)
    await page.mouse.down()
    for (const share of [0.3, 0.7, 1])
      await page.mouse.move(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share)
    await page.mouse.up()
  }
  const grip = async (page, edge) => {
    await page.locator('#year-band').evaluate(node => node.scrollIntoView({ block: 'center' }))
    const { x, y, width, height } = await page.locator(`.grip[data-edge="${edge}"]`).boundingBox()
    return [x + width / 2, y + height / 2]
  }
  /** Drags an edge by as many pixels as there are to the start of a day: the other edge stays. */
  const pull = async (page, edge, from, to) => {
    const [x, y] = await grip(page, edge),
      { width } = await page.locator('#year-band').boundingBox()
    await drag(page, [x, y], [x + ((to - from) * width) / 365, y])
  }

  it('by mouse: an edge goes to the day where it is let go', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2]),
      button = name => page.getByRole('button', { name, exact: true }).getAttribute('aria-pressed')
    expect(await shown(page)).toBe('L’année entière')
    // A press on an edge is not yet a move.
    await page.mouse.click(...(await grip(page, 'end')))
    expect(await shown(page)).toBe('L’année entière')
    // The days passed over in the whole year are chosen, and no button is that of twelve days.
    await drag(page, await spot(page, 92.5), await spot(page, 103.5))
    await becomes(page, 'Du 3 au 14 avril')
    for (const name of zooms.fr) expect(await button(name), name).toBe('false')
    await pull(page, 'end', 104, 154)
    await becomes(page, 'Du 3 avril au 3 juin')
    await pull(page, 'start', 92, 71)
    await becomes(page, 'Du 13 mars au 3 juin')
    // Figures and words are those of these days.
    // Where the sentence of the picture gives way to the year, it stands over the calculation.
    const sentence = /^Du 13 mars au 3 juin d’une année type/,
      stays = (await page.locator('.stageHead p, .flowLead').filter({ hasText: sentence }).count()) > 0
    if (stays) await said(page, sentence)
    await view(page, 'calc')
    if (!stays) await said(page, sentence)
    expect(await page.locator('#numbers').innerText()).toMatch(/Du 13 mars au 3 juin, la maison fait/)
    // The bar says that it is that of the whole year, and what its points are is said once.
    await said(page, /Sur l’année entière/)
    await said(page, /Bbio, en points/)
    expect(await page.locator('.sum').innerText()).toContain('Sur l’année entière')
    // No name of a peak is cut beside a long date.
    expect(
      await page
        .locator('.peaks .jump')
        .evaluateAll(all => all.filter(chip => chip.scrollWidth > chip.clientWidth + 1).length)
    ).toBe(0)
    await view(page, 'image')
    // The frame moves with its length: 83 days.
    await drag(page, await spot(page, 100), await spot(page, 130))
    await becomes(page, 'Du 12 avril au 3 juillet')
    // Down to a few days: their hours, once let go. The least is one day.
    await pull(page, 'end', 184, 106)
    await becomes(page, 'Du 12 au 16 avril')
    await page.locator('#image .lanes').waitFor()
    expect(await page.locator('.adds').innerText()).toMatch(/^Ces cinq jours ajoutent/)
    await pull(page, 'end', 106, 40)
    await becomes(page, 'Le 12 avril')
    expect(await page.locator('.adds').innerText()).toMatch(/^Cette journée ajoute/)
    // A month that is met is that month.
    await page.locator('.months button').nth(0).click()
    await becomes(page, 'Janvier')
    await pull(page, 'end', 31, 59.4)
    await becomes(page, 'Du 1er janvier au 28 février')
    await pull(page, 'start', 0, 31)
    await becomes(page, 'Février')
    expect(await button('Un mois')).toBe('true')
    await page.mouse.click(...(await spot(page, 40.5, 0.52)))
    await becomes(page, 'Du 9 au 11 février')
    await page.locator('.months button').nth(3).click()
    await page.locator('.months button').nth(3).click()
    await becomes(page, 'L’année entière')
    expect(errors).toEqual([])
    await close()
  })
  it('keeps one picture while an edge is dragged, and the year in its place', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[3])
    await page.locator('.months button').nth(3).click()
    await becomes(page, 'Avril')
    const [x, y] = await grip(page, 'end'),
      { width } = await page.locator('#year-band').boundingBox(),
      place = await top(page, '.canvas')
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (const [last, words] of [
      [110, 'Du 1er au 20 avril'],
      [94, 'Du 1er au 4 avril'],
      [100, 'Du 1er au 10 avril'],
      [95, 'Du 1er au 5 avril']
    ]) {
      await page.mouse.move(x + ((last - 120) * width) / 365, y)
      await becomes(page, words)
      expect(await page.locator('#image .lanes').count(), words).toBe(0)
      expect(Math.abs((await top(page, '.canvas')) - place), words).toBeLessThanOrEqual(2)
    }
    await page.mouse.up()
    await page.locator('#image .lanes').waitFor()
    expect(await shown(page)).toBe('Du 1er au 5 avril')
    // Let go, the hours have a picture of their own: the year is at the foot of the screen, whole.
    const { bottom } = await page.locator('.canvas').evaluate(node => node.getBoundingClientRect().toJSON())
    expect(bottom).toBeLessThanOrEqual(900)
    await close()
  })
  it('goes over the end of the year, and a link brings the days back', { timeout: 90000 }, async () => {
    const { page, close } = await visit(widths[2])
    await page.getByRole('button', { name: 'Une saison', exact: true }).click()
    await pull(page, 'start', 273, 318)
    await becomes(page, 'Du 15 novembre au 30 avril')
    await pull(page, 'end', 120, 17)
    await becomes(page, 'Du 15 novembre au 17 janvier')
    const need = await said(page, /^Du 15 novembre au 17 janvier/)
    // DH counts nothing in these days: it goes to its peak, over as many days. The other figures come back to them.
    for (const [figure, words] of [
      ['dh', 'Du 10 juillet au 11 septembre'],
      ['cep', 'Du 15 novembre au 17 janvier'],
      ['bbio', 'Du 15 novembre au 17 janvier']
    ]) {
      await page.locator('#tab-' + figure).click()
      await becomes(page, words)
      await sound(page, figure)
    }
    const link = await copiedLink(page)
    await close()
    const { page: again, close: end } = await visit(widths[2], 'fr', 'reduce', link)
    await becomes(again, 'Du 15 novembre au 17 janvier')
    expect(await said(again, /^Du 15 novembre au 17 janvier/)).toBe(need)
    await end()
  })
  it('by keyboard alone, and says what is shown', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2]),
      year = page.locator('#year-band'),
      says = () => year.getAttribute('aria-valuetext')
    await year.focus()
    expect(await says()).toBe('L’année entière')
    for (const [key, words] of [
      ['PageDown', /^L’hiver, d’octobre à avril$/],
      ['ArrowRight', /^L’été, de juin à septembre$/],
      ['PageDown', /^(Juin|Juillet|Août|Septembre)$/],
      ['PageDown', /^Du \d+ /],
      ['PageDown', /\d+ h/],
      ['Home', /^L’année entière$/]
    ]) {
      await page.keyboard.press(key)
      expect(await says(), key).toMatch(words)
      // The year is drawn again, and still has the keyboard.
      expect(await page.evaluate(() => document.activeElement.id), key).toBe('year-band')
    }
    // Each edge is a slider of its own: a day, or a week with Shift.
    for (const [edge, keys, date, words] of [
      [
        'start',
        ['Shift+ArrowRight', 'Shift+ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft'],
        '16 janvier',
        'Du 16 janvier au 31 décembre'
      ],
      ['end', ['Shift+ArrowLeft', 'ArrowLeft'], '23 décembre', 'Du 16 janvier au 23 décembre']
    ]) {
      const slider = page.getByRole('slider', {
        name: edge === 'start' ? 'Premier jour montré' : 'Dernier jour montré'
      })
      await slider.focus()
      for (const key of keys) await page.keyboard.press(key)
      expect(await slider.getAttribute('aria-valuetext')).toBe(date)
      expect(await page.evaluate(() => document.activeElement.dataset.edge)).toBe(edge)
      expect(await shown(page)).toBe(words)
    }
    await close()
  })
  it('by touch, without taking the scroll of the page', { timeout: 60000 }, async () => {
    const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        reducedMotion: 'reduce'
      }),
      page = await context.newPage()
    await page.goto(address)
    await calculated(page)
    await openYear(page)
    await page.touchscreen.tap(...(await spot(page, 219.5)))
    await becomes(page, /^Du \d+ .*août/)
    // The page goes to the picture of these days by itself, just after it is drawn.
    await page.waitForTimeout(300)
    expect(await page.locator('.canvas').evaluate(node => getComputedStyle(node).touchAction)).toBe('pan-y')
    // Touch events of the browser itself: the finger keeps what it holds while the page is drawn again under it.
    const client = await context.newCDPSession(page),
      { width } = await page.locator('#year-band').boundingBox()
    const swipe = async ([x, y], end) => {
      const touch = (type, at) =>
        client.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x: at, y }] })
      await touch('touchStart', x)
      for (const share of [0.25, 0.5, 0.75, 1]) {
        await touch('touchMove', x + (end - x) * share)
        await page.waitForTimeout(40)
      }
      await touch('touchEnd')
    }
    // By the middle of the three days: beside it an edge would be taken instead. It is measured last, because the page
    // grows when the hours of these days are there, and the band then moves on the screen.
    const [to] = await spot(page, 20)
    await swipe(await spot(page, 219.4), to)
    await becomes(page, /janvier/)
    // An edge, from the end of July to the 10th of September.
    await zoomTo(page, 'Un mois')
    while ((await shown(page)) !== 'Juillet') await page.locator('.stepper button').last().click()
    const end = await grip(page, 'end')
    await swipe(end, end[0] + ((253 - 212) * width) / 365)
    await becomes(page, 'Du 1er juillet au 10 septembre')
    await context.close()
  })
  it('and nothing else does', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    for (const figure of ['bbio', 'dh', 'cep']) {
      await page.locator('#tab-' + figure).click()
      for (const zoom of zooms.fr) {
        await zoomTo(page, zoom)
        expect(await page.locator('.stageHead .seg').count(), figure + zoom).toBe(0)
        expect(await page.getByRole('button', { name: zoom, exact: true }).count()).toBe(1)
      }
    }
    await close()
  })
})

describe('One scale, and what it says', () => {
  /** What is drawn of the sun through the windows, in kWh, and the thickness of its band in pixels. */
  const sun = (page, season = '') =>
    page.evaluate(where => {
      const picture = document.querySelector('#image ' + where),
        // The band begins with the two corners of its tail.
        path = picture.querySelector('.stream[data-part="sun"] path').getAttribute('d'),
        [, upper] = /^M\S+ [\d.]+L\S+ ([\d.]+)/.exec(path),
        [, lower] = /L\S+ ([\d.]+)Z$/.exec(path),
        words = picture.querySelector('.name[data-part="sun"] .val').firstChild.textContent
      return { thick: lower - upper, kwh: Number(words.replace(/\D/g, '')) }
    }, season)
  it(
    'draws winter, summer and each alone at one thickness per kWh, and says that a month is wider',
    { timeout: 60000 },
    async () => {
      const { page, close } = await visit(widths[3])
      const winter = await sun(page, '.winter'),
        summer = await sun(page, '.summer'),
        each = winter.thick / winter.kwh
      expect(winter.kwh).toBeGreaterThan(1000)
      expect(Math.abs(summer.thick / summer.kwh / each - 1)).toBeLessThan(0.01)
      await page.getByRole('button', { name: 'Une saison', exact: true }).click()
      await page.getByRole('button', { name: 'L’autre saison' }).first().click()
      const alone = await sun(page)
      expect(alone.kwh).toBe(summer.kwh)
      expect(Math.abs(alone.thick / alone.kwh / each - 1)).toBeLessThan(0.01)
      await said(page, /Sur l’année entière/)
      await page.locator('.months button').first().click()
      expect(await page.locator('.turnHint').innerText()).toMatch(/bandes \d+ fois plus larges que pour une saison/)
      await close()
    }
  )
  it('shows both seasons whole on a phone, and says what neither covers', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[0])
    const { winter, summer, foot } = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect()
      return { winter: box('.half.winter'), summer: box('.half.summer'), foot: box('#foot') }
    })
    expect(winter.top).toBeGreaterThan(0)
    expect(summer.bottom).toBeLessThanOrEqual(foot.top)
    expect(winter.width).toBe(summer.width)
    await said(page, /Mai, entre les deux, (ajoute \d+ kWh de froid|n’ajoute rien)/)
    await close()
  })
  it('draws no edge that the house hides, and points at nothing while it turns', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit([1440, 900])
    await page.locator('.winter canvas.model').waitFor()
    /** The upper half of the house as drawn: the floor lies behind the walls and the roof there. */
    const upper = () =>
      page.evaluate(() => {
        const canvas = document.querySelector('.winter canvas.model'),
          { width, height } = canvas,
          { data } = canvas.getContext('2d').getImageData(0, 0, width, height),
          spots = Array.from({ length: width * height }, (_, i) => i).filter(i => data[4 * i + 3] > 250),
          [xs, ys] = [spots.map(i => i % width), spots.map(i => Math.floor(i / width))].map(all => {
            const sorted = all.toSorted((a, b) => a - b)
            return [sorted[0], sorted.at(-1)]
          }),
          wide = xs[1] - xs[0]
        return [
          ...canvas.getContext('2d').getImageData(xs[0] + wide * 0.15, ys[0], wide * 0.7, (ys[1] - ys[0]) * 0.48).data
        ]
      })
    await page.waitForTimeout(500)
    const before = await upper()
    await page.locator('.winter [data-id="floor"]').focus()
    await page.waitForTimeout(500)
    const after = await upper()
    expect(before.some(Boolean)).toBe(true)
    expect(after.filter((value, i) => Math.abs(value - before[i]) > 8).length).toBe(0)
    await page.evaluate(() => document.activeElement.blur())
    // From a band across the picture.
    const band = await page.locator('.winter .name[data-part="sun"]').first().boundingBox(),
      [x, y] = [band.x + band.width / 2, band.y + band.height / 2]
    await page.mouse.move(x, y)
    expect(await page.locator('.flow.lit').count()).toBeGreaterThan(0)
    await page.mouse.down()
    await page.mouse.move(x + 200, y + 90, { steps: 6 })
    expect(await page.locator('[data-turning]').count()).toBe(1)
    expect(await page.locator('.flow.lit').count()).toBe(0)
    await page.mouse.up()
    expect(errors).toEqual([])
    await close()
  })
  it('points at the same part in both seasons, and turns the house in both', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    // At its tail: the middle of its box lies beside a band that bends.
    await page.locator('.winter .stream[data-part="sun"]').hover({ position: { x: 24, y: 12 } })
    expect(await page.locator('.summer .stream[data-part="sun"]').getAttribute('class')).toContain('on')
    // The needle beside each house turns with it, and so does what is drawn.
    const needles = () => page.locator('.half .compass').evaluateAll(nodes => nodes.map(node => node.innerHTML)),
      drawn = () => page.locator('.half canvas').evaluateAll(nodes => nodes.map(node => node.toDataURL())),
      [before, model] = [await needles(), await drawn()]
    expect(before[0]).toBe(before[1])
    await page.locator('.winter .house3d').press('ArrowRight')
    const after = await needles()
    expect(after[0]).not.toBe(before[0])
    expect(after[1]).toBe(after[0])
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const turned = await drawn()
    for (const i of [0, 1]) expect(turned[i] === model[i], 'house ' + i).toBe(false)
    await close()
  })
  it('keeps what the drawing says of itself off its words', { timeout: 60000 }, async () => {
    for (const size of [[1181, 800], ...desktop])
      for (const language of ['fr', 'en']) {
        const { page, close } = await visit(size, language)
        for (const period of zooms[language].slice(0, 3)) {
          await zoomTo(page, period)
          const hit = await page.evaluate(() => {
            const notes = [...document.querySelectorAll('.scale, .turnHint')].map(node => node.getBoundingClientRect())
            return [...document.querySelectorAll('#image .frame text')]
              .filter(text => {
                const a = text.getBoundingClientRect()
                return notes.some(
                  b => a.left < b.right && b.left < a.right && a.top < b.bottom - 3 && b.top < a.bottom - 3
                )
              })
              .map(text => text.textContent)
          })
          expect(hit, [size[0], language, period].join(', ')).toEqual([])
        }
        await close()
      }
  })
  it('fills the gable above an unheated attic', { timeout: 120000 }, async () => {
    // In lines, as a browser without WebGL shows it: what stands in a model is read in tests/atelier-model.test.js.
    const { page, close } = await visitPlain(widths[2], 'fr', 'reduce', '?traits')
    await page.locator('[data-key="set-example"]').click()
    const count = await page.getByRole('radio').count()
    let found = 0
    for (let i = 0; i < count && !found; i++) {
      await page.getByRole('radio').nth(i).click()
      await calculated(page)
      found = await page.locator('.unheated').count()
    }
    expect(found).toBeGreaterThan(0)
    expect(
      await page
        .locator('.unheated')
        .first()
        .evaluate(node => getComputedStyle(node).fill)
    ).not.toBe('rgb(0, 0, 0)')
    await close()
  })
})

describe('The house under the sun of an hour', () => {
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: follows the hour, by day and by night`, { timeout: 60000 }, async () => {
      const { page, errors, close } = await visit(size),
        caption = () => page.locator('.heliodon figcaption').innerText(),
        model = () => page.locator('.heliodon canvas').evaluate(node => node.toDataURL())
      for (const figure of ['bbio', 'dh']) {
        await page.locator('#tab-' + figure).click()
        for (const zoom of zooms.fr.slice(3)) {
          await zoomTo(page, zoom)
          expect(await caption(), figure + zoom).toMatch(/Volets (ouverts|fermés)/)
        }
      }
      // From midnight on, hour by hour: the sun is down, then it rises.
      await page.locator('#year-band').focus()
      const down = [],
        drawn = new Set()
      for (let i = 0; i < 24; i++) {
        await page.keyboard.press('ArrowDown')
        down.push(/couché/.test(await caption()))
        drawn.add(await model())
      }
      expect(new Set(down).size).toBe(2)
      expect(drawn.size).toBeGreaterThan(8)
      expect(errors).toEqual([])
      await close()
    })
  it('leaves its words and its button above the year on a low screen', { timeout: 60000 }, async () => {
    const { page, close } = await visit([1280, 720])
    for (const figure of ['bbio', 'dh'])
      for (const width of ['days', 'hour']) {
        await page.locator('#tab-' + figure).click()
        await page.locator(`[data-key="width-${width}"]`).click()
        const [foot, year] = await page.evaluate(() => [
          document.querySelector('.heliodon figcaption').getBoundingClientRect().bottom,
          document.querySelector('#year > *').getBoundingClientRect().top
        ])
        expect(foot, figure + ', ' + width).toBeLessThanOrEqual(year)
      }
    await close()
  })
  it('takes the sun of a side by what stands before it, only when that is counted', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2]),
      plain = { width: 10, depth: 8, storeys: 'two' }
    /** The model, its marks and its words at an hour of a described house. */
    async function seen(more, day, clock) {
      const study = snapshot(true, {
        inputs: { ...defaults, example: 'mine', own: write({ ...plain, ...more }) },
        start: undefined,
        fig: 'bbio',
        near: 2,
        hour: rowOf(day, clock),
        period: 'year'
      })
      await page.goto('about:blank')
      await page.goto(address + '#study=' + encodeURIComponent(JSON.stringify(study)))
      await calculated(page)
      return {
        picture: await page.locator('.heliodon canvas').evaluate(node => node.toDataURL()),
        words: await page.locator('.heliodon figcaption').innerText(),
        marks: await page
          .locator('.heliodon .nearby')
          .evaluateAll(nodes => nodes.map(node => node.getAttribute('class')))
      }
    }
    const house = { rightBeside: 'house', rightAway: 6 },
      trees = { frontBeside: 'trees', frontAway: 6 },
      joined = { rightBeside: 'joined', rightShift: 3 }
    // The right side looks to the east: it has its sun in the morning.
    const [alone, morning] = [await seen({}, 171, 9), await seen(house, 171, 9)]
    expect(morning.picture).not.toBe(alone.picture)
    expect(alone.marks).toEqual([])
    expect(morning.marks).toEqual(['nearby'])
    expect(morning.words).toMatch(/Arc gris\s: maison voisine/)
    expect((await seen(house, 171, 17)).picture).toBe((await seen({}, 171, 17)).picture)
    // Trees in front: with leaves on in October, bare in December, both with a low sun from the south.
    const [autumn, winter] = [await seen(trees, 290, 13), await seen(trees, 354, 13)]
    expect(autumn.picture).not.toBe((await seen({}, 290, 13)).picture)
    expect(winter.picture).toBe((await seen({}, 354, 13)).picture)
    expect(autumn.words).toMatch(/Points\s: arbres/)
    expect(winter.words).toMatch(/arbres sans feuilles, sans ombre/)
    expect(winter.marks).toHaveLength(11)
    expect((await seen(joined, 171, 9)).words).toMatch(/Traits fins\s: maison accolée/)
    expect(errors).toEqual([])
    await close()
  })
  it('gives way to a drawing in lines without WebGL, and to nothing where the house has no shape', async () => {
    const { page, errors, close } = await visit(widths[2], 'fr', 'reduce', '?traits')
    expect(await page.locator('.half svg.house3d').count()).toBe(2)
    // The lines show the pieces of the model, its doors too, and each part is one button.
    const winter = page.locator('.half svg.house3d').first()
    expect(await winter.locator('.door').count()).toBeGreaterThan(0)
    const buttons = await winter.locator('[role=button]').evaluateAll(nodes => nodes.map(({ dataset }) => dataset.id))
    expect(buttons.length).toBeGreaterThan(4)
    expect(new Set(buttons).size).toBe(buttons.length)
    await zoomTo(page, 'Trois jours')
    expect(await page.locator('.heliodon').count()).toBe(0)
    expect(errors).toEqual([])
    await close()
  }, 60000)
})

describe('The year adding up', () => {
  for (const size of [widths[0], widths[2]])
    it(
      `${size[0]} px: gives the dates covered, draws nothing for zero and keeps the picture with the year`,
      { timeout: 60000 },
      async () => {
        const { page, errors, close } = await visit(size, 'fr', 'no-preference'),
          line = await page.locator('h1').innerText()
        await openYear(page)
        await page.locator('#replay').click()
        await page.waitForFunction(() => /^Du 1er janvier au \d+/.test(document.querySelector('h1').textContent))
        const cold = await page
          .locator('.sumParts [data-tone="cooling"]')
          .evaluate(node => node.getBoundingClientRect().width)
        expect(cold).toBe(0)
        expect(await page.locator('.sum > p').innerText()).toMatch(/^Du 1er janvier au .+ sur 46,1/)
        expect(await page.locator('#tab-bbio .standing').innerText()).toMatch(/^au \d+/)
        await page.waitForTimeout(900)
        const { picture, strip, bottom } = await page.evaluate(() => ({
          picture: document.querySelector('#image .frame').getBoundingClientRect().toJSON(),
          strip: document.querySelector('.canvas').getBoundingClientRect().toJSON(),
          bottom: innerHeight
        }))
        expect(picture.top).toBeGreaterThanOrEqual(-1)
        expect(picture.bottom).toBeLessThanOrEqual(strip.top)
        expect(strip.bottom).toBeLessThanOrEqual(bottom)
        await page.locator('#replay').click()
        await page.waitForFunction(() => !document.body.classList.contains('replaying'))
        expect(await page.locator('h1').innerText()).toBe(line)
        expect(await page.locator('#tab-bbio .standing').innerText()).toContain('plafond')
        expect(errors).toEqual([])
        await close()
      }
    )
})

describe('What explains itself', () => {
  it('gives the ceiling of every place under its figures', { timeout: 60000 }, async () => {
    for (const size of [widths[0], widths[2]]) {
      const { page, close } = await visit(size)
      if (isPhone(size[0])) await openSettings(page)
      await page.locator('[data-key="set-zone"]').click()
      const limits = await page.locator('.choose .cell.max').allInnerTexts()
      expect(limits).toHaveLength(24)
      expect(new Set(limits.filter((_, i) => i % 3 === 2)).size).toBeGreaterThan(3)
      await sound(page, 'places')
      await close()
    }
  })
  it('tells what can be asked of a study in the place of the settings', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await open(page, study('etude.xml'))
    expect(await page.locator('.lever').count()).toBe(0)
    const said = await page.locator('.house').innerText()
    for (const words of [/De quoi la maison est faite/, /Pourquoi deux Bbio\s\?/, /Ce que cette page ne dit pas/])
      expect(said).toMatch(words)
    await page.locator('[data-key="set-future"]').click()
    expect(await page.locator('.choose .option').count()).toBeGreaterThan(2)
    expect(errors).toEqual([])
    await close()
  })
  it('names no input of the library in the origin and limits', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    await page.locator('.unofficial').click()
    const text = await page.locator('#sheet').innerText()
    expect(text).toMatch(/\d+ valeurs déclarées et \d+ hypothèses/)
    expect(text).not.toMatch(/[a-z]+\.[a-z]+[A-Z]/)
    await close()
  })
})

describe('A phone gives its height to the picture', () => {
  it('in three days and one hour', { timeout: 60000 }, async () => {
    for (const width of [360, 390])
      for (const language of ['fr', 'en']) {
        const { page, close } = await visit([width, 844], language)
        // The whole year, a season and a month lie in the page. Closer, the year holds to the foot of the screen.
        for (const zoom of zooms[language].slice(3)) {
          await zoomTo(page, zoom)
          const taken = await page.evaluate(
            () => innerHeight - document.querySelector('.strip').getBoundingClientRect().top
          )
          // The bar at the foot, the months, the year, the five widths and what they show.
          expect(taken, [width, zoom].join(', ')).toBeLessThanOrEqual(200)
        }
        await close()
      }
  })
  it('and every button a target of 44 px in height', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[0])
    await pickSetting(page, true, 'wall', 0)
    await openHouses(page)
    for (const item of await page.locator('.houseList :is(button, .link)').all())
      expect((await item.boundingBox()).height, await item.innerText()).toBeGreaterThanOrEqual(44)
    await page.keyboard.press('Escape')
    const small = await page.evaluate(() => {
      const tall = node => {
        node.scrollIntoView({ block: 'center' })
        const { left, width, top, height } = node.getBoundingClientRect(),
          hits = y => node.contains(document.elementFromPoint(left + width / 2, y))
        let up = Math.round(top + height / 2),
          down = up
        while (hits(up - 1)) up--
        while (hits(down + 1)) down++
        // The rows of the headline are kept close, for the picture under them.
        return down - up + 1 >= (node.closest('#verdict') ? 30 : 43)
      }
      // The words inside a sentence are left out: a line of text is lower than a finger. So are the walls as a keyboard
      // reaches them: a finger touches the drawn wall.
      return [
        ...document.querySelectorAll('#top button, #verdict button, #verdict summary, #stage button, #foot button')
      ]
        .filter(
          node =>
            node.checkVisibility() &&
            node.offsetWidth &&
            !node.matches('.term, .skip, .unseen, .brand *, .readings *') &&
            !tall(node)
        )
        .map(node => node.className + ' ' + node.textContent)
    })
    expect(small).toEqual([])
    await close()
  })
  it('passes by the buttons that an open sheet covers', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[0]),
      reached = () =>
        page.evaluate(
          () =>
            [...document.querySelectorAll('#foot button')].filter(button => {
              button.focus()
              return document.activeElement === button
            }).length
        )
    expect(await reached()).toBe(1)
    await openSettings(page)
    expect(await reached()).toBe(0)
    await page.locator('#aside .close').click()
    expect(await reached()).toBe(1)
    await close()
  })
  it('and every button of the settings as well', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[0])
    const low = () =>
      page
        .locator('#aside :is(button, summary)')
        .evaluateAll(nodes =>
          nodes
            .filter(node => node.offsetWidth && node.offsetHeight < 43.5)
            .map(node => node.className + ' ' + node.textContent)
        )
    await openSettings(page)
    expect(await low()).toEqual([])
    await choose(page, 'wall', 0)
    expect(await low()).toEqual([])
    await page.locator('.back').click()
    expect(await low()).toEqual([])
    await close()
  })
})

/** A setting chosen beside the picture, or in the sheet of a phone. */
async function pickSetting(page, phone, setting, choice) {
  if (phone) await openSettings(page)
  await choose(page, setting, choice)
  await page.locator('.back').click()
  if (phone) await page.locator('#aside .close').click()
}

describe('The list of settings', () => {
  const order = page => page.locator('.lever').evaluateAll(rows => rows.map(row => row.dataset.key))
  const complete = page =>
    page.waitForFunction(
      () =>
        !document.querySelector('.lever.waits') && !/calcul/.test(document.querySelector('.leverState')?.textContent),
      null,
      {
        timeout: 120000
      }
    )
  it('is in the order of what each setting can still gain', { timeout: 60000 }, async () => {
    const { page, close } = await visit([1440, 900])
    const orders = []
    for (const figure of ['bbio', 'dh', 'cep']) {
      await page.locator('#tab-' + figure).click()
      const gains = await page
        .locator('.leverRows')
        .first()
        .locator('.leverTrack .less')
        .evaluateAll(bars => bars.map(bar => bar.offsetWidth))
      expect(gains.length, figure).toBeGreaterThan(2)
      // A bar that is cut stands for more than its length.
      expect(gains).toEqual(gains.toSorted((a, b) => b - a))
      orders.push((await order(page)).join())
    }
    expect(new Set(orders).size).toBe(3)
    expect(await page.locator('.whatIf, #tab-what, .rank').count()).toBe(0)
    await close()
  })
  it('keeps its order under a pointer while values arrive, and offers the new one', { timeout: 180000 }, async () => {
    // The fast calculation has the values before anyone is back on the list, which then opens in the new order.
    const fast = await visit([1440, 900])
    await fast.page.locator('#tab-bbio').click()
    await choose(fast.page, 'wall', 0)
    await goOn(fast.page)
    await complete(fast.page)
    expect(await fast.page.locator('[data-key="reorder"]').count()).toBe(0)
    const sorted = await order(fast.page)
    await fast.close()
    const { page, close } = await visit([1440, 900])
    await libraryAlone(page)
    await page.locator('#tab-bbio').click()
    const first = await order(page)
    await choose(page, 'wall', 0)
    await goOn(page)
    await page.locator('.leverHead').hover()
    // What is known stays readable while the rest is calculated.
    expect(await page.locator('.lever').count()).toBe(first.length)
    const early = await order(page)
    await complete(page)
    expect(await order(page)).toEqual(early)
    await page.locator('[data-key="reorder"]').click()
    expect(await order(page)).not.toEqual(early)
    expect(await order(page)).toEqual(sorted)
    expect(await page.locator('[data-key="reorder"]').count()).toBe(0)
    await close()
  })
  it('moves R and U together while either is held', { timeout: 120000 }, async () => {
    const { page, close } = await visit([1440, 900])
    await choose(page, 'wall', 3)
    const shown = () => page.locator('.exact output').allInnerTexts(),
      number = text => Number(text.split(' ')[0].replace(',', '.'))
    for (const id of ['#exact-wall-r', '#exact-wall']) {
      const before = await shown(),
        slider = page.locator(id)
      await slider.scrollIntoViewIfNeeded()
      const box = await slider.boundingBox()
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2)
      await page.mouse.down()
      for (const at of [0.4, 0.3]) {
        await page.mouse.move(box.x + box.width * at, box.y + box.height / 2)
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
        const [r, u] = (await shown()).map(number)
        // The air on both faces of a wall counts 0.17 m²·K/W. U is shown to a hundredth, so its R lies between two values.
        expect(r + 0.17).toBeGreaterThan(1 / (u + 0.0051) - 0.051)
        expect(r + 0.17).toBeLessThan(1 / (u - 0.0051) + 0.051)
      }
      expect(await shown()).not.toEqual(before)
      const held = await shown()
      await page.mouse.up()
      // Letting go changes neither.
      for (let i = 0; i < 5; i++) {
        expect(await shown()).toEqual(held)
        await page.evaluate(() => new Promise(done => requestAnimationFrame(done)))
      }
      await calculated(page)
      expect(await shown()).toEqual(held)
    }
    await close()
  })
  it('completes itself without taking the slider from the hand', { timeout: 120000 }, async () => {
    const { page, close } = await visit([1440, 900])
    await choose(page, 'wall', 3)
    const slider = page.locator('#exact-wall')
    await slider.scrollIntoViewIfNeeded()
    const box = await slider.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    const held = await slider.elementHandle()
    await page.waitForTimeout(4000)
    expect(await held.evaluate(node => node.isConnected)).toBe(true)
    await page.mouse.up()
    await close()
  })
})

describe('A house drawn in Sweet Home 3D', () => {
  const file = (name, entries) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(zip(entries)) }),
    inside = [[20, 20], [980, 20], [980, 780], [20, 780]], // prettier-ignore
    drawn = ring(box) + room('Séjour', inside) + opening('Fenêtre', 300, 790, 120, 135, 90),
    house = more => file('maison.sh3d', [['Home.xml', home(drawn + more)]])
  const chooseBeside = async (page, chosen) => {
    await fromMenu(page, 'entry')
    await calculated(page)
    const picker = page.waitForEvent('filechooser')
    await page.locator('[data-key="open-plan"]').focus()
    await page.keyboard.press('Enter')
    await (await picker).setFiles(chosen)
  }
  for (const size of [widths[0], widths[2]])
    for (const language of ['fr', 'en'])
      it(
        `${size[0]} px, ${language}: opens on its plan and asks what it cannot know`,
        { timeout: 120000 },
        async () => {
          const { page, errors, close } = await visit(size, language)
          await chooseBeside(page, house(compass(20) + opening('Porte de garage', 700, 790, 240, 200, 0)))
          await page.locator('.planBrief').waitFor()
          await calculated(page)
          await sound(page, 'the plan of a file')
          expect(await page.evaluate(() => document.activeElement.tagName)).toBe('H2')
          // What the file says is dark, and what it does not say is grey.
          const grey = id => page.locator(id).evaluate(node => node.classList.contains('guess'))
          expect([await grey('#import-front'), await grey('#plan-front'), await grey('#plan-thick')]).toEqual([true, false, false]) // prettier-ignore
          expect(await page.locator('#plan-thick').inputValue()).toBe('20')
          await page.locator('#import-front').selectOption('right')
          expect(await grey('#import-front')).toBe(false)
          await page.locator('[data-key="import-garage-yes"]').click()
          expect(await page.locator('.planBrief').innerText()).toMatch(/garage[”» ]/)
          await sound(page, 'the answers')
          await page.locator('[data-key="import-close"]').click()
          expect(await page.locator('.planBrief').count()).toBe(0)
          expect(errors).toEqual([])
          await close()
        }
      )
  it('says why a file is refused, and leaves the house as it was', { timeout: 90000 }, async () => {
    const { page, close } = await visit(widths[2])
    await chooseBeside(page, file('ancien.sh3d', [['Home', 'java']]))
    await page.locator('#sheet [role=alert]').waitFor()
    expect(await page.locator('#sheet [role=alert]').innerText()).toMatch(/ancien\.sh3d.*ancienne version/s)
    await page.locator('dialog .close').click()
    expect(await page.locator('[data-key="draw-plan"]').innerText()).toBe('Dessiner le plan')
    await close()
  })
  it('stands in the list beside a described house, which stays as it was', { timeout: 120000 }, async () => {
    const { page, close } = await visit(widths[2])
    await fromMenu(page, 'entry')
    await page.locator('#own-storeys').selectOption({ index: 1 })
    await calculated(page)
    await toFiles(page)
    await page.locator('#open-file').setInputFiles(house(''))
    await page.locator('.planBrief').waitFor()
    expect(await others(page)).toEqual(['La maison d’exemple', 'Votre maison'])
    await openHouses(page)
    await page.locator('.ownHouses .houseItem', { hasText: 'Votre maison' }).last().click()
    expect(await page.locator('.planBrief').count()).toBe(0)
    await fromMenu(page, 'own')
    expect(await page.locator('#own-storeys').evaluate(node => node.selectedIndex)).toBe(1)
    await close()
  })
  it('reads the file again for an answer, but not over a plan that was changed', { timeout: 120000 }, async () => {
    const { page, close } = await visit(widths[2]),
      other = ring([[990, 10], [1290, 10], [1290, 790], [990, 790]]), // prettier-ignore
      area = async () => (await page.locator('.planArea').textContent()).replace(/\s/g, ' ')
    await chooseBeside(page, house(compass(25) + other))
    // The bottom of the sheet looks to 155° on a compass.
    expect(await page.locator('#plan-front').innerText()).toMatch('au sud-est, 155°')
    await page.locator('[data-key="import-down-kept-no"]').click()
    const without = await area()
    await page.locator('[data-key="import-down-kept-yes"]').click()
    const whole = await area()
    expect(whole).not.toBe(without)
    // The notes, the answer and what can still be answered are found again.
    await page.waitForTimeout(600)
    await page.reload()
    await calculated(page)
    await fromMenu(page, 'own')
    await page.locator('[data-key="draw-plan"]').click()
    await page.locator('.planBrief').waitFor()
    expect(await page.locator('[data-key="import-down-kept-yes"]').getAttribute('aria-pressed')).toBe('true')
    await page.locator('[data-key="import-down-kept-no"]').click()
    expect(await area()).toBe(without)
    await page.locator('[data-key="import-down-kept-yes"]').click()
    await page.locator('#plan-thick').fill('30')
    await page.keyboard.press('Enter')
    const thicker = await area()
    await page.locator('[data-key="import-down-kept-no"]').click()
    expect(await page.locator('.planBrief .bad').innerText()).toMatch('Le plan a changé')
    expect(await area()).toBe(thicker)
    await close()
  })
})

it.each(['fr', 'en'])('ends with the code and the place for problems, in %s', async language => {
  const { page, errors, close } = await visit([390, 844], language)
  try {
    const links = page.locator('#source a')
    expect(await links.allInnerTexts()).toEqual(
      language === 'fr' ? ['code sur GitHub', 'Signaler un problème'] : ['code on GitHub', 'Report a problem']
    )
    expect(await links.evaluateAll(all => all.map(link => link.href))).toEqual([
      'https://github.com/bartcortooms/libthbce2020',
      'https://github.com/bartcortooms/libthbce2020/issues'
    ])
    // The fixed bar of a phone does not cover the last line.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    const last = await links.last().boundingBox(),
      bar = await page.locator('#foot').boundingBox()
    expect(last.y + last.height).toBeLessThanOrEqual(bar.y)
    expect(errors).toEqual([])
  } finally {
    await close()
  }
})
