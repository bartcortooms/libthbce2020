// The way back for everything that is done to the houses of the Atelier, a new house that nobody described, and one house
// that was changed in two tabs. No year is calculated here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { example } from '../examples/studio/example-house.ts'
import { describedInputs } from '../examples/studio/model.ts'
import { read, write } from '../examples/studio/own.ts'
import { begin, canUndo, record, redo, undo, undoWords } from '../examples/studio/history.ts'
import { abandon, accept, adopt, putBack, removeHouse, rename, show } from '../examples/studio/house-list.ts'
import { gathered } from '../examples/studio/variants.ts'
import { isUnwritten, merged, viewOf } from '../examples/studio/merge.ts'
import { attempt, change, describe as answer, firstHouse, go, state } from '../examples/studio/store.ts'
import { nameVariant, newVariant, removeVariant, showVariant } from '../examples/studio/variant-acts.ts'
import { halt, listen } from '../examples/studio/worker.ts'

const house = describedInputs({ width: 11 }),
  own = inputs => read(inputs.own),
  answers = (inputs, more) => ({ ...inputs, own: write({ ...own(inputs), ...more }) }),
  open = (inputs = house, more = {}) =>
    adopt({ origin: 'described', name: '', content: 'described', inputs, files: {}, ...more })
let now = 1e12
/** One thing the visitor does, and the drawing after it. */
const act = todo => {
  now += 5000
  todo()
  record()
}
beforeEach(() => {
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  listen({ progress() {}, failed() {}, missing() {}, day() {}, ready() {} })
  Object.assign(state, { houses: [firstHouse()], house: 0, inputs: { ...example }, files: {}, run: undefined })
  Object.assign(state, { start: undefined, trial: undefined, variants: undefined, variant: undefined, told: undefined })
  Object.assign(state, { removed: [], describing: false, broken: undefined, away: undefined, asking: false })
  begin()
})
afterEach(() => {
  halt()
  vi.restoreAllMocks()
})

describe('One way back for everything', () => {
  it('takes back one thing after the other, and does it again', () => {
    act(() => open())
    act(() => attempt('wall', { wall: 0.1 }))
    act(() => attempt('wall', { wall: 0.36 }))
    act(() => nameVariant(state.variant, 'Murs minces'))
    act(() => showVariant())
    act(() => answer(inputs => answers(inputs, { width: 13 })))
    const words = []
    while (canUndo()) {
      words.push(undoWords())
      undo()
    }
    expect(words).toEqual([
      'Annuler\u00a0: description',
      'Annuler\u00a0: le nom d’une variante',
      'Annuler\u00a0: murs',
      'Annuler\u00a0: murs',
      'Annuler\u00a0: une nouvelle maison'
    ])
    expect(state.houses.map(({ id }) => id)).toEqual([0])
    for (let i = 0; i < 5; i++) redo()
    expect(own(state.inputs).width).toBe(13)
    expect(state.variants).toMatchObject([{ given: 'Murs minces', set: { wall: 0.36 } }])
  })
  it('is no step to look at something else, or to open what somebody sent', () => {
    act(() => open(house, { origin: 'link', content: 'x' }))
    act(() => show(0))
    act(() => go({ fig: 'dh' }))
    expect(canUndo()).toBe(false)
    expect(undoWords()).toBe('Rien à annuler')
  })
  it('still has a removed house after other changes, with its variants', () => {
    act(() => open())
    const id = state.house
    act(() => newVariant())
    act(() => change({ wall: 0.1 }))
    act(() => removeHouse(id))
    act(() => attempt('roof', { roof: 0.06 }))
    undo()
    expect(state.inputs.roof).toBe(example.roof)
    undo()
    expect([state.house, state.inputs.wall]).toEqual([id, 0.1])
    expect(state.removed).toEqual([])
    // Once more, and the change of the example goes with it.
    redo()
    expect([state.house, state.removed.length]).toEqual([0, 1])
    putBack(id)
    expect([state.house, state.variants.length]).toEqual([id, 1])
  })
  it('stays where it is when a house comes back to the list only', () => {
    act(() => open())
    const id = state.house
    act(() => show(0))
    act(() => removeHouse(id))
    undo()
    expect([state.house, state.houses.length]).toEqual([0, 2])
  })
  it('takes a removed variant back, and shows it where it was on screen', () => {
    act(() => open())
    act(() => newVariant())
    act(() => change({ wall: 0.1 }))
    act(() => removeVariant(state.variant, ''))
    expect(state.inputs.wall).toBe(house.wall)
    undo()
    expect(state.inputs.wall).toBe(0.1)
  })
  it('names a house, and takes that back too', () => {
    act(() => open())
    act(() => rename(state.house, 'Au bord du canal'))
    undo()
    expect(state.houses.at(-1).given).toBeUndefined()
  })
  it('counts one gesture once', () => {
    act(() => open())
    for (const wall of [0.2, 0.19, 0.18]) {
      now += 100
      change({ wall })
      record()
    }
    undo()
    expect(state.inputs.wall).toBe(house.wall)
  })
})

describe('A new house of which nothing is said', () => {
  const fresh = () => open(describedInputs({}), { blank: true })
  it('is not there any more when it is left', () => {
    for (const leave of [() => show(0), abandon, () => removeHouse(state.house)]) {
      act(fresh)
      expect(state.houses).toHaveLength(2)
      act(leave)
      expect([state.house, state.houses.length, state.removed.length, canUndo()]).toEqual([0, 1, 0, false])
    }
  })
  it('stays once one thing is answered, also when that is taken back', () => {
    act(fresh)
    act(() => answer(inputs => answers(inputs, { width: 13 })))
    act(() => answer(() => describedInputs({})))
    act(() => show(0))
    expect(state.houses).toHaveLength(2)
  })
  it('stays when its results are asked for', () => {
    act(fresh)
    act(accept)
    act(() => show(0))
    expect(state.houses).toHaveLength(2)
  })
})

describe('One house in two tabs', () => {
  const base = {
      ...{ id: 5, origin: 'described', name: '', content: 'described', inputs: house, files: {}, start: undefined },
      variants: [
        { id: 1, set: { wall: 0.1 } },
        { id: 2, set: { roof: 0.06 } }
      ],
      variant: undefined
    },
    sets = made => made.variants.map(({ set }) => set)
  it('keeps the variants that each of them added', () => {
    const mine = { ...base, variants: [...base.variants, { id: 3, set: { glass: 0.9 } }] },
      theirs = { ...base, variants: [...base.variants, { id: 4, set: { q4: 0.3 } }] }
    expect(sets(merged(base, mine, theirs))).toEqual([{ wall: 0.1 }, { roof: 0.06 }, { glass: 0.9 }, { q4: 0.3 }])
  })
  it('takes a change of the other tab, and keeps its own where both changed the same', () => {
    const mine = { ...base, variants: [{ id: 1, set: { wall: 0.15 } }, base.variants[1]] },
      theirs = {
        ...base,
        given: 'Au bord du canal',
        variants: [
          { id: 1, set: { wall: 0.36 } },
          { id: 2, set: { roof: 0.08 } }
        ]
      },
      made = merged(base, mine, theirs)
    expect(sets(made)).toEqual([{ wall: 0.15 }, { roof: 0.08 }])
    expect(made.given).toBe('Au bord du canal')
  })
  it('drops what the other tab removed, unless it was changed here', () => {
    const theirs = { ...base, variants: [] },
      mine = { ...base, variants: [base.variants[0], { id: 2, set: { roof: 0.08 } }] }
    expect(sets(merged(base, mine, theirs))).toEqual([{ roof: 0.08 }])
  })
  it('knows its own house again as it comes from the list, with the settings in another order', () => {
    const listed = {
        ...base,
        inputs: Object.fromEntries(
          Object.entries(house)
            .reverse()
            .filter(([, value]) => value !== '')
        )
      },
      theirs = { ...listed, inputs: { ...listed.inputs, wall: 0.36 } }
    expect(merged(listed, base, theirs).inputs.wall).toBe(0.36)
    expect(merged(listed, { ...base, inputs: { ...house, wall: 0.1 } }, theirs).inputs.wall).toBe(0.1)
  })
  it('comes to one order of the variants, so that both tabs stop writing', () => {
    const [a, b] = [3, 4].map(id => ({ ...base, variants: [...base.variants, { id, set: { q4: id / 10 } }] })),
      // The first tab has written. The second hears it and writes, and the first hears that.
      second = merged(base, b, a),
      first = merged(a, a, second)
    expect(first.variants.map(({ id }) => id)).toEqual(second.variants.map(({ id }) => id))
  })
  it('keeps a change on screen that is in no variant, whatever the other tab writes', () => {
    const mine = { ...base, inputs: { ...house, roof: 0.36 }, start: { inputs: house, files: {} } },
      onVariant = { ...base, variant: 1, inputs: { ...house, wall: 0.1 }, start: { inputs: house, files: {} } }
    // The list had the change already, so nothing was changed here since.
    expect(merged(mine, mine, onVariant).inputs.roof).toBe(0.36)
    expect(merged(mine, mine, base).inputs.roof).toBe(0.36)
    const made = merged(mine, mine, { ...base, inputs: { ...house, q4: 0.3 } })
    expect([made.inputs.roof, made.inputs.q4, made.start.inputs.q4]).toEqual([0.36, 0.3, 0.3])
  })
  it('writes for what is shared, and not because the other tab looks at something else', () => {
    const at = (view, more = {}) => ({
        ids: [1, 2],
        saved: {
          current: house,
          reference: null,
          variants: [{ set: { wall: 0.1 } }, { set: { roof: 0.06 } }],
          ...view
        },
        ...more
      }),
      variant = at({ current: { ...house, wall: 0.1 }, reference: house, variant: 0 }),
      loose = at({ current: { ...house, roof: 0.36 }, reference: house })
    expect(isUnwritten(at({}), variant, viewOf(at({})))).toBe(false)
    expect(isUnwritten(variant, at({ language: 'en' }), viewOf(variant))).toBe(false)
    expect(isUnwritten(at({}, { given: 'Autre' }), at({}), '')).toBe(true)
    // A change in no variant is to be on the list, but two of them do not push each other off it.
    expect(isUnwritten(loose, variant, viewOf(loose))).toBe(true)
    expect(isUnwritten(loose, at({ current: { ...house, q4: 0.3 }, reference: house }), viewOf(loose))).toBe(false)
    expect(isUnwritten(at({}), loose, '')).toBe(false)
    expect(isUnwritten(variant, { ...loose, trial: { setting: 'roof' } }, viewOf(variant))).toBe(false)
    // What was taken back here goes from the list.
    expect(isUnwritten(at({}), loose, viewOf(loose))).toBe(true)
  })
  it('takes no variant for the changes that an older version of the page writes again beside it', () => {
    // The change on the walls became a variant here, and got the windows too. The older page still has it on screen.
    const own = { id: 5.5, set: { wall: 0.1, glass: 0.9 } },
      older = inputs => ({
        ...base,
        variants: [own],
        inputs: { ...house, ...inputs },
        start: { inputs: house, files: {} }
      }),
      made = gathered(older({ wall: 0.1 }))
    expect(sets(made)).toEqual([own.set, { wall: 0.1 }])
    expect(new Set(made.variants.map(({ id }) => id)).size).toBe(2)
    expect(made.variant).toBe(made.variants[1].id)
    // Read once more, also by another tab, it is the same variant.
    expect(gathered(older({ wall: 0.1 })).variant).toBe(made.variant)
    expect(gathered({ ...older({ wall: 0.1 }), variants: made.variants }).variants).toEqual(made.variants)
    expect(gathered(older(own.set))).toMatchObject({ variant: 5.5, variants: [own] })
  })
  it('knows the file of a study again after the other tab gave its settings', () => {
    const study = { buildings: [], position: 0, text: 'the file', last: {} },
      mine = { ...base, study, content: 'before' },
      theirs = { ...base, study: { ...study, text: undefined, settings: { luxLimHighC: 1 } }, content: 'after' },
      made = merged({ ...mine, study: { ...study, text: undefined } }, mine, theirs)
    expect([made.content, made.study.settings, made.study.text]).toEqual(['after', theirs.study.settings, 'the file'])
  })
  it('puts a correction of the house under the variant on screen', () => {
    const mine = {
        ...base,
        variant: 1,
        inputs: { ...house, wall: 0.1 },
        start: { inputs: house, files: {} }
      },
      theirs = { ...base, inputs: { ...house, q4: 0.3 } },
      made = merged(base, mine, theirs)
    expect([made.variant, made.inputs.wall, made.inputs.q4, made.start.inputs.q4]).toEqual([1, 0.1, 0.3, 0.3])
  })
})
