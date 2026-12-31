// What each choice of the Atelier changes, and that every combination of equipment is one that the library calculates or that the page refuses.
import { describe, expect, it } from 'vitest'
import { siteOf, teachingClimate, tryCompile } from '../dist/index.js'
import { declare, defaults } from '../examples/studio/model.ts'
import { packages } from '../examples/studio/packages.ts'
import { equipmentKeys, offers, refusal, sizeOffer } from '../examples/studio/equipment.ts'
import { changesBetween } from '../examples/studio/changes.ts'
import { choices, exacts, groups, wordsFor } from '../examples/studio/options.ts'
import { readStudy, snapshot } from '../examples/studio/studies.ts'
import { levers } from '../examples/studio/effects.ts'

describe('One choice changes one thing', () => {
  const types = ['rectangle', 'drawing', 'pitched', 'attic']
  const values = {
    heat: [
      'pump',
      'floor',
      'air',
      'air-living',
      'gas',
      'pellet',
      'logs',
      'panels',
      'ground',
      'ground-floor',
      'ground-cooled',
      'pump-default',
      'pump-reset',
      'floor-default'
    ],
    water: ['same', 'heat-pump', 'heat-pump-extract', 'tank', 'solar', 'gas', 'heat-pump-only'],
    vent: ['hygro', 'fixed', 'recovery'],
    cooling: [false, true],
    fans: ['none', 'both'],
    solar: [false, true]
  }
  const machines = Object.entries(values).reduce(
    (all, [key, list]) => all.flatMap(made => list.map(value => ({ ...made, [key]: value }))),
    [{}]
  )
  const accepted = inputs => {
    try {
      const house = declare(inputs)
      return !tryCompile(house, teachingClimate(siteOf(house))).issues?.length
    } catch {
      return false
    }
  }
  it.each([['rectangle', 76], ['rectangle', 120], ...types.slice(1).map(example => [example, 76])])(
    'says of every combination of equipment whether the library calculates it: %s of %i m²',
    { timeout: 120000 },
    (example, size) => {
      for (const machine of machines) {
        const inputs = { ...defaults, example, size, ...machine }
        // Panels and fans are tried one at a time, beside every heating and hot water with extraction at a fixed rate.
        if ((machine.solar || machine.fans !== 'none') && machine.vent !== 'fixed') continue
        if (machine.solar && machine.fans !== 'none') continue
        // Panels on the roof are tried with what is calculated without them.
        if (machine.solar && refusal(inputs)) continue
        // So are the fans.
        if (machine.fans !== 'none' && refusal({ ...inputs, fans: 'none' })) continue
        expect(accepted(inputs), JSON.stringify(machine)).toBe(!refusal(inputs))
      }
    }
  )
  it('the library accepts the shutters and the shell too', () => {
    for (const example of [...types, 'shell'])
      for (const shutters of [true, false]) {
        const house = declare({ ...defaults, example, shutters })
        expect(accepted({ ...defaults, example, shutters })).toBe(true)
        expect(house.envelope.windowTypes.clear.pmType).toBe(shutters ? 'volet' : undefined)
        if (example === 'rectangle')
          expect(house.envelope.windowTypes.casement.pmType).toBe(shutters ? 'volet' : undefined)
      }
  })

  it('offers every part of the equipment, with the reason where it cannot be taken and with what follows it', () => {
    for (const machine of machines)
      for (const size of [76, 120]) {
        const inputs = { ...defaults, ...machine, size }
        if (refusal(inputs)) continue
        for (const key of equipmentKeys) {
          const list = offers(key, inputs)
          // Nothing is hidden, and nothing changes that was not said.
          expect(list).toHaveLength(offers(key, defaults).length)
          for (const { patch, blocked, follows } of list) {
            expect(Boolean(blocked)).toBe(Boolean(refusal({ ...inputs, ...patch })))
            expect(Boolean(follows)).toBe(Object.keys(patch).length > 1 && !blocked)
          }
        }
      }
    const at = (key, value, inputs) => offers(key, { ...defaults, ...inputs }).find(({ patch }) => patch[key] === value)
    expect(at('heat', 'air')).toMatchObject({
      patch: { heat: 'air', water: 'heat-pump' },
      follows: expect.stringContaining('chauffe-eau thermodynamique')
    })
    expect(at('water', 'gas').blocked).toBeTruthy()
    expect(at('heat', 'pellet', { cooling: true }).blocked).toContain('climatisation')
    expect(choices('heat', { ...defaults, heat: 'pump-default' }).find(item => item.now).own).toBe(true)
  })

  it('other equipment leaves the envelope alone, and another type of house leaves the equipment and the shutters alone', () => {
    for (const machine of Object.values(packages))
      for (const shutters of [true, false]) {
        const inputs = { ...defaults, ...machine, shutters }
        for (const item of choices('example', inputs))
          expect({ ...inputs, ...item.patch }).toEqual({ ...inputs, example: item.now ? 'rectangle' : item.id })
        const kinds = house => {
          const { installation, ventilation } = declare(house)
          return [installation.kind, ventilation.kind]
        }
        for (const example of types) expect(kinds({ ...inputs, example })).toEqual(kinds(inputs))
      }
    // The pipes in the slab are the one part of the envelope that comes with the equipment.
    const fabric = house => {
      const { slab, ...others } = declare(house).envelope
      return [others, slab.effectiveFloorResistance]
    }
    for (const example of types)
      for (const machine of Object.values(packages))
        expect(fabric({ ...defaults, example, ...machine })).toEqual(fabric({ ...defaults, example }))
  })

  it('gives another useful area the same shape and the same share of windows, and undoes it whole', () => {
    const large = { ...defaults, ...sizeOffer(120, defaults).patch },
      glass = house => declare(house).envelope.windows.reduce((sum, window) => sum + window.areaM2, 0)
    expect(large).toMatchObject({ size: 120, width: 12.5, bay: 13.5 })
    expect(declare(large).geometry.shabM2).toBe(120)
    expect(glass(large) / 120).toBeCloseTo(glass(defaults) / 76, 2)
    const [change, ...others] = changesBetween(defaults, large)
    expect(others).toEqual([])
    expect(change.detail).toContain('8,5 → 13,5 m²')
    expect({ ...large, ...change.back }).toEqual(defaults)
  })

  it('takes any useful area in whole square metres, and stops where the method does', () => {
    for (const size of [40, 83, 137, 200]) {
      const house = { ...defaults, ...sizeOffer(size, defaults).patch }
      expect(declare(house).geometry.shabM2).toBe(size)
      // The slab holds the useful area with the same share of walls as at 76 m².
      const { widthM, depthM } = declare(house).geometry
      expect((widthM * depthM) / size).toBeCloseTo(80 / 76, 6)
      const saved = snapshot(true, { inputs: house, fig: 'bbio', near: 0 })
      expect(readStudy(saved, true).current).toMatchObject({ size })
    }
    const split = { ...defaults, heat: 'air', water: 'tank' }
    expect(sizeOffer(100, split).blocked).toBeUndefined()
    expect(sizeOffer(101, split).blocked).toMatch(/100 m²/)
  })

  it('turns the rectangle by turning its windows, and says which way the large one looks', () => {
    const facing = turn =>
      declare({ ...defaults, turn }).envelope.windows.reduce((most, window) =>
        window.areaM2 > most.areaM2 ? window : most
      ).facade
    expect([0, 90, 180, 270].map(facing)).toEqual(['SOUTH', 'WEST', 'NORTH', 'EAST'])
    expect(
      [0, 90].map(turn => {
        const { widthM, depthM } = declare({ ...defaults, width: 16, turn }).geometry
        return [widthM, depthM]
      })
    ).toEqual([
      [16, 5],
      [5, 16]
    ])
    expect(wordsFor('turn', { ...defaults, turn: 90 })[0]).toBe('à l’ouest')
  })

  it('undoes a heating that brought another hot water, and what no longer goes with it', () => {
    const air = { ...defaults, heat: 'air', water: 'heat-pump' },
      [change, ...others] = changesBetween(defaults, air)
    expect(others).toEqual([])
    expect(change.detail).toContain('eau chaude')
    expect({ ...air, ...change.back }).toEqual(defaults)
    // From panels: gas water stays behind only as long as the panels do.
    const panels = { ...defaults, heat: 'panels', water: 'tank' },
      gas = { ...panels, water: 'gas' }
    for (const { back } of changesBetween(defaults, gas)) expect(refusal({ ...gas, ...back })).toBeUndefined()
  })

  it('a window too large for two storeys is made smaller, said with the change of house and given back with it', () => {
    const inputs = { ...defaults, bay: 13.5 },
      attic = { ...inputs, ...choices('example', inputs).find(item => item.id === 'attic').patch }
    expect(attic.bay).toBe(10)
    const [change, ...others] = changesBetween(inputs, attic)
    expect(others).toEqual([])
    expect(change.detail).toContain('13,5 → 10 m²')
    expect({ ...attic, ...change.back }).toEqual(inputs)
    // Undoing the house keeps what was changed beside it.
    const both = { ...defaults, example: 'drawing', heat: 'gas', bay: 6 }
    expect({ ...both, ...changesBetween(defaults, both).find(item => item.key === 'example').back }).toEqual({
      ...both,
      example: 'rectangle'
    })
  })

  it('offers the shutters with the windows, their closed value with them, and lists them', () => {
    expect(groups(defaults).find(([, keys]) => keys.includes('shutters'))[1]).toContain('open')
    expect(levers(defaults)).toContain('shutters')
    expect(exacts('shutters', defaults).map(([key]) => key)).toEqual(['protectedU'])
    expect(exacts('shutters', { ...defaults, shutters: false })).toEqual([])
    expect(exacts('glass', defaults).map(([key]) => key)).toEqual(['glass'])
    expect(wordsFor('shutters', defaults)).toEqual(['oui', 'Uw volet fermé = 1,06 W/(m²·K)'])
    expect(wordsFor('shutters', { ...defaults, shutters: false })[0]).toBe('non')
  })

  it('says what two storeys change in the heating before it is chosen', () => {
    for (const heat of ['air', 'floor', 'pellet', 'logs']) {
      const words = example => wordsFor('heat', { ...defaults, heat, example })[1]
      expect(words('attic').length, heat).toBeGreaterThan(words('drawing').length)
      expect(words('drawing'), heat).toBe(words('rectangle'))
    }
  })
})
