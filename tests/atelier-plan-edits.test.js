// Every change that the plan editor can make to a drawn house ends in a plan that its text holds unchanged, or in a refusal
// in words. The houses and the changes are drawn by lot, from a seed, so that a failure can be made again.
import process from 'node:process'
import { describe, expect, it, vi } from 'vitest'
import { describedInputs } from '../examples/studio/model.ts'
import { describedBy, objection, read, rounded, write } from '../examples/studio/own.ts'
import { garageFits, settleGarage, usualGarage } from '../examples/studio/plan-garage.ts'
import { cutCorner, indexOf, lengthOf, pullWall, Refused, setLength, setThick } from '../examples/studio/plan-house.ts'
import { planOfHome } from '../examples/studio/plan-import.ts'
import { ownOf } from '../examples/studio/plan-import-brief.ts'
import { insist, keepOn, place } from '../examples/studio/plan-openings.ts'
import { pushWithOpenings } from '../examples/studio/plan-push.ts'
import { brought } from '../examples/studio/plan-own.ts'
import { attemptOwn, desk, levelNow, roomNow, seen, tried, triedValue } from '../examples/studio/plan-state.ts'
import { planText, readPlan } from '../examples/studio/plan-text.ts'
import { merge } from '../examples/studio/plan-upper.ts'
import { state } from '../examples/studio/store.ts'
import { box, home, opening, ring, room } from './sweet-home-fixture.js'

const show = (own, upstairs = false) => {
  state.inputs = describedInputs(own)
  Object.assign(desk, { upstairs, pulled: undefined, refused: undefined })
}
const giveLength = (i, metres) => {
  const { floor } = seen()
  return triedValue(lengthOf(floor, i), metres, value => tried(plan => setLength(plan, i, value)))
}
const words = act => {
  try {
    act()
  } catch (error) {
    if (error.constructor === Refused) return error.message.replace(/[\u00a0\u202f]/g, ' ')
    throw error
  }
  throw new Error('It was not refused.')
}

describe('A change that leaves', () => {
  it('a piece of wall too short for the page is refused, with the nearest length', () => {
    // An L of 9 m with a corner of 3.60 m missing: 5.40 m in front, and 3.55 m more leave 5 cm.
    show({ corner: 'front-right', width: 9 })
    expect(words(() => giveLength(0, 8.95))).toMatch(/0,10 m.*Au plus 8,90 m ici/)
    expect(words(() => giveLength(0, 9.3))).toMatch('Au plus 9,00 m ici')
    expect(giveLength(0, 8.9).plan).toMatch(/^e890k\.n\d+\.e10\./)
    // The whole wall takes the corner away.
    expect(giveLength(0, 9).plan ?? '').not.toMatch('e0')
  })
  it('an upper floor past any side is refused in the same words', () => {
    show({ storeys: 'two' }, true)
    for (const i of [0, 1, 2, 3]) expect(words(() => tried(plan => pullWall(plan, i, 1)))).toMatch('au-dessus du vide')
  })
  it('a garage or a lower roof far from the house is refused', () => {
    show({ plan: 'e1200.n900.w1200.s900_c1-0-600-350' })
    expect(words(() => tried((_, plan) => Object.assign(plan.garage, { at: 150 })))).toMatch('ne toucherait plus')
    show({ storeys: 'two', plan: 'e1200.n900.w1200.s900_u0-0.e800.n900.w800.s900' })
    for (const rise of [6, 12])
      expect(words(() => tried((_, plan) => (plan.lower = { kind: 'attic', rise })))).toMatch('Le toit bas')
  })
  it('a floor or a window that is out of sight in no place keeps it, and refuses nothing', () => {
    const plan = 'e1200.n900.w1200.s900_u300-0.e900.n900.w900.s900_g_t'
    show({ plan })
    const next = tried(floor => pullWall(floor, 3, -4))
    expect(next.plan).toMatch('_u-100-0.')
    expect(read(write(next)).plan).toBe(next.plan)
    // With its storey it comes back, or the page says what became of it.
    expect(brought(next, { ...next, storeys: 'two' }).words).toMatch('couvre de nouveau toute la maison')
  })
})

it('An error that nobody foresaw leaves the plan as it was, and says so', () => {
  show({ width: 11 })
  const report = vi.spyOn(globalThis.console, 'error').mockImplementation(() => {}),
    before = state.inputs
  const broken = () =>
    tried(() => {
      throw new TypeError('a fault of ours')
    })
  try {
    expect(attemptOwn(broken, 'length')).toBe(false)
    expect(desk).toMatchObject({ field: 'length', refused: expect.stringMatching(/reste comme il était/) })
    expect(
      attemptOwn(() => {
        throw new TypeError('another')
      })
    ).toBe(false)
    expect(state.inputs).toBe(before)
    expect(report).toHaveBeenCalledTimes(2)
  } finally {
    report.mockRestore()
    Object.assign(desk, { refused: undefined, field: undefined })
  }
})

// ---- By lot
/** Mulberry32: the same numbers for the same seed. */
const lot = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
function play(seed, steps) {
  const next = lot(seed),
    pick = list => list[Math.floor(next() * list.length)],
    /** Mostly centimetres, as somebody types them. */
    size = (least, most) => Number((least + next() * (most - least)).toFixed(pick([0, 1, 2, 2, 3]))),
    drawn = home(
      ring(box) +
        room('Séjour', [
          [20, 20],
          [980, 20],
          [980, 780],
          [20, 780]
        ]) + // prettier-ignore
        opening('Fenêtre', 300, 790, 120, 135, 90) +
        opening('Porte', 700, 790, 90, 210, 0)
    ),
    side = () => pick(['front', 'right', 'back', 'left']),
    start = () => {
      const storeys = pick(['one', 'two', 'two', 'slopes']),
        own = {
          storeys,
          ...(next() < 0.7 ? { width: rounded('width', size(8, 14)) } : {}),
          ...(next() < 0.4 ? { depth: rounded('depth', size(7, 12)) } : {}),
          corner: pick(['none', 'front-right', 'front-left', 'back-right', 'back-left'])
        }
      if (next() < 0.3) Object.assign(own, { [side() + 'Beside']: 'joined' })
      return own
    }
  const changes = {
    length: () => giveLength(Math.floor(next() * seen().floor.pts.length), size(0, 16)),
    pull: () => {
      const i = Math.floor(next() * seen().floor.pts.length),
        by = pick([size(-4, 4), size(-0.5, 0.5)])
      return tried(floor => pullWall(floor, i, by))
    },
    part: () => {
      const { floor } = seen(),
        i = Math.floor(next() * floor.pts.length),
        from = size(0.5, 6),
        to = from + size(1, 6),
        by = size(-4, 4)
      if (to > lengthOf(floor, i) - 0.5 || !by) return
      return tried(now => void pushWithOpenings(now, i, from, to, by), true)
    },
    corner: () => {
      const i = Math.floor(next() * seen().floor.pts.length)
      return tried(floor => {
        cutCorner(floor, i)
        for (const item of floor.openings) keepOn(floor, item, roomNow())
        settleGarage(floor)
      })
    },
    pullCorner: () => {
      const count = seen().floor.pts.length,
        i = Math.floor(next() * count),
        [a, b] = [size(-3, 3), size(-3, 3)]
      return tried(floor => {
        pullWall(floor, (i + count - 1) % count, a)
        pullWall(floor, i, b)
      })
    },
    add: () => {
      const { id } = pick(seen().floor.walls),
        level = levelNow(),
        kind = pick(level === 'slopes' ? ['window', 'roof'] : level === 'ground' ? ['window', 'bay', 'door'] : ['window', 'bay']) // prettier-ignore
      return tried(floor => place(floor, indexOf(floor, id), level, kind, 'new', roomNow()), true)
    },
    opening: () => {
      const here = seen().floor.openings.filter(({ level }) => level === levelNow())
      if (!here.length) return
      const { id, ...item } = pick(here),
        name = pick(['at', 'w', 'h', 'sill']),
        [least, most] = { at: [0, 40], w: [0.3, 8], h: [0.3, 4], sill: [0, 9] }[name]
      return triedValue(item[name], size(least, pick([most, 3])), value =>
        tried(floor => {
          if (value < least) throw new Refused('Ce n’est pas une ouverture de maison.')
          const own = floor.openings.find(other => other.id === id)
          Object.assign(own, { [name]: value })
          delete own.assumed
          insist(floor, own, roomNow())
        }, true)
      )
    },
    slide: () => {
      const { floor } = seen(),
        here = floor.openings.filter(({ level }) => level === levelNow())
      if (!here.length) return
      const { id } = pick(here),
        wall = pick(floor.walls).id,
        at = size(-3, 14)
      return tried(now => {
        const own = now.openings.find(other => other.id === id)
        Object.assign(own, { wall, at })
        delete own.assumed
        keepOn(now, own, roomNow())
      }, true)
    },
    garage: () => {
      const { plan } = seen(),
        wall = pick(plan.walls).id,
        given = { w: size(2, 12), d: size(2, 12), height: size(2, 4), at: size(-6, pick([12, 150])) },
        assumed = next() < 0.3
      return tried((_, whole) => {
        whole.garage = { ...usualGarage, ...whole.garage, ...given, wall }
        if (assumed) whole.garage.assumed = true
        else delete whole.garage.assumed
        if (!garageFits(whole.garage)) throw new Refused('De 2 à 12 m.')
      })
    },
    noGarage: () => tried((_, whole) => void delete whole.garage),
    thick: () => {
      const wide = size(0.1, 0.7)
      return tried((_, whole) => setThick(whole, wide))
    },
    lower: () => {
      if (!seen().described.lower) return
      const patch = pick([{ kind: 'attic' }, { kind: 'flat' }, { u: 0.123 }, { rise: Math.max(0.1, size(0, pick([3, 20]))) }]) // prettier-ignore
      return tried((_, whole) => (whole.lower = { ...whole.lower, ...patch }))
    },
    whole: () =>
      tried((_, whole) => {
        merge(whole, true)
        whole.placed = whole.placed.filter(level => level !== 'two')
      }),
    answer: () => {
      const { own } = describedBy(state.inputs),
        one = side(),
        patch = pick([
          { storeys: pick(['one', 'two', 'slopes']) },
          { [one + 'Beside']: pick(['open', 'joined']) },
          { [one + 'Beside']: 'joined', [one + 'Shift']: Math.round(size(-6, 6)) }
        ])
      return brought(own, { ...own, ...patch }).own
    }
  }
  const done = {}
  show(next() < 0.2 ? ownOf(planOfHome(drawn)) : start())
  for (let step = 0; step < steps; step++) {
    desk.upstairs = next() < 0.5 && seen().described.answers.storeys !== 'one'
    const name = pick(Object.keys(changes)),
      before = write(describedBy(state.inputs).own)
    let own
    try {
      own = changes[name]()
      const why = own && objection(own)
      if (why) throw new Refused(why)
      if (!own) continue
      if (own.plan) expect(planText(readPlan(own.plan))).toBe(own.plan)
      // The page measures the house as well.
      show(read(write(own)))
      seen()
      done[name] = (done[name] ?? 0) + 1
    } catch (error) {
      if (error.constructor === Refused) expect(error.message).toMatch(/\S{2,}/)
      else
        throw new Error(
          `Seed ${seed}, step ${step}: ${name}${desk.upstairs ? ' upstairs' : ''} of ${before} gave ${own && write(own)}`,
          { cause: error }
        )
    }
  }
  return done
}
/** PLAN_SEEDS=1,5000 plays the first five thousand. */
const [from, count] = (process.env.PLAN_SEEDS ?? '1,60').split(',').map(Number)
it('Houses and changes by lot end in a plan or in words', { timeout: 30000 + 100 * count }, () => {
  const all = {}
  for (let seed = from; seed < from + count; seed++)
    for (const [name, times] of Object.entries(play(seed, 25))) all[name] = (all[name] ?? 0) + times
  // Each kind of change is made too, and not only refused.
  expect(Object.keys(all)).toHaveLength(14)
  expect(Math.min(...Object.values(all))).toBeGreaterThan(2)
})
