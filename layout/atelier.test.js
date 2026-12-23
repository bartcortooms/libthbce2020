// What the unit tests cannot see: that the built page draws, in both languages and at four widths, and keeps still.
// Run with `npm run check:page` after `npm run lab`. No picture is compared, so a new colour or wording breaks nothing.
import { readFile } from 'node:fs/promises'
import { Buffer } from 'node:buffer'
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
/** A setting of the list. Those that hardly count for the figure on screen are folded under it. */
async function openRow(page, setting) {
  const row = page.locator(`[data-key="set-${setting}"]`)
  if (!(await row.isVisible())) await page.locator('.unmoved summary').click()
  await row.click()
}
async function choose(page, setting, choice) {
  await openRow(page, setting)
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

/** The part of the link that holds the study, copied as a visitor does. */
async function copiedLink(page) {
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: text => void (window.copied = text) }
    })
  )
  await command(page, 'Enregistrer')
  await command(page, 'Copier le lien')
  await page.locator('.kept').waitFor()
  await page.locator('dialog .close').click()
  return (await page.evaluate(() => window.copied)).replace(/^[^#]*/, '')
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
        if (size[0] <= 1180) await page.locator('#foot button').click()
        expect(await page.locator('.lever').count()).toBeGreaterThan(10)
        await sound(page, 'the settings')
        expect(errors).toEqual([])
        await close()
      })
})

describe('The page keeps still', () => {
  for (const size of desktop)
    it(
      `${size[0]} px: a change leaves the picture in its place, under a headline of one height`,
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
          [...document.querySelectorAll('#numbers h2, #numbers .accounts tr, .stripFoot')].map(node =>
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
    await page.locator('#foot button').click()
    await choose(page, 'wall', 3)
    const { bottom, sheet, start } = await page.evaluate(() => {
      const picture = document.querySelector('#image .frame > :first-child').getBoundingClientRect()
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
      await page.locator('.houses').waitFor()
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
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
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
        const { page, errors, close } = await visit(size)
        const bbio = await page.locator('#value-bbio').innerText()
        await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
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
        await page.getByRole('button', { name: 'Ouvrir', exact: true }).click()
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

const study = (name, options) => ({ name, mimeType: 'text/xml', buffer: Buffer.from(syntheticRsee(options)) })
const command = (page, name) => page.getByRole('button', { name, exact: true }).click()
/** Opens files through the sheet and waits for the year of the last one. */
async function open(page, files) {
  await command(page, 'Ouvrir')
  await page.locator('#open-file').setInputFiles(files)
  await page.waitForFunction(() => !document.querySelector('#sheet').open)
  await calculated(page)
}
const housesOf = async page => {
  await page.locator('.houses summary').click()
  const names = await page.locator('.houses li b').allInnerTexts()
  await page.keyboard.press('Escape')
  return names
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

describe('Several open houses', () => {
  it('each keeps its changes, its comparison and its year', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await choose(page, 'wall', 0)
    const mine = await value(page)
    await open(page, [study('une.xml'), study('deux.xml', { results: false })])
    expect(await focused(page)).toBe('headline')
    expect(await headline(page)).toBe('Cette étude ne contient pas de Bbio')
    expect(await housesOf(page)).toEqual(['L’exemple modifié', 'une.xml', 'deux.xml'])
    await page.locator('.houses summary').click()
    await page.locator('[data-key="house-1"]').click()
    await calculated(page)
    expect(await headline(page)).toMatch(/^Dans l’étude, le Bbio est de 72/)
    expect(await page.locator('#aside .imported').innerText()).toMatch(/une\.xml[\s\S]*72,0/)
    // One step, the changes are still there and nothing is calculated again.
    await page.getByRole('button', { name: 'Revenir à l’exemple modifié', exact: true }).click()
    expect(await value(page)).toBe(mine)
    expect(await page.locator('#verdict .changes li').count()).toBe(1)
    expect(await focused(page)).toBe('headline')
    // The same study is not opened twice.
    await open(page, study('une.xml'))
    expect(await housesOf(page)).toHaveLength(3)
    await page.locator('.houses summary').click()
    await page.getByRole('button', { name: 'Retirer une.xml' }).click()
    expect(await value(page)).toBe(mine)
    await page.getByRole('button', { name: 'Annuler', exact: true }).click()
    expect(await headline(page)).toMatch(/^Dans l’étude, le Bbio est de 72/)
    expect(errors).toEqual([])
    await close()
  })

  it('the menu opens over the picture and moves nothing', { timeout: 120000 }, async () => {
    for (const size of [[360, 740], ...widths])
      for (const language of ['fr', 'en']) {
        const { page, errors, close } = await visit(size, language)
        await command(page, { fr: 'Ouvrir', en: 'Open' }[language])
        await sound(page, 'open')
        await page.locator('#open-file').setInputFiles(study('une-etude-au-nom-vraiment-tres-long-pour-un-menu.xml'))
        await page.waitForFunction(() => !document.querySelector('#sheet').open)
        await calculated(page)
        const before = await top(page, '#image')
        await page.locator('.houses summary').click()
        expect(await top(page, '#image'), size + language).toBe(before)
        await sound(page, 'menu ' + size)
        await page.keyboard.press('Escape')
        expect(await page.evaluate(() => document.activeElement.dataset.key)).toBe('houses')
        await command(page, { fr: 'Enregistrer', en: 'Save' }[language])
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
              .flatMap(([b, y]) => (x.right > y.left + 1 && y.right > x.left + 1 ? [a + ' / ' + b] : []))
          )
        })
        expect(over).toEqual([])
        await close()
      }
    )

  it(
    'a file opened before a guess is answered leaves the house as it was, without the trial',
    { timeout: 180000 },
    async () => {
      const { page, errors, close } = await visit(widths[2])
      await choose(page, 'wall', 0)
      await page.locator('[data-key="keep"]').click()
      const mine = await value(page)
      await openRow(page, 'bay')
      await page.locator('[data-key="guessing"]').click()
      await page.getByRole('radio').last().click()
      await open(page, study('une.xml', { results: false }))
      expect(await headline(page)).toBe('Cette étude ne contient pas de Bbio')
      expect(await page.locator('.trial').count()).toBe(0)
      await page.locator('.houses summary').click()
      await page.locator('[data-key="house-0"]').click()
      await calculated(page)
      expect(await value(page)).toBe(mine)
      expect(await page.locator('#verdict .changes li').count()).toBe(1)
      expect(errors).toEqual([])
      await close()
    }
  )
})

describe('Opening', () => {
  it('a refusal names the file, changes nothing and leads to another choice', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    const before = await value(page)
    await command(page, 'Ouvrir')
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
    expect(await page.locator('.houses').count()).toBe(0)
    expect(errors).toEqual([])
    await close()
  })
  it('a file dropped on a sheet or on the margin opens', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await command(page, 'Glossaire')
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
      await page.locator('.houses summary b', { hasText: name }).waitFor()
    }
    expect(errors).toEqual([])
    await close()
  })
  it('asks which house of several, and opens nothing before the answer', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await command(page, 'Ouvrir')
    await page.locator('#open-file').setInputFiles(study('lot.xml', { buildings: [{}, {}] }))
    await page.getByRole('heading', { name: 'Quelle maison ouvrir ?' }).waitFor()
    await page.keyboard.press('Escape')
    expect(await page.locator('.houses').count()).toBe(0)
    await command(page, 'Ouvrir')
    await page.locator('#open-file').setInputFiles(study('lot.xml', { buildings: [{}, {}] }))
    await page.locator('.choices button').nth(1).click()
    await calculated(page)
    expect(await housesOf(page)).toEqual(['La maison d’exemple', 'lot.xml'])
    expect(errors).toEqual([])
    await close()
  })
})

describe('The visitor’s own weather', () => {
  it('is checked in the sheet, used, saved without its files and asked for again', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await command(page, 'Ouvrir')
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
    await command(page, 'Enregistrer')
    expect(await page.locator('.way').first().innerText()).toMatch(/Pas de lien/)
    const [file] = await Promise.all([page.waitForEvent('download'), command(page, 'Enregistrer le fichier')])
    const saved = { name: 'gardee.json', mimeType: 'application/json', buffer: await readFile(await file.path()) }
    await page.locator('dialog .close').click()
    for (const own of [true, false]) {
      await command(page, 'Ouvrir')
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
  it('opens an example study, and says that it has no results', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[0])
    await command(page, 'Ouvrir')
    await command(page, 'Essayer avec un exemple')
    await page.waitForFunction(() => !document.querySelector('#sheet').open)
    await calculated(page)
    expect(await page.locator('#verdict').innerText()).toMatch(/Exemple d’étude/)
    expect(errors).toEqual([])
    await close()
  })
})

describe('The visitor’s own house', () => {
  /** The questions, from the list of settings. */
  const describeIt = async (page, size) => {
    if (size[0] < 1181) await openSettings(page)
    await page.locator('[data-key="own"]').click()
    await calculated(page)
  }
  for (const size of widths)
    for (const language of ['fr', 'en'])
      it(`${size[0]} px, ${language}: is drawn and judged from its answers`, { timeout: 120000 }, async () => {
        const { page, errors, close } = await visit(size, language)
        await describeIt(page, size)
        const first = await value(page)
        await sound(page, 'the first questions')
        await page.locator('#own-storeys').selectOption('two')
        await page.locator('[data-key="more-shape"]').click()
        await page.locator('#own-corner').selectOption('front-right')
        await page.locator('#own-front').selectOption('45')
        await page.locator('[data-key="more-sides"]').click()
        await page.locator('#own-leftBeside').selectOption('joined')
        await page.locator('#own-backBeside').selectOption('trees')
        await calculated(page)
        expect(await value(page)).not.toBe(first)
        // The part that was opened stays open, and the ✕ of the first answer is still there.
        expect(await page.locator('details.more[open]').count()).toBe(2)
        expect(await page.locator('[data-key="forget-storeys"]').count()).toBe(1)
        // An L has two hips, a valley and two more slopes: at least two of its four planes face the viewer.
        expect(await page.locator('#image [data-id^="roof:"]').count()).toBeGreaterThanOrEqual(2)
        for (const key of ['inside', 'decided']) await page.locator(`[data-key="more-${key}"]`).click()
        await sound(page, 'every question')
        const wide = await page.evaluate(() => {
          const room = document.querySelector('#aside').getBoundingClientRect().right
          return [...document.querySelectorAll('.own :is(input, select, .assumed, .given)')]
            .filter(node => node.getBoundingClientRect().right > room - 8)
            .map(node => node.id || node.className)
        })
        expect(wide).toEqual([])
        expect(errors).toEqual([])
        await close()
      })
  it('says what is wrong with an answer, and takes back one that was given', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[3])
    await describeIt(page, widths[3])
    await page.locator('#own-width').fill('2')
    await page.locator('#own-width').press('Tab')
    expect(await page.locator('.own .bad').innerText()).toMatch(/De 5 à 20/)
    await page.locator('#own-width').fill('15')
    await page.locator('#own-width').press('Tab')
    await calculated(page)
    expect(await page.locator('.own .bad').count()).toBe(0)
    expect(await page.locator('.plan').textContent()).toMatch(/15 × 9 m/)
    await page.locator('[data-key="forget-width"]').click()
    await calculated(page)
    expect(await page.locator('#own-width').inputValue()).toBe('12')
    expect(errors).toEqual([])
    await close()
  })
  it('keeps a field that is being filled in while new figures arrive', { timeout: 120000 }, async () => {
    const { page, close } = await visit(widths[3])
    await describeIt(page, widths[3])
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
    await describeIt(page, widths[3])
    await page.locator('[data-key="more-inside"]').click()
    await page.locator('#own-rooms').selectOption('6')
    await page.locator('#own-wet').selectOption('shared')
    await calculated(page)
    expect(await page.locator('.own > .follows').innerText()).toMatch(/Ventilation\s:\ssimple flux à débit fixe/)
    await close()
  })
  it('stands beside the example, takes trials and is found again after a reload', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[3])
    await command(page, 'Ouvrir')
    await page.locator('dialog').getByRole('button', { name: 'Décrire ma maison' }).click()
    await calculated(page)
    await page.locator('#own-place').selectOption('67')
    await calculated(page)
    expect(await housesOf(page)).toEqual(['La maison d’exemple', 'Ma maison'])
    await page.locator('#aside .back').click()
    // One answer of its own: the place. The rest is counted as assumed.
    expect(await page.locator('[data-key="set-zone"]').innerText()).toBe('Bas-Rhin')
    expect(await page.locator('.ownHouse').innerText()).toMatch(/\d+ valeurs supposées/)
    await choose(page, 'wall', 0)
    const tried = await value(page)
    await page.waitForTimeout(600)
    await page.reload()
    await calculated(page)
    expect(await value(page)).toBe(tried)
    expect(await page.locator('[data-key="set-zone"]').innerText()).toBe('Bas-Rhin')
    expect(errors).toEqual([])
    await close()
  })
})

describe('A useful area of one’s own', () => {
  for (const size of [widths[0], widths[3]])
    it(
      size[0] + ' px: is typed, refused when out of range, and keeps the names apart',
      { timeout: 60000 },
      async () => {
        const { page, errors, close } = await visit(size)
        if (size[0] < 1181) await openSettings(page)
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
})

describe('A reload', () => {
  it(
    'forgets a guess that waits for its answer, and keeps a change that was calculated',
    { timeout: 120000 },
    async () => {
      const { page, errors, close } = await visit(widths[2])
      await choose(page, 'wall', 0)
      await page.locator('[data-key="keep"]').click()
      const mine = await value(page)
      const pick = async () => {
        await page.locator('[data-key="set-bay"]').click()
        if (!(await page.locator('[data-key="guessing"]').isChecked()))
          await page.locator('[data-key="guessing"]').click()
        await page.getByRole('radio').last().click()
      }
      await pick()
      await page.locator('.trial.ask').waitFor()
      await page.waitForTimeout(600)
      await page.reload()
      await calculated(page)
      expect(await value(page)).toBe(mine)
      expect(await page.locator('.trial').count()).toBe(0)
      expect(await page.locator('#verdict .changes li').count()).toBe(1)
      if (await page.locator('.back').count()) await page.locator('.back').click()
      await pick()
      await page.locator('[data-key="guess-1"]').click()
      await page.locator('.trial.done').waitFor({ timeout: 60000 })
      await calculated(page)
      const answered = await value(page)
      expect(answered).not.toBe(mine)
      await page.waitForTimeout(600)
      await page.reload()
      await calculated(page)
      expect(await value(page)).toBe(answered)
      expect(await page.locator('#verdict .changes li').count()).toBe(2)
      expect(errors).toEqual([])
      await close()
    }
  )

  it('finds the houses again in this tab, and only there', { timeout: 120000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await choose(page, 'wall', 0)
    const mine = await value(page)
    await open(page, study('une.xml'))
    const read = await value(page)
    await page.reload()
    await calculated(page)
    expect(await value(page)).toBe(read)
    expect(await page.locator('#toast').innerText()).toMatch(/retrouvées/)
    // The original file is not kept, what it said is.
    expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toMatch(/Entree_Projet/)
    expect(await page.locator('#aside .imported').innerText()).toMatch(/72,0/)
    await page.getByRole('button', { name: 'Revenir à l’exemple modifié', exact: true }).click()
    await calculated(page)
    expect(await value(page)).toBe(mine)
    expect(await page.locator('#verdict .changes li').count()).toBe(1)
    const other = await page.context().newPage()
    await other.goto(address)
    await calculated(other)
    expect(await other.locator('.houses').count()).toBe(0)
    await page.reload()
    await calculated(page)
    await page.getByRole('button', { name: 'Repartir de l’exemple', exact: true }).click()
    await calculated(page)
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
    expect(await page.locator('.houses').count()).toBe(0)
    expect(errors).toEqual([])
    await close()
  })
  it('the page works when the browser keeps nothing', { timeout: 60000 }, async () => {
    const { page, errors, close } = await visit(widths[2])
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError')
      }
    })
    await choose(page, 'wall', 0)
    await page.waitForTimeout(600)
    await page.reload()
    await calculated(page)
    expect(await page.locator('#toast').isVisible()).toBe(false)
    expect(errors).toEqual([])
    await close()
  })
  it('prefers what the tab held to its link, and another link adds a house', { timeout: 120000 }, async () => {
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
    expect(await housesOf(page)).toContain('La maison du lien')
    await page.evaluate(hash => (location.hash = hash), second)
    await page.locator('.houses summary b', { hasText: 'La maison du lien (2)' }).waitFor()
    await calculated(page)
    const names = await housesOf(page)
    await page.reload()
    await calculated(page)
    expect(await housesOf(page)).toEqual(names)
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
      await page.locator('#foot button').click()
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
    for (const zoom of zooms.fr) {
      await page.locator('#tab-bbio').click()
      await page.getByRole('button', { name: zoom, exact: true }).click()
      const chosen = await time()
      for (const figure of ['dh', 'cep', 'bbio']) {
        await page.locator('#tab-' + figure).click()
        expect(await time(), figure).toBe(chosen)
      }
    }
    // A winter hour stays on screen, and the page says that DH does not count it.
    expect(await time()).toMatch(/décembre|janvier|février/)
    await page.locator('#tab-dh').click()
    expect(await page.locator('.stageHead').innerText()).toMatch(/ne compte|hors|compte pas/)
    await close()
  })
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

/** Every word of the pictures: its size on the screen, and those that stand on one another or are cut. */
const words = page =>
  page.evaluate(() => {
    const sizes = new Set(),
      faults = []
    for (const svg of document.querySelectorAll('#image .frame > svg, #image .half > svg')) {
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
          // The widest watts of the network of Bbio are those of the hour that needs most cooling.
          if (figure === 'bbio' && zoom === zooms[language][4]) await page.locator('.peaks .chip').nth(1).click()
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
          bottom: document.querySelector('#image .frame > :first-child').getBoundingClientRect().bottom,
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
            links: document.querySelectorAll('#top nav .link').length,
            nav: box('#top nav').left,
            end: box('#top nav').right
          }
        })
        expect(links).toBe(3)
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
        if (size[0] < 1181) await page.locator('#foot button').click()
        await openRow(page, 'water')
        const gas = page.locator('[data-key="watergas"]')
        expect(await gas.getAttribute('aria-disabled')).toBe('true')
        expect(await gas.innerText()).toContain('ne connaît pas cette paire')
        await gas.click({ force: true })
        expect(await page.locator('.option[aria-checked="true"]').getAttribute('data-key')).toBe('watersame')
        await page.locator('button.back').click()
        await openRow(page, 'heat')
        const radios = page.getByRole('radio')
        expect(await radios.count()).toBe(7)
        const air = page.locator('[data-key="heatair"]')
        expect(await air.innerText()).toContain('L’eau chaude suit')
        // The arrows walk through the choices without starting a year; Enter takes one.
        await radios.first().focus()
        for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown')
        expect(await page.evaluate(() => document.activeElement.dataset.key)).toBe('heatair')
        expect(await radios.first().getAttribute('aria-checked')).toBe('true')
        await page.keyboard.press('Enter')
        await calculated(page)
        expect(await air.getAttribute('aria-checked')).toBe('true')
        await page.locator('button.back').click()
        expect(await page.locator('[data-key="set-water"]').textContent()).toContain('thermodynamique')
        await close()
      }
    )
})

describe('One choice changes one thing', () => {
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: the type of house, the equipment and the shutters`, { timeout: 120000 }, async () => {
      const { page, errors, close } = await visit(size),
        phone = size[0] < 1181
      // Every setting with its value, but for the one that is changed.
      const settings = async but => {
        if (phone) await openSettings(page)
        const rows = await page
          .locator('.lever, .context .chip')
          .evaluateAll(list =>
            list.map(n => [n.dataset.key, n.querySelector('.leverNow')?.textContent ?? n.textContent]).sort()
          )
        if (phone) await page.locator('#aside > .close').click()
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
      // Only the rectangle has a useful area and a side to choose.
      const values = async () => (await settings('example')).filter(([key]) => !/width|open|size|turn/.test(key))
      const kept = await values()
      if (phone) await openSettings(page)
      await page.locator('[data-key="set-example"]').click()
      expect(await page.locator('.house.choose > p').first().innerText()).toContain('Le reste ne change pas')
      await page.locator('[data-key="exampleattic"]').click()
      await calculated(page)
      await page.locator('.back').click()
      if (phone) await page.locator('#aside > .close').click()
      expect(await values()).toEqual(kept)
      await sound(page, 'an attic house')
      expect(errors).toEqual([])
      await close()
    })
  it('the types of house come with their figures', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    await page.locator('[data-key="set-example"]').click()
    expect(await page.locator('.option .cell').count()).toBe(15)
    // A shell has a Bbio and nothing else.
    expect((await page.locator('.option .cell').allInnerTexts()).filter(text => text === '–')).toHaveLength(2)
    await close()
  })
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
      await choose(page, 'shutters', 1)
      await page.locator('button.back').click()
      await choose(page, 'heat', 6)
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

describe('A change on trial', () => {
  const values = page => page.locator('.tabValue b').allInnerTexts()
  for (const size of [widths[0], widths[2], widths[3]])
    it(
      `${size[0]} px: asks, answers and gives the house back, with the picture in its place`,
      { timeout: 120000 },
      async () => {
        const { page, errors, close } = await visit(size),
          phone = size[0] < 1181
        await pickSetting(page, phone, 'inertia', 4)
        const own = await values(page)
        if (phone) await openSettings(page)
        await page.locator('[data-key="set-bay"]').click()
        const frame = await top(page, '#image .frame'),
          still = async where => {
            expect(await top(page, '#image .frame'), where).toBe(frame)
            // The picture is whole over the answer.
            if (phone)
              expect(
                await page.evaluate(
                  () =>
                    Math.max(
                      ...[...document.querySelectorAll('#image .frame svg')].map(
                        svg => svg.getBoundingClientRect().bottom
                      )
                    ) - document.querySelector('#aside').getBoundingClientRect().top
                ),
                where
              ).toBeLessThanOrEqual(0)
            await sound(page, where)
          }
        await page.locator('[data-key="guessing"]').click()
        const open = await page.locator('.option:not([aria-checked="true"]) .cell').allInnerTexts()
        expect(new Set(open)).toEqual(new Set(['?']))
        await page.getByRole('radio').last().click()
        await page.locator('.trial.ask').waitFor()
        expect(await values(page)).toEqual(own)
        await still('asked')
        await page.locator('[data-key="guess1"]').click()
        await still('running')
        await page.locator('.trial.done').waitFor({ timeout: 60000 })
        await calculated(page)
        expect(await page.locator('.trial').innerText()).toContain('le chauffage en moins l’emporte')
        expect(await page.locator('.trial .said').innerText()).toBe('Vous pensiez qu’il monterait.')
        expect(await page.locator('#said').textContent()).toMatch(/^Le Bbio .+→/)
        await still('answered')
        await page.locator('[data-key="giveback"]').click()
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
      for (const width of [360, 390, 1024, 1181, 1280, 1440]) {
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
                name = tab.querySelector('small').getBoundingClientRect()
              return (
                parts[0].left < box.left + 4 ||
                parts[1].right > box.right - 4 ||
                parts[0].right > parts[1].left + 1 ||
                (name.right > parts[0].left && name.bottom > parts[0].top + 4 && name.top < parts[0].bottom - 4)
              )
            }).length,
          language === 'fr' ? ['1 250', '1 346'] : ['1,250', '1,346']
        )
        expect(out, width + ' px').toBe(0)
      }
      await close()
    })
  it('shows its difference beside every loss on a phone', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[0])
    await pickSetting(page, true, 'wall', 0)
    for (const part of ['Air', 'Murs', 'Sol']) {
      const label = page.locator('#image .name', { has: page.getByText(part, { exact: true }) })
      // Once in winter, once in summer.
      expect(await label.locator('.change').count(), part).toBe(2)
    }
    await close()
  })
  it('leaves what was changed whole beside a long headline', { timeout: 60000 }, async () => {
    for (const size of [[1181, 800], ...desktop]) {
      const { page, close } = await visit(size)
      await choose(page, 'future', 1)
      await page.locator('.back').click()
      const cut = await page.evaluate(() => {
        const line = document.querySelector('.verdictLine').getBoundingClientRect()
        return [...document.querySelectorAll('.verdictLine h1, .changes li, .changes li button')].filter(node => {
          const { left, right, top, bottom } = node.getBoundingClientRect(),
            list = node.closest('.changes ul')?.getBoundingClientRect() ?? line
          return left < list.left - 1 || right > list.right + 1 || top < line.top - 4 || bottom > line.bottom + 4
        }).length
      })
      expect(cut, size[0] + ' px').toBe(0)
      await close()
    }
  })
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
    expect(await page.locator('.stageHead p').innerText()).toMatch(/^Du 13 mars au 3 juin d’une année type/)
    expect(await page.locator('#numbers').innerText()).toMatch(/Du 13 mars au 3 juin, la maison fait/)
    expect(await page.locator('.sum > p').innerText()).toContain('Sur l’année entière')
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
    expect(Math.abs((await top(page, '.canvas')) - place)).toBeLessThanOrEqual(2)
    await close()
  })
  it('goes over the end of the year, and a link brings the days back', { timeout: 90000 }, async () => {
    const { page, close } = await visit(widths[2])
    await page.getByRole('button', { name: 'Une saison', exact: true }).click()
    await pull(page, 'start', 273, 318)
    await becomes(page, 'Du 15 novembre au 30 avril')
    await pull(page, 'end', 120, 17)
    await becomes(page, 'Du 15 novembre au 17 janvier')
    const need = await page.locator('.stageHead p').innerText()
    for (const figure of ['dh', 'cep']) {
      await page.locator('#tab-' + figure).click()
      expect(await shown(page)).toBe('Du 15 novembre au 17 janvier')
      await sound(page, figure)
    }
    await page.locator('#tab-bbio').click()
    const link = await copiedLink(page)
    await close()
    const { page: again, close: end } = await visit(widths[2], 'fr', 'reduce', link)
    await becomes(again, 'Du 15 novembre au 17 janvier')
    expect(await again.locator('.stageHead p').innerText()).toBe(need)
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
    await page.touchscreen.tap(...(await spot(page, 220)))
    await becomes(page, /^Du \d+ .*août/)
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
    const middle = await spot(page, 220)
    await swipe(middle, (await spot(page, 20))[0])
    await becomes(page, /janvier/)
    // An edge, from the end of July to the 10th of September.
    await page.getByRole('button', { name: 'Un mois', exact: true }).click()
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
        await page.getByRole('button', { name: zoom, exact: true }).click()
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
        [x, y] = picture
          .querySelector('.stream[data-part="sun"] path')
          .getAttribute('d')
          .match(/L([\d.]+) ([\d.]+)C.+ ([\d.]+) ([\d.]+)Z$/)
          .slice(3),
        [, x0, y0] = /M([\d.]+) ([\d.]+)/.exec(
          picture.querySelector('.stream[data-part="sun"] path').getAttribute('d')
        ),
        words = picture.querySelector('.name[data-part="sun"] .val').firstChild.textContent
      return { thick: Math.hypot(x - x0, y - y0), kwh: Number(words.replace(/\D/g, '')) }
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
      expect(await page.locator('.sum > p').innerText()).toContain('Sur l’année entière')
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
    expect(await page.locator('.flowLead').innerText()).toMatch(/Mai, entre les deux, ajoute \d+ kWh de froid/)
    await close()
  })
  it('points at the same part in both seasons, and turns the house in both', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    await page.locator('.winter .stream[data-part="sun"]').hover()
    expect(await page.locator('.summer .stream[data-part="sun"]').getAttribute('class')).toContain('on')
    const roof = () =>
        page.locator('.house3d [data-id="roof"] path').evaluateAll(nodes => nodes.map(node => node.getAttribute('d'))),
      before = await roof()
    await page.locator('.winter .house3d').press('ArrowRight')
    const after = await roof()
    expect(after).not.toEqual(before)
    expect(after.slice(0, after.length / 2)).toEqual(after.slice(after.length / 2))
    // An outline of 2 px would be 2 m wide on a drawing that measures in metres.
    expect(await page.locator('.winter .house3d').evaluate(node => getComputedStyle(node).outlineStyle)).toBe('none')
    expect(await page.locator('.winter .flow').evaluate(node => getComputedStyle(node).outlineStyle)).toBe('solid')
    await close()
  })
  it('keeps what the drawing says of itself off its words', { timeout: 60000 }, async () => {
    for (const size of [[1181, 800], ...desktop])
      for (const language of ['fr', 'en']) {
        const { page, close } = await visit(size, language)
        for (const period of zooms[language].slice(0, 3)) {
          await page.getByRole('button', { name: period, exact: true }).click()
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
  it('fills the gable above an unheated attic', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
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

describe('The opened house', () => {
  const opened = '?maison=ouverte'
  /** Every flow with a name, its arrow, and the part of the drawing on which it starts or ends. */
  const flows = page =>
    page.evaluate(() =>
      [...document.querySelectorAll('.half')].map(half => {
        const box = node => node.getBoundingClientRect().toJSON(),
          parts = prefix => [...half.querySelectorAll(`.house3d [data-id^="${prefix}"]`)].map(box),
          touches = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom,
          on = { sun: 'window', windows: 'window', walls: 'wall', roof: 'roof', floor: 'floor' }
        return Object.fromEntries(
          [...half.querySelectorAll('.name')].map(name => {
            const id = name.dataset.part,
              arrows = [...half.querySelectorAll(`.stream[data-part="${id}"] > path`)].map(box)
            return [
              id,
              {
                kwh: Number(name.querySelector('.val').firstChild.textContent.replace(/\D/g, '')),
                attached: !on[id] || arrows.some(a => parts(on[id]).some(b => touches(a, b)))
              }
            ]
          })
        )
      })
    )
  const everyFlow = ['air', 'bridges', 'floor', 'internal', 'roof', 'sun', 'walls', 'windows']
  /** Every flow is drawn on its own part, and every word can be read. */
  async function whole(page, where) {
    for (const season of await flows(page)) {
      expect(Object.keys(season), where).toEqual(expect.arrayContaining(everyFlow))
      expect(
        Object.keys(season).filter(id => !season[id].attached),
        where
      ).toEqual([])
    }
    expect((await words(page)).faults, where).toEqual([])
    await sound(page, where)
  }

  it('is shown on request alone', { timeout: 60000 }, async () => {
    for (const [link, count] of [
      ['', 0],
      [opened, 2]
    ]) {
      const { page, close } = await visit(widths[2], 'fr', 'reduce', link)
      expect(await page.locator('.opened').count()).toBe(count)
      await close()
    }
  })
  for (const size of widths)
    for (const language of ['fr', 'en'])
      it(`${size[0]} px, ${language}: every flow stands on its part`, { timeout: 120000 }, async () => {
        const { page, errors, close } = await visit(size, language, 'reduce', opened)
        await whole(page, 'at opening')
        // Once around, 15 degrees at a time.
        for (let turn = 1; turn <= 24; turn++) {
          await page.locator('.winter .house3d').press('ArrowRight')
          await whole(page, `turned ${turn} times`)
        }
        expect(errors).toEqual([])
        await close()
      })
  it('takes every example house, and one with an L, two levels and a neighbour', { timeout: 180000 }, async () => {
    const { page, errors, close } = await visit(widths[2], 'fr', 'reduce', opened),
      height = () => page.locator('.halves').evaluate(node => node.offsetHeight),
      before = await height()
    for (const house of [0, 2, 3, 4]) {
      await choose(page, 'example', house)
      await whole(page, 'house ' + house)
      expect(await height()).toBe(before)
      // The way back to the list.
      if (await page.locator('button.back').count()) await page.locator('button.back').click()
    }
    await page.locator('[data-key="own"]').click()
    await calculated(page)
    await page.locator('[data-key="more-shape"]').click()
    await page.locator('[data-key="more-sides"]').click()
    for (const [answer, value] of [
      ['storeys', 'slopes'],
      ['storeys', 'two'],
      ['corner', 'front-right'],
      ['front', '45'],
      ['leftBeside', 'joined'],
      ['roof', 'flat']
    ]) {
      await page.locator('#own-' + answer).selectOption(value)
      await calculated(page)
      await whole(page, answer + ' ' + value)
    }
    expect(errors).toEqual([])
    await close()
  })
  it('draws both seasons on one scale, and gives what a change moves', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[3], 'fr', 'reduce', opened),
      /** How thick the sun is where it crosses the room, for each kWh. */
      thick = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('.half')].map(half => {
            const points = half
                .querySelector('.stream[data-part="sun"] .inRoom')
                .getAttribute('d')
                .match(/-?[\d.]+ -?[\d.]+/g)
                .map(pair => pair.split(' ').map(Number)),
              kwh = half.querySelector('.name[data-part="sun"] .val').firstChild.textContent.replace(/\D/g, '')
            return Math.hypot(points[0][0] - points[3][0], points[0][1] - points[3][1]) / Number(kwh)
          })
        ),
      [winter, summer] = await thick()
    expect(Math.abs(summer / winter - 1)).toBeLessThan(0.02)
    await choose(page, 'bay', 3)
    expect(await page.locator('.winter .name[data-part="sun"] .change').textContent()).toMatch(/^\+/)
    const [later, warm] = await thick()
    expect(Math.abs(warm / later - 1)).toBeLessThan(0.02)
    await close()
  })
  it('says of a study without a plan that its house is a sketch', { timeout: 60000 }, async () => {
    for (const size of [widths[0], widths[2]]) {
      const { page, errors, close } = await visit(size, 'fr', 'reduce', opened)
      await command(page, 'Ouvrir')
      await command(page, 'Essayer avec un exemple')
      await page.waitForFunction(() => !document.querySelector('#sheet').open)
      await calculated(page)
      expect(await page.locator('.opened.sketch').count()).toBe(2)
      expect(await page.locator('.opened .note').first().textContent()).toContain('Schéma')
      expect((await words(page)).faults).toEqual([])
      expect(errors).toEqual([])
      await close()
    }
  })
  it('lights a part in both seasons, and opens its setting', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2], 'fr', 'reduce', opened)
    await page.locator('.winter .name[data-part="roof"]').hover()
    expect(await page.locator('.summer .stream[data-part="roof"]').getAttribute('class')).toContain('on')
    expect(await page.locator('.summer .house3d .roof').first().getAttribute('class')).toContain('on')
    await page.locator('.winter .house3d .roof').first().focus()
    await page.keyboard.press('Enter')
    expect(await page.getByRole('radio').count()).toBeGreaterThan(1)
    await close()
  })
  for (const size of [widths[0], widths[2]])
    it(`${size[0]} px: grows with the year, in sight of it`, { timeout: 60000 }, async () => {
      const { page, errors, close } = await visit(size, 'fr', 'no-preference', opened),
        kwh = async () => (await flows(page))[0].air.kwh,
        whole = await kwh()
      await page.locator('#replay').click()
      await page.waitForFunction(() => /^Du 1er janvier au \d+/.test(document.querySelector('h1').textContent))
      await page.waitForTimeout(900)
      const early = await kwh(),
        { bottom, top } = await page.evaluate(() => ({
          bottom: document.querySelector('.halves').getBoundingClientRect().bottom,
          top: document.querySelector('.canvas').getBoundingClientRect().top
        }))
      expect(early).toBeGreaterThan(0)
      expect(early).toBeLessThan(whole / 2)
      expect(bottom).toBeLessThanOrEqual(top)
      await page.locator('#replay').click()
      await page.waitForFunction(() => !document.body.classList.contains('replaying'))
      await page.waitForTimeout(900)
      expect(await kwh()).toBe(whole)
      expect(errors).toEqual([])
      await close()
    })
})

describe('The year adding up', () => {
  for (const size of [widths[0], widths[2]])
    it(
      `${size[0]} px: gives the dates covered, draws nothing for zero and keeps the picture with the year`,
      { timeout: 60000 },
      async () => {
        const { page, errors, close } = await visit(size, 'fr', 'no-preference'),
          line = await page.locator('h1').innerText()
        await page.locator('#replay').click()
        await page.waitForFunction(() => /^Du 1er janvier au \d+/.test(document.querySelector('h1').textContent))
        const cold = await page
          .locator('.sumParts [data-tone="cooling"]')
          .evaluate(node => node.getBoundingClientRect().width)
        expect(cold).toBe(0)
        expect(await page.locator('.sum > p').innerText()).toMatch(/^Du 1er janvier au .+ sur 71,7/)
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
      if (size[0] < 1181) await page.locator('#foot button').click()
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
    expect(await page.locator('.house').innerText()).toContain(
      'vous pouvez la placer sous un climat plus chaud'.slice(5)
    )
    await page.locator('[data-key="set-future"]').click()
    expect(await page.locator('.choose .option').count()).toBeGreaterThan(2)
    expect(errors).toEqual([])
    await close()
  })
  it('names no input of the library in the origin and limits', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[2])
    await page.locator('.official .link').click()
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
        for (const zoom of zooms[language].slice(1)) {
          await page.getByRole('button', { name: zoom, exact: true }).click()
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
      // The words inside a sentence are left out: a line of text is lower than a finger.
      return [
        ...document.querySelectorAll('#top button, #verdict button, #verdict summary, #stage button, #foot button')
      ]
        .filter(node => node.offsetWidth && !node.matches('.term, .skip, .brand *, .readings *') && !tall(node))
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
    await page.locator('#foot button').click()
    expect(await reached()).toBe(0)
    await page.locator('#aside .close').click()
    expect(await reached()).toBe(1)
    await close()
  })
  it('and every button of the settings as well', { timeout: 60000 }, async () => {
    const { page, close } = await visit(widths[0])
    const low = () =>
      page
        .locator('#aside :is(button, summary, .guessing)')
        .evaluateAll(nodes =>
          nodes
            .filter(node => node.offsetWidth && node.offsetHeight < 43.5)
            .map(node => node.className + ' ' + node.textContent)
        )
    await page.locator('#foot button').click()
    expect(await low()).toEqual([])
    await choose(page, 'wall', 0)
    expect(await low()).toEqual([])
    await page.locator('.back').click()
    expect(await low()).toEqual([])
    await close()
  })
})

/** Opens the settings of a phone. With a change on trial its button leads to the answer, which leads on to them. */
async function openSettings(page) {
  await page.locator('#foot button').click()
  if (await page.locator('#aside .back').count()) await page.locator('#aside .back').click()
}
/** A setting chosen beside the picture, or in the sheet of a phone. */
async function pickSetting(page, phone, setting, choice) {
  if (phone) await openSettings(page)
  await choose(page, setting, choice)
  await page.locator('.back').click()
  if (phone) await page.locator('#aside > .close').click()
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
  it(
    'is the only way to change the house, in the order of what each setting can still gain',
    { timeout: 60000 },
    async () => {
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
    }
  )
  it('keeps its order under a pointer while values arrive, and offers the new one', { timeout: 180000 }, async () => {
    const { page, close } = await visit([1440, 900])
    await page.locator('#tab-bbio').click()
    const first = await order(page)
    await choose(page, 'wall', 0)
    await page.locator('[data-key="keep"]').click()
    await page.locator('.leverHead').hover()
    // What is known stays readable while the rest is calculated.
    expect(await page.locator('.lever').count()).toBe(first.length)
    const early = await order(page)
    await complete(page)
    expect(await order(page)).toEqual(early)
    await page.locator('[data-key="reorder"]').click()
    expect(await order(page)).not.toEqual(early)
    expect(await page.locator('[data-key="reorder"]').count()).toBe(0)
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
