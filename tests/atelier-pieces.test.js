/* global fetch, Response */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The parts of the page come from the page itself or from a file beside it: examples/studio/pieces.ts.
let pieces
const listed = { 'weather-H3-now': { at: 'weather-H3-now.abc.json', integrity: 'sha256-x' } },
  what = () => 'la météo de ce lieu'
const page = texts =>
  vi.stubGlobal('document', { getElementById: id => (texts[id] === undefined ? null : { textContent: texts[id] }) })
beforeEach(async () => {
  vi.resetModules()
  pieces = await import('../examples/studio/pieces.ts')
})
afterEach(() => vi.unstubAllGlobals())

describe('A part of the page', () => {
  it('is read from the page that carries it, without a request', async () => {
    page({ 'weather-H3-now': 'here' })
    vi.stubGlobal('fetch', vi.fn())
    expect(await pieces.part('weather-H3-now', what)).toBe('here')
    expect(fetch).not.toHaveBeenCalled()
    expect(pieces.addressOf('offline')).toBeUndefined()
  })
  it('is fetched once, and checked by the browser', async () => {
    page({ parts: JSON.stringify(listed) })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('beside')))
    expect(await Promise.all([1, 2].map(() => pieces.part('weather-H3-now', what)))).toEqual(['beside', 'beside'])
    expect(fetch).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledWith(
      'weather-H3-now.abc.json',
      expect.objectContaining({ integrity: 'sha256-x', cache: 'force-cache' })
    )
  })
  it('says why it did not come, and can be asked for again', async () => {
    page({ parts: JSON.stringify(listed) })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })))
    await expect(pieces.part('weather-H3-now', what)).rejects.toMatchObject({ gone: true })
    // The second try goes past the copy of the browser. A browser hides a 404 from a request with a digest, so the last has none.
    expect(fetch.mock.calls.map(([, { cache, integrity }]) => [cache, integrity])).toEqual([
      ['force-cache', 'sha256-x'],
      ['reload', 'sha256-x'],
      ['reload', undefined]
    ])
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('no line')
    })
    const failure = pieces.part('weather-H3-now', what)
    await expect(failure).rejects.toMatchObject({ gone: false })
    await expect(failure).rejects.toThrow(/la météo de ce lieu/)
    vi.stubGlobal('fetch', async () => new Response('beside'))
    expect(await pieces.part('weather-H3-now', what)).toBe('beside')
  })
  it('is not fetched ahead for who saves data', () => {
    page({ parts: JSON.stringify(listed) })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('beside')))
    vi.stubGlobal('navigator', { connection: { saveData: true } })
    pieces.fetchAhead('weather-H3-now')
    expect(fetch).not.toHaveBeenCalled()
    vi.stubGlobal('navigator', {})
    pieces.fetchAhead('weather-H3-now')
    expect(fetch).toHaveBeenCalledOnce()
  })
  it('leaves the figures to the library for a minute when the engine did not come', async () => {
    const { canBeQuick, engineBytes, giveUp } = await import('../examples/studio/quick.ts')
    page({ parts: JSON.stringify({ 'fast-engine': { at: 'fast-engine.abc.txt' } }) })
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('no line')
    })
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      giveUp(await engineBytes().catch(error => error))
      expect(canBeQuick('a house')).toBe(false)
      vi.setSystemTime(Date.now() + 61_000)
      expect(canBeQuick('a house')).toBe(true)
      // One that came and does not start never will.
      giveUp(new Error('no WebAssembly'))
      vi.setSystemTime(Date.now() + 1e9)
      expect(canBeQuick('a house')).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})
