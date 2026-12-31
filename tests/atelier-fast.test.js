// The fast calculation in the Atelier: figures alone, beside the choices of a setting and in the range. The library stays the
// reference: a choice ends with its figure, and it does what the fast calculation refuses. The worker is that of the page.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { gainWords } from '../examples/studio/answer-gain.ts'
import { ceilingsKey } from '../examples/studio/ceilings-key.ts'
import { effectOf, lackingProbes } from '../examples/studio/effects.ts'
import { digits, mains } from '../examples/studio/figures.ts'
import { fixed } from '../examples/studio/i18n.ts'
import { declare, describedInputs } from '../examples/studio/model.ts'
import { possible, signature } from '../examples/studio/options.ts'
import { rangeOf, rangeProbes } from '../examples/studio/own-range.ts'
import { keepQuick } from '../examples/studio/quick.ts'
import {
  chosenFigures,
  comesSoon,
  dismiss,
  figuresFor,
  remember,
  shownFigures,
  want
} from '../examples/studio/results.ts'
import { request } from '../examples/studio/worker.ts'
import { packYears } from '../examples/weather/pack.js'

const files = {},
  engine = gzipSync(readFileSync(new URL('../fast/thbce.wasm', import.meta.url))).toString('base64'),
  weather = JSON.stringify({ 'H2b.now': packYears('H2b') }),
  /** Another house for each test: what is known of one stays. */
  home = width => describedInputs({ width })
let answer,
  orders,
  /** Years wait for this before they are calculated. */
  held,
  /** A figure that the fast calculation refuses, whatever the house. It knows every choice of the page itself. */
  unknown,
  /** What a worker still has to do: one thing at a time, as on a phone. */
  waiting = Promise.resolve()
beforeAll(async () => {
  vi.stubGlobal('self', { postMessage: message => answer(message) })
  await import('../examples/studio-worker.ts')
})
const page = packed => {
  vi.stubGlobal('document', {
    documentElement: {},
    getElementById: id => ({ textContent: { 'weather-H2b-now': weather, 'fast-engine': packed }[id] ?? '""' })
  })
}
beforeEach(() => {
  orders = []
  held = unknown = undefined
  page(engine)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('navigator', { hardwareConcurrency: 4 })
  vi.stubGlobal(
    'Worker',
    class {
      postMessage(data) {
        orders.push(data)
        waiting = waiting.then(async () => {
          await held
          if (this.gone) return
          let said
          answer = message => (said = message)
          await globalThis.self.onmessage({ data })
          if (said.type === 'quick') said.found?.forEach(quick => delete quick[unknown])
          this.onmessage({ data: said })
        })
      }
      terminate() {
        this.gone = true
      }
    }
  )
})
afterEach(dismiss)
/** Asks until `enough`: that the library has given everything. Calls `seen` after every answer. */
function all(
  probes,
  seen = () => {},
  enough = () => probes.every(({ inputs, fig }) => chosenFigures(inputs, files, fig))
) {
  return new Promise(resolve =>
    want(probes, {
      request,
      busy: () => false,
      changed() {
        seen()
        if (enough()) resolve()
      }
    })
  )
}
const asked = (type, fig) => orders.filter(order => order.type === type && (!fig || order.fig === fig))
const shown = (inputs, fig) => {
  const value = figuresFor(inputs, files, fig)?.values[fig]
  return value === undefined ? undefined : fixed(value, digits[fig])
}

describe('The fast calculation beside the library', () => {
  it('gives every choice of the walls at once, and each ends with the figure that one gets by choosing it', async () => {
    const inputs = home(11.3),
      houses = possible('wall', inputs).map(({ patch }) => ({ ...inputs, ...patch })),
      list = houses.flatMap(house => mains.map(fig => ({ inputs: house, files, fig }))),
      texts = list.map(() => new Set()),
      first = []
    await all([...list.map(probe => ({ ...probe, quick: true })), ...list], () =>
      list.forEach(({ inputs: house, fig }, i) => {
        const text = shown(house, fig),
          value = figuresFor(house, files, fig)?.values[fig]
        if (text) texts[i].add(text)
        first[i] ??= value
      })
    )
    // Four houses in one order, before the first year of the library.
    expect(orders[0].type).toBe('quick')
    expect(asked('quick').flatMap(({ list: some }) => some)).toHaveLength(houses.length)
    list.forEach(({ inputs: house, fig }, i) => {
      const { values, limits } = chosenFigures(house, files, fig)
      expect(figuresFor(house, files, fig).values[fig]).toBe(values[fig])
      expect(limits[fig]).toBeGreaterThan(0)
      // The two agree, and where the last digit is another it is corrected once.
      expect(Math.abs(first[i] - values[fig]), fig).toBeLessThan({ bbio: 0.1, dh: 4, cep: 0.2 }[fig])
      expect(texts[i].size).toBeLessThanOrEqual(2)
    })
  }, 120000)

  it('shows the Bbio of the house beside a choice that does not move it', async () => {
    const inputs = home(11.5),
      others = ['floor', 'gas'].map(heat => ({ ...inputs, heat })),
      own = { inputs, files, fig: 'bbio' }
    await all(
      [{ ...own, quick: 'beside' }, ...others.map(house => ({ ...own, inputs: house, quick: true })), own],
      () => {},
      () => Boolean(chosenFigures(inputs, files, 'bbio') && figuresFor(others[1], files, 'bbio'))
    )
    for (const house of others) {
      expect(chosenFigures(house, files, 'bbio')).toBeUndefined()
      expect(figuresFor(house, files, 'bbio').values.bbio).toBe(chosenFigures(inputs, files, 'bbio').values.bbio)
    }
    expect(asked('probe')).toHaveLength(1)
  }, 60000)

  it('leaves the figures that it refuses to the library, and keeps the others', async () => {
    unknown = 'dh'
    const inputs = home(11.7),
      probes = ['bbio', 'dh'].map(fig => ({ inputs, files, fig, quick: true })),
      soon = [comesSoon(probes, { inputs, files }, 'dh')]
    await all(
      probes,
      () => soon.push(comesSoon(probes, { inputs, files }, 'dh')),
      () => Boolean(figuresFor(inputs, files, 'dh'))
    )
    expect(asked('probe').map(({ fig }) => fig)).toEqual(['dh'])
    expect(chosenFigures(inputs, files, 'bbio')).toBeUndefined()
    expect(figuresFor(inputs, files, 'bbio').values.bbio).toBeGreaterThan(20)
    expect(figuresFor(inputs, files, 'dh')).toBe(chosenFigures(inputs, files, 'dh'))
    // The page counts the years again once it knows that they are those of the library.
    expect(soon.slice(0, 2)).toEqual([true, false])
  }, 60000)

  it('finds the ceilings of a house once for all settings that leave them alone', () => {
    const inputs = home(12),
      key = patch => ceilingsKey(declare({ ...inputs, ...patch }))
    for (const setting of ['wall', 'glass', 'heat', 'vent', 'shutters', 'inertia', 'fans', 'solar'])
      for (const { patch } of possible(setting, inputs)) expect(key(patch), setting).toBe(key({}))
    expect(key({ zone: 'H3' })).not.toBe(key({}))
    expect(key({ cooling: true })).not.toBe(key({}))
    expect(ceilingsKey(declare(home(12.5)))).not.toBe(key({}))
  })

  it('says of no choice that it moves DH where the fast calculation cannot tell', () => {
    const inputs = home(14),
      dh = value => ({ values: { dh: value }, limits: { dh: 1250 }, over: { dh: false } }),
      houses = possible('wall', inputs).map(({ patch }) => ({ ...inputs, ...patch })),
      effect = () => effectOf('wall', 'dh', { inputs, files }),
      others = houses.filter(house => signature(house, files) !== signature(inputs, files))
    remember(inputs, dh(700), files, 'dh')
    keepQuick(signature(inputs, files), { dh: dh(700.4) })
    others.forEach((house, i) => keepQuick(signature(house, files), { dh: dh(i ? 702.9 : 697.2) }))
    expect(effect()).toMatchObject({ whole: true, gain: 0, loss: 0 })
    // The library can tell.
    for (const [i, house] of others.entries()) remember(house, dh(i ? 702 : 698), files, 'dh')
    expect(effect().gain * 1250).toBeCloseTo(2)
    expect(effect().loss * 1250).toBeCloseTo(2)
    // A larger step needs no library.
    const wide = home(14.1)
    remember(wide, dh(700), files, 'dh')
    for (const { patch } of possible('wall', wide)) {
      const name = signature({ ...wide, ...patch }, files)
      keepQuick(name, { dh: dh(name === signature(wide, files) ? 700 : 690) })
    }
    expect(effectOf('wall', 'dh', { inputs: wide, files }).gain * 1250).toBeCloseTo(10)
  })

  const only = (fig, value, limit) => ({
    values: { [fig]: value },
    limits: { [fig]: limit },
    over: { [fig]: value > limit }
  })
  it('shows no DH beside a choice before the library has it, and Bbio at once', () => {
    const inputs = home(14.2),
      [light, heavy, same] = [{ inertia: 1 }, { inertia: 5 }, { solar: true }].map(patch => ({ ...inputs, ...patch })),
      beside = (house, fig) => shownFigures(house, files, fig)?.values[fig]
    remember(inputs, only('dh', 700, 1250), files, 'dh')
    for (const [house, dh] of [
      [inputs, 700.4],
      [light, 900],
      [heavy, 185.5],
      [same, 700.4]
    ])
      keepQuick(signature(house, files), { bbio: only('bbio', 60, 72), dh: only('dh', dh, 1250) })
    expect([light, heavy].map(house => beside(house, 'dh'))).toEqual([undefined, undefined])
    expect(figuresFor(heavy, files, 'dh').values.dh).toBe(185.5)
    expect(beside(heavy, 'bbio')).toBe(60)
    // Panels do not touch the summer: the library has this DH already, for the house itself.
    expect(beside(same, 'dh')).toBe(700)
    remember(heavy, only('dh', 173.5, 1250), files, 'dh')
    expect(beside(heavy, 'dh')).toBe(173.5)
  })

  it('keeps a range as it appeared, with the house on screen in it', () => {
    const inputs = home(14.3),
      here = { inputs, files },
      quick = (probes, dh) =>
        probes.forEach((probe, i) => keepQuick(signature(probe.inputs, files), { dh: only('dh', dh + i, 1250) }))
    keepQuick(signature(inputs, files), { dh: only('dh', 640, 1250) })
    quick(lackingProbes(here, 'dh'), 600)
    const ends = rangeProbes(here, 'dh').filter(probe => !figuresFor(probe.inputs, files, 'dh'))
    quick(ends, 610)
    // The house itself is on screen with the figure of the library, so the range waits for it.
    expect(rangeOf(here, 'dh')).toBeUndefined()
    remember(inputs, only('dh', 900, 1250), files, 'dh')
    const range = rangeOf(here, 'dh')
    expect(range).toMatchObject({ low: 600, high: 900, fast: true })
    for (const probe of [...lackingProbes(here, 'dh'), ...ends])
      remember(probe.inputs, only('dh', 1000, 1250), files, 'dh')
    for (const { patch } of possible('wall', inputs))
      if (Object.keys(patch).length) remember({ ...inputs, ...patch }, only('dh', 300, 1250), files, 'dh')
    expect(rangeOf(here, 'dh')).toEqual(range)
  })

  it('says of no answer that it narrows the range of DH where the fast calculation cannot tell', () => {
    const said = (fig, after, fast) => gainWords(fig, { low: 683, high: 743, fast }, { ...after, fast }),
      near = { low: 685, high: 741 }
    expect(said('dh', near, true)).toMatch(/^Avec votre réponse, DH\s:\sde\s685\sà\s741/)
    expect(said('dh', near, false)).toMatch(/resserre la fourchette/)
    expect(said('dh', { low: 689, high: 697 }, true)).toMatch(/resserre la fourchette/)
    expect(said('cep', near, true)).toMatch(/resserre la fourchette/)
  })

  it('loses no year when one takes more than a minute, as on a computer that slept', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let wake
    held = new Promise(resolve => (wake = resolve))
    const probes = [13, 13.1, 13.2, 13.3].map(width => ({ inputs: home(width), files, fig: 'bbio' })),
      found = all(probes)
    try {
      await vi.waitFor(() => expect(asked('probe').length).toBeGreaterThan(0))
      vi.advanceTimersByTime(120_000)
    } finally {
      vi.useRealTimers()
    }
    wake()
    await found
    expect(asked('probe')).toHaveLength(probes.length)
  }, 30000)

  // The last one: from here on this file knows no fast calculation.
  it('gives way to the library where WebAssembly is not allowed', async () => {
    vi.stubGlobal('WebAssembly', {
      instantiate: () => Promise.reject(new Error('refused by the policy of this page'))
    })
    vi.resetModules()
    await import('../examples/studio-worker.ts')
    const inputs = home(11.9),
      probes = ['bbio', 'dh'].map(fig => ({ inputs, files, fig, quick: true }))
    await all(probes)
    expect(asked('quick')).toHaveLength(1)
    expect(asked('probe').map(({ fig }) => fig)).toEqual(['bbio', 'dh'])
    expect(comesSoon([{ ...probes[0], inputs: home(12.1) }], { inputs, files }, 'bbio')).toBe(false)
  }, 60000)
})
