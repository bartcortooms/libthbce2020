// What an office declares for its summer comfort (DH), with values worked out by hand from the text.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { computeDhManualShutterRprot } from '../dist/method/core/solar/dh-manual-shutter.js'
import { fanOfGroup, prepareOfficeVentilation } from '../dist/method/core/ventilation/office-ventilation.js'
import { coolByEvaporation } from '../dist/method/core/ventilation/evaporative-cooling.js'
import { calculateResidentialDhRawComfortInputs } from '../dist/method/indicators/dh/comfort-inputs.js'
import { office, equipment, weather } from './office-of-the-specification.js'

const air = (temperature, density = 1.2, humidityRatio = 0.006) => ({ temperature, density, humidityRatio, humidityRatioProvenance: 'test' })
const hour = (number, changes = {}) => ({ hour: number, inUse: true, legalHour: 12, heatingSeason: false, coolingSeason: true, previousOperativeC: 25, externalAir: air(20), previousAir: air(25), ...changes })
const terminal = (flowInUse, flowWhenEmpty, extraFlow) => ({ id: 'one', flowInUse, flowWhenEmpty, control: 'NONE', excess: 1, ...(extraFlow === undefined ? {} : { extraFlow }) })
const tight = { leakageClass: 'C', areaM2: 0, shareInHeatedVolume: 1, resistanceM2KPerW: 1 }
const fan = (inUseW, whenEmptyW = 0, extraW = 0) => ({ inUseW, whenEmptyW, extraW })
const unitOf = changes => ({
  supply: { terminals: [terminal(1000, 0)], ducts: tight }, extract: { terminals: [terminal(1000, 0)], ducts: tight }, ductAmbientReductionFactor: 1,
  fans: { supply: fan(0), extract: fan(0) }, exchanger: { efficiency: 0.8, efficiencyStatus: 'CERTIFIED', electricalPowerW: 20, bypass: 'NONE' }, evaporativeCooling: 'NONE', extraVentilation: 'NONE', ...changes
})
const ventilation = (unit, rest = {}, rules) => prepareOfficeVentilation({ unit, extractOnly: [], airingByHand: 'NONE', ...rest }, rules)

describe('the balanced unit', () => {
  it('warms or cools the fresh air by its efficiency', () => {
    // 20 + 0.8 × (25 − 20)
    const { unit, fansW } = ventilation(unitOf()).advance(hour(1))
    expect(unit.supplied).toBeCloseTo(24, 10)
    expect(fansW).toBe(20)
  })
  it('keeps the motor of its exchanger on in an hour without air, but not with an open bypass, and divides it by the highest flows blown in (AMB-608)', () => {
    const bypass = { outdoorAboveC: 10, indoorAboveC: 22 }, still = hour(1, { inUse: false })
    const watts = exchanger => ventilation(unitOf({ exchanger })).advance(still).fansW, { exchanger } = unitOf()
    expect([exchanger, { ...exchanger, bypass: { heatingSeason: bypass, restOfYear: bypass } }, 'NONE'].map(watts)).toEqual([20, 0, 0])
    // 1000 and 3000 m³/h in use: a quarter and three quarters of 20 W.
    const both = [1000, 3000].map(flow => { const side = { terminals: [terminal(flow, 0)], ducts: tight }; return ventilation(unitOf({ sharedAs: 'one', supply: side, extract: side })) })
    const groups = both.map(machine => machine.onUnits(still)[0].group)
    expect(both.map((machine, own) => machine.advance(still, new Map([['one', { groups, own }]])).fansW)).toEqual([5, 15])
  })
  it('divides the heat of its coil by the volume of air that enters each group (Eq. 946), and its fans by the mass (Eq. 570)', () => {
    // 1000 and 3000 m³/h through ducts of 200 and 600 m² in rooms of 15 and 25 °C, so three times as much leaks too. The colder air of the first weighs more from the second hour on.
    const rooms = [15, 25], preheating = { outdoorBelowC: 15, supplyC: 18, heatedBy: 'ELECTRICITY' }
    const both = [1000, 3000].map(flow => { const side = { terminals: [terminal(flow, 0)], ducts: { ...tight, areaM2: flow / 5, shareInHeatedVolume: 0, resistanceM2KPerW: 0.3 } }; return ventilation(unitOf({ sharedAs: 'one', supply: side, extract: side, exchanger: 'NONE', ductAmbientReductionFactor: 0, fans: { supply: fan(400), extract: fan(0) }, preheating })) })
    const at = number => {
      const nows = rooms.map(indoorC => hour(number, { heatingSeason: true, coolingSeason: false, previousOperativeC: indoorC, externalAir: air(0), previousAir: air(indoorC) })), groups = both.map((machine, i) => machine.onUnits(nows[i])[0].group)
      return both.map((machine, own) => machine.advance(nows[own], new Map([['one', { groups, own }]])))
    }
    at(1)
    const [a, b] = at(2), coil = ({ units: [{ electricCoilsW }] }) => electricCoilsW
    expect(coil(a)).toBeGreaterThan(1000)
    expect(coil(b) / coil(a)).toBeCloseTo(3, 10)
    expect(b.fansW / a.fansW).toBeLessThan(2.99)
  })
  it('lets each set of ducts lose its own heat, and a set like the others changes nothing (Eqs. 469, 470 and 562)', () => {
    // 600 m³/h through 60 m² indoors, and 400 through 20 m² outside, with 0.48 m²K/W and the surface. Without leaks to speak of, so that e^−x is all that is left of a difference.
    const split = { terminals: [terminal(600, 0), { ...terminal(400, 0), ownDucts: { areaM2: 20, shareInHeatedVolume: 0 } }], ducts: { leakageClass: 'C', areaM2: 60, shareInHeatedVolume: 1, resistanceM2KPerW: 0.48 } }
    const exchanger = 'NONE', found = ventilation(unitOf({ supply: split, extract: split, exchanger })).advance(hour(1, { externalAir: air(0), previousAir: air(20) })).unit, leak = side => 3600 * 0.003e-3 * side * 250 ** 0.667
    // The fresh air is already as cold as the space around the ducts. So only the stale air loses heat: 40 W/K on the air of the second set.
    const [inside, outside] = [600 + leak(60), 400 + leak(20)], left = Math.exp(-40 / (1006 * 1.2 * outside / 3600)), stale = (inside * 20 + 400 * 20 * left) / (inside + outside)
    expect(found.supplied).toBeCloseTo(0, 10)
    expect(found.stale).toBeCloseTo(stale, 6)
    expect(found.drawn.fan).toBeCloseTo(inside + outside, 8)
    expect(found.drawn.group).toBeCloseTo(inside + 400, 8)
    // The same ducts under two names.
    const ducts = { ...split.ducts, areaM2: 50, shareInHeatedVolume: 0.3 }, halves = { terminals: [terminal(500, 0), { ...terminal(500, 0), ownDucts: { areaM2: 25, shareInHeatedVolume: 0.3 } }], ducts: { ...ducts, areaM2: 25 } }, one = { terminals: [terminal(1000, 0)], ducts }
    const at = side => ventilation(unitOf({ supply: side, extract: side })).advance(hour(1, { externalAir: air(0), previousAir: air(20) })).unit
    for (const name of ['supplied', 'stale']) expect(at(halves)[name]).toBeCloseTo(at(one)[name], 9)
  })
  it('exchanges no heat while it blows no fresh air in, although it draws air out (AMB-386)', () => {
    // 20 °C as outdoors, and not 20 + 0.8 × (25 − 20) = 24.
    const { unit } = ventilation(unitOf({ extract: { terminals: [terminal(1000, 200)], ducts: tight } })).advance(hour(1, { inUse: false }))
    expect([unit.blown.group, unit.drawn.group]).toEqual([0, 200])
    expect(unit.efficiency).toBe(0)
    expect(unit.supplied).toBeCloseTo(20, 10)
  })
  it.each([['CERTIFIED', 24], ['JUSTIFIED', 23.6], ['DECLARED', 22.5]])('counts an efficiency that is %s', (efficiencyStatus, supplied) => {
    // Eqs. 396–398: 0.8, 0.9 × 0.8 and at most 0.5
    const exchanger = { efficiency: 0.8, efficiencyStatus, electricalPowerW: 0, bypass: 'NONE' }
    expect(ventilation(unitOf({ exchanger })).advance(hour(1)).unit.supplied).toBeCloseTo(supplied, 10)
  })
  it('opens the bypass only when it is colder outdoors, and warm enough on both sides', () => {
    const bypass = { heatingSeason: { outdoorAboveC: 12, indoorAboveC: 24 }, restOfYear: { outdoorAboveC: 10, indoorAboveC: 22 } }
    const machine = ventilation(unitOf({ exchanger: { efficiency: 0.8, efficiencyStatus: 'CERTIFIED', electricalPowerW: 20, bypass } }))
    const open = (number, outdoor, indoor, heatingSeason = false) => machine.advance(hour(number, { externalAir: air(outdoor), previousAir: air(indoor), heatingSeason })).unit.bypassOpen
    expect([open(1, 11, 23), open(2, 9, 23), open(3, 11, 21), open(4, 26, 25), open(5, 11, 25, true), open(6, 13, 25, true)]).toEqual([true, false, false, false, false, true])
  })
  it('gives an outlet with more extra air than in use the ducts of that larger flow, whatever area the project gives (Eqs. 760 and 761)', () => {
    // 0.05 m² for each of its 300 m³/h, and for the other outlet three quarters of 200 m²: 15 + 150.
    const side = (areaM2, ...extra) => ({ terminals: [terminal(100, 0, extra[0]), terminal(300, 0)], ducts: { leakageClass: 'A', areaM2, shareInHeatedVolume: 0.5, resistanceM2KPerW: 1 } })
    const by = (sides, extraVentilation) => ventilation(unitOf({ supply: sides, extract: sides, extraVentilation })).advance(hour(1)).unit
    const settings = { startHour: 22, endHour: 6, startsAboveC: 24, stopsBelowC: 21, smallestDifferenceK: 2, outdoorAboveC: 12 }
    const wide = by(side(200, 300), { when: 'SUMMER_NIGHTS', summer: settings, restOfYear: settings }), plain = by(side(165), 'NONE')
    expect(wide.extraVentilation).toBe(false)
    expect(wide.blown.fan).toBeCloseTo(plain.blown.fan, 9)
    expect(wide.supplied).toBeCloseTo(plain.supplied, 9)
  })
  it('stops its exchanger when the stale air would leave it below the limit, without a coil in every season (AMB-168)', () => {
    // Eq. 506 with stale air of 20 °C: 20 + (limit − 20) / 0.8 is 1.25 °C for 5, −5 for 0 and −11.25 for −5. Eq. 509 then leaves the fresh air as it is, and Eq. 497 the 20 W.
    const at = (outdoor, exchanger = {}, more = {}, rules) => ventilation(unitOf({ exchanger: { ...unitOf().exchanger, ...exchanger }, ...more }), {}, rules).advance(hour(1, { externalAir: air(outdoor), previousAir: air(20), ...more.now })).unit
    const limit = { frostLimitC: 5 }, plates = { electricalPowerW: 0 }, coil = { frostProtection: { staleAirAboveC: 5 } }
    for (const heatingSeason of [false, true]) expect(at(1, limit, { now: { heatingSeason } })).toMatchObject({ efficiency: 0, supplied: 1, electricityW: 20 })
    expect([at(1.5, limit), at(1, limit, {}, { runsInFrost: true })].map(({ supplied }) => supplied)).toEqual([16.3, 16.2].map(value => expect.closeTo(value, 9)))
    // Tableau 62: −5 °C for a rotary exchanger, which uses electricity, and 0 °C for plates.
    expect([at(-11), at(-11.5), at(-4.9, plates), at(-5.1, plates)].map(({ efficiency }) => efficiency)).toEqual([0.8, 0, 0.8, 0])
    // A coil warms the air in the heating season only. Outside it the exchanger stops, also closest to official results.
    expect(at(1, {}, { ...coil, now: { heatingSeason: true } })).toMatchObject({ efficiency: 0.8, supplied: expect.closeTo(1.25 + 0.8 * 18.75, 9) })
    expect(at(1, {}, coil, { runsInFrost: true })).toMatchObject({ efficiency: 0, supplied: 1 })
  })
  it('cools the fresh air with water in the stale air, only in warm rooms in the cooling season', () => {
    const machine = ventilation(unitOf({ evaporativeCooling: { roomsAboveC: 24 } }))
    const [cooled, cool, winter] = [hour(1), hour(2, { previousAir: air(23.9) }), hour(3, { coolingSeason: false })].map(now => machine.advance(now).unit)
    expect([cooled.evaporates, cool.evaporates, winter.evaporates]).toEqual([true, false, false])
    expect(cooled.stale).toBeLessThan(20)
    expect(() => ventilation(unitOf({ evaporativeCooling: { roomsAboveC: 24 }, precooling: { outdoorAboveC: 24, supplyC: 18, coilWaterC: 10 } }))).toThrow(/Eq. 388/)
    expect([cooled.electricityW > cool.electricityW, winter.electricityW]).toEqual([true, cool.electricityW])
    expect(cooled.supplied).toBeCloseTo(20 + 0.8 * (cooled.stale - 20), 10)
  })
  it('takes the grams of Eq. 476 for kilograms closest to official results, which cools far more (AMB-653)', () => {
    // 0.8 × 0.001 × exp(18.8161 − 4110.34 / (θ + 235)) kg/kg, and 2501000 / 1006 K for each kg/kg more. By hand, as the values of the text.
    const values = [[25, 0.01, [12.307950, 19.2622], [16.182921, 9.6287]], [22, 0.015, [15, 22], [13.455872, 25.8388]]]
    for (const [temperature, humidity, text, rule] of values) {
      for (const [by, [grams, cooled]] of [[undefined, text], ['OWN_HYPOTHESIS:EVAPORATION_AS_PRINTED', rule]]) {
        const behind = coolByEvaporation(temperature, humidity, by)
        expect(1000 * behind.humidityKgPerKg).toBeCloseTo(grams, 3)
        expect(behind.temperatureC).toBeCloseTo(cooled, 3)
      }
    }
    // The pump gives no water to air that comes out drier (Eq. 486).
    const humid = ventilation(unitOf({ evaporativeCooling: { roomsAboveC: 21 } }), {}, { evaporation: 'OWN_HYPOTHESIS:EVAPORATION_AS_PRINTED' })
    expect(humid.advance(hour(1, { previousAir: air(23, 1.2, 0.016) })).unit).toMatchObject({ evaporates: true, electricityW: 20 })
  })
  it('replaces its flow by the extra one, past the exchanger, until the rooms are cool', () => {
    const settings = { startHour: 21, endHour: 7, startsAboveC: 24, stopsBelowC: 22, smallestDifferenceK: 2, outdoorAboveC: 10 }
    const extra = { supply: { terminals: [terminal(1000, 0, 2000)], ducts: tight }, extract: { terminals: [terminal(1000, 0, 2000)], ducts: tight }, fans: { supply: fan(100, 0, 300), extract: fan(100, 0, 300) },
      extraVentilation: { when: 'SUMMER_NIGHTS', summer: settings, restOfYear: settings } }
    const machine = ventilation(unitOf(extra)), night = (number, previousOperativeC) => machine.advance(hour(number, { legalHour: 23, inUse: false, previousOperativeC })).unit
    const hours = [night(1, 23), night(2, 24.5), night(3, 23), night(4, 21.9), night(5, 23)]
    expect(hours.map(({ extraVentilation }) => extraVentilation)).toEqual([false, true, true, false, false])
    hours.forEach(({ blown }, i) => expect(blown.group).toBeCloseTo([0, 2000, 2000, 0, 0][i], 5))
    expect(hours[1]).toMatchObject({ bypassOpen: true, efficiency: 0, electricityW: 600 })
    // Closest to official results an exchanger without a bypass goes on, and uses its 20 W (AMB-654).
    const shut = { outdoorAboveC: 40, indoorAboveC: 40 }, bypassed = { ...unitOf().exchanger, bypass: { heatingSeason: shut, restOfYear: shut } }
    const [on, past] = [{}, { exchanger: bypassed }].map(own => ventilation(unitOf({ ...extra, ...own }), {}, { staysOnWithoutBypass: true }).advance(hour(1, { legalHour: 23, inUse: false })).unit)
    expect(on).toMatchObject({ bypassOpen: false, efficiency: 0.8, electricityW: 620 })
    expect(past).toMatchObject({ bypassOpen: true, efficiency: 0, electricityW: 600 })
    // Eq. 762: the season of the group counts, and not that of the machines that cool.
    const seasons = [[true, false], [false, true]].map(([coolingSeason, ownCoolingSeason]) => ventilation(unitOf(extra)).advance(hour(1, { legalHour: 23, inUse: false, coolingSeason, ownCoolingSeason })).unit.extraVentilation)
    expect(seasons).toEqual([false, true])
    // Eqs. 420 and 775: 3600 × 0.027e-3 × 50 × 250^0.667 m³/h leak at night too by our rule, half of them in the rooms (AMB-655). Not in an hour without air, and by the text not at night.
    const leaky = terminals => ({ terminals, ducts: { leakageClass: 'A', areaM2: 50, shareInHeatedVolume: 0.5, resistanceM2KPerW: 1 } }), sides = leaky([terminal(1000, 0, 800)]), leak = 193.224528
    const looseBy = rules => ventilation(unitOf({ ...extra, supply: sides, extract: sides }), {}, rules), loose = looseBy({ leaksWithExtra: true }), flows = [24.5, 21.9].map((previousOperativeC, i) => loose.advance(hour(i + 1, { legalHour: 23, inUse: false, previousOperativeC })).unit.blown)
    for (const [found, wanted] of [[flows[0].fan, 800 + leak], [flows[0].group, 800 + leak / 2], [flows[1].fan, 0], [looseBy().advance(hour(1, { legalHour: 23, inUse: false })).unit.blown.fan, 800]]) expect(found).toBeCloseTo(wanted, 4)
  })
})

describe('an air handling unit that blows air from the rooms in again (AMB-587)', () => {
  // It moves 1000 m³/h, of which 400 are fresh in use and 100 in empty hours. The rooms have 20 °C.
  const recirculation = { control: 'STANDARD', leastFreshAirUpToC: 10, allFreshAirAtC: 18 }, supply = { terminals: [{ ...terminal(1000, 100), freshFlowInUse: 400 }], ducts: tight }, extract = { terminals: [terminal(1000, 100)], ducts: tight }
  const again = (control = 'STANDARD', more = {}) => ventilation(unitOf({ supply, extract, fans: { supply: fan(0), extract: fan(0) }, recirculation: { ...recirculation, control }, ...more }))
  const at = (outdoor, changes = {}) => hour(1, { externalAir: air(outdoor), previousAir: air(20, 1.2, 0.01), ...changes })
  it.each([
    ['the least fresh air when it is cold', 'STANDARD', 5, 0.4, 18.8], // 0.6 × 20 + 0.4 × (5 + 0.8 × 15)
    ['more of it when it is milder', 'STANDARD', 14, 0.7, 19.16], // 0.4 + 0.6 × 4 / 8, and 0.3 × 20 + 0.7 × 18.8
    ['the least again above the second limit', 'STANDARD', 19, 0.4, 19.92],
    ['fresh air alone while that is colder than the rooms, when the control is optimised', 'OPTIMISED', 19, 1, 19.8],
    ['the least when it is warmer outdoors than in the rooms, with either control', 'OPTIMISED', 30, 0.4, 20.8]
  ])('takes %s', (_, control, outdoor, freshShare, supplied) => {
    const { unit, mechanical } = again(control).advance(at(outdoor))
    expect([unit.freshShare, unit.supplied, unit.blown.group]).toEqual([freshShare, supplied, 1000].map(value => expect.closeTo(value, 9)))
    expect(mechanical.supplyAir.humidityRatio).toBeCloseTo(freshShare * 0.006 + (1 - freshShare) * 0.01, 12)
  })
  it('also runs in an empty hour with a restart, or after one that needed heat, and then takes the least fresh air of empty hours', () => {
    const machine = again(), night = (number, changes) => machine.advance({ ...at(14, { inUse: false, ...changes }), hour: number }).unit
    const hours = [at(14), ...[{ neededBefore: true }, {}, { neededBefore: true }, { restarting: true }]].map((changes, i) => i ? night(i + 1, changes) : machine.advance(changes).unit)
    // The first empty hour follows one with people, so what that one needed does not count.
    expect(hours.map(({ blown }) => blown.group)).toEqual([1000, 100, 100, 1000, 1000])
    expect(hours.map(({ freshShare }) => freshShare)).toEqual([0.7, 1, 1, 0.1, 0.1].map(value => expect.closeTo(value, 9)))
  })
  it('blows in fresh air alone with extra ventilation, and its ducts then leak as at its full flow', () => {
    const settings = { startHour: 0, endHour: 23, startsAboveC: 18, stopsBelowC: 17, smallestDifferenceK: 2, outdoorAboveC: 10 }, side = { terminals: [{ ...terminal(1000, 0, 2000), freshFlowInUse: 400 }], ducts: tight }
    const machine = again('STANDARD', { supply: side, extract: side, extraVentilation: { when: 'ALWAYS', summer: settings, restOfYear: settings } })
    const [used, empty] = [true, false].map((inUse, i) => machine.advance({ ...at(14, { inUse }), hour: i + 1 }).unit)
    expect(used).toMatchObject({ extraVentilation: true, freshShare: 1 })
    expect(used.blown.fan).toBeGreaterThan(2000)
    expect(empty.blown).toEqual(used.blown)
  })
  it('gives the rooms the same air before it heats or cools when the temperature of its air follows their need (AMB-595)', () => {
    const own = again('OPTIMISED'), other = again('STANDARD', { recirculation: { ...recirculation, control: 'OPTIMISED', follows: 'TEMPERATURE' } })
    for (const [i, now] of [at(5), at(14), at(19, { inUse: false }), at(30)].entries()) expect(other.advance({ ...now, hour: i + 1 })).toEqual(own.advance({ ...now, hour: i + 1 }))
  })
  it('blows in the fresh air that people need when its flow follows their need, and more while water evaporates in warm rooms (AMB-595)', () => {
    const side = { terminals: [{ ...terminal(1000, 100), freshFlowInUse: 400 }], ducts: tight }, fans = { supply: { ...fan(500, 20), freshInUseW: 100 }, extract: { ...fan(500, 20), freshInUseW: 100 } }
    const variable = more => again('STANDARD', { supply: side, extract: side, fans, recirculation: { ...recirculation, follows: 'FLOW' }, exchanger: 'NONE', ...more })
    const plain = variable({}), wet = variable({ evaporativeCooling: { roomsAboveC: 23, flow: { startsAfterK: 1, overK: 2 } } })
    const hours = (machine, rooms) => rooms.map(([room, inUse], i) => machine.advance({ ...at(14, { inUse, previousAir: air(room, 1.2, 0.01) }), hour: i + 1 }).unit)
    const dry = hours(plain, [[26, true], [26, false]])
    expect(dry.map(({ blown, freshShare, electricityW }) => [blown.group, freshShare, electricityW])).toEqual([[400, 1, 200], [100, 1, 40]].map(row => row.map(value => expect.closeTo(value, 9))))
    // It rises from 24 °C to all at 26 °C, and falls from 25 °C to the least at 23 °C. Drawn out, half of the way is 700 m³/h.
    const drawn = hours(wet, [[23.5, true], [25, true], [26, true], [25.5, true], [24, true], [22.9, true], [26, false]]).map(unit => unit.drawn.group)
    ;[400, 700, 1000, 1000, 700, 400, 100].forEach((flow, i) => expect(Math.abs(drawn[i] - flow)).toBeLessThan(3))
    expect(() => variable({ fans: { supply: fan(500), extract: fan(500) } })).toThrow(/freshInUseW/)
    expect(() => variable({ evaporativeCooling: { roomsAboveC: 23 } })).toThrow(/startsAfterK/)
  })
  it('draws out of the rooms the mass that it blows in when its flow follows their need, whatever its outlets draw (AMB-595)', () => {
    const side = fresh => ({ terminals: [{ ...terminal(1000, 100), freshFlowInUse: fresh }], ducts: tight }), fans = { supply: { ...fan(500, 20), freshInUseW: 100 }, extract: { ...fan(500, 20), freshInUseW: 100 } }
    const { mechanical, unit } = again('STANDARD', { supply: side(400), extract: side(300), fans, recirculation: { ...recirculation, follows: 'FLOW' }, exchanger: 'NONE' }).advance(at(14))
    // Eq. 159: 400 m³/h of blown air, and as much mass at the 1.2 kg/m³ of the rooms. The unit itself still draws 300 m³/h (Eq. 451).
    expect(mechanical.extractFlow * 1.2).toBeCloseTo(400 * mechanical.supplyAir.density, 9)
    expect(unit.drawn.group).toBeCloseTo(300, 9)
  })
  // Worked out from the text alone (pp. 374 to 395) by somebody who had not seen the code. 0.2 m² of ducts outside lose 10 W/K and leak 0.086 m³/h. The coil has 8 °C.
  const mild = [air(5), 0.011], cold = [air(2, 1.2, 0.004), 0.009]
  it.each([
    ['heats for a part of the hour with more air', 'FLOW', { heatWh: 2000, coldWh: 0 }, { timeShare: 0.3782292682, heatW: 1833.0396553, coldW: 0, humidity: 0.009, fansW: 422.06673165, intoRoomsKgPerS: 0.33620686867 }, 35.660110482, mild],
    ['heats for the whole hour, with air above 60 °C,', 'FLOW', { heatWh: 14500, coldWh: 0 }, { timeShare: 1, heatW: 14342.781276, coldW: 0, humidity: 0.007, fansW: 820, intoRoomsKgPerS: 0.33697792708 }, 63.094131045, cold],
    ['cools the same air for the whole hour and dries it', 'TEMPERATURE', { heatWh: 0, coldWh: 1500 }, { timeShare: 1, heatW: 0, coldW: 2029.4949946, humidity: 0.010996942425, fansW: 820, intoRoomsKgPerS: 0.32428008626 }, 23.648436424],
    ['cools for a part of the hour with more air, and dries it', 'FLOW', { heatWh: 0, coldWh: 1500 }, { timeShare: 0.40428968881, heatW: 0, coldW: 2857.597392, humidity: 0.0085118434078, fansW: 438.74540084, intoRoomsKgPerS: 0.32478527723 }, 14.611545838]
  ])('%s when its %s follows the need of the rooms (AMB-658)', (_, follows, need, wanted, behindCoilC, [outdoor, humidity] = []) => {
    const heats = need.heatWh > 0, flow = follows === 'FLOW', coils = { heating: flow ? { supplyC: 35 } : {}, cooling: { coilWaterC: 6, ...(flow && { supplyC: 15 }) } }
    const side = ducts => ({ terminals: [{ ...terminal(1000, 100), freshFlowInUse: 400 }], ducts }), fans = { supply: { ...fan(500, 20), freshInUseW: 100 }, extract: { ...fan(300, 20), freshInUseW: 60 } }
    const machine = again('STANDARD', { supply: side({ leakageClass: 'C', areaM2: 0.2, shareInHeatedVolume: 0, resistanceM2KPerW: 0 }), extract: side(tight), fans, recirculation: { ...recirculation, follows, coils }, ductAmbientReductionFactor: 0.5 })
    const now = heats ? hour(1, { heatingSeason: true, coolingSeason: false, externalAir: outdoor, previousAir: air(20, 1.2, 0.01) }) : hour(1, { activeCooling: true, externalAir: air(30, 1.2, 0.012), previousAir: air(26, 1.2, 0.011) })
    const first = machine.advance(now), none = { heat: false, cold: false }, rooms = { ...need, meanC: heats ? 21 : 25, meanHumidity: heats ? humidity : 0.012 }, done = machine.work(first, now, rooms, none)
    for (const [key, value] of Object.entries({ ...wanted, behindCoilC })) expect({ ...done, ...(done.warm ?? done.cold) }[key], key).toBeCloseTo(value, value > 10 ? 5 : 9)
    // Heat or cold of the hour before makes it work for the whole hour, and it asks for nothing new without a need.
    expect(machine.work(first, now, { ...rooms, heatWh: 0, coldWh: 0 }, none)).toBeUndefined()
    expect(machine.work(first, now, { ...rooms, heatWh: 0, coldWh: 0 }, { heat: heats, cold: !heats })).toMatchObject({ timeShare: 1, heatW: 0, coldW: 0 })
  })
  // By the same person. The extract ducts, 50 m² outside, lose 10 W/K and leak in 21.5 m³/h, which has the density of the end of the hour before (Eq. 578): the rooms were at 16 °C and are at 23 °C.
  it('draws air in through its ducts at the density of the hour before while it works (AMB-658)', () => {
    const side = ducts => ({ terminals: [{ ...terminal(1000, 100), freshFlowInUse: 400 }], ducts }), fans = { supply: { ...fan(500, 20), freshInUseW: 100 }, extract: { ...fan(300, 20), freshInUseW: 60 } }
    const machine = again('STANDARD', { supply: side({ leakageClass: 'C', areaM2: 0.2, shareInHeatedVolume: 0, resistanceM2KPerW: 0 }), extract: side({ leakageClass: 'C', areaM2: 50, shareInHeatedVolume: 0, resistanceM2KPerW: 4.98 }), fans,
      recirculation: { ...recirculation, follows: 'FLOW', coils: { heating: { supplyC: 35 } } }, ductAmbientReductionFactor: 0.5 })
    const now = hour(1, { heatingSeason: true, coolingSeason: false, externalAir: air(5), previousAir: air(16, 1.2, 0.01) })
    const done = machine.work(machine.advance(now), now, { heatWh: 2000, coldWh: 0, meanC: 23, meanHumidity: 0.011 }, { heat: false, cold: false })
    for (const [key, value] of Object.entries({ timeShare: 0.36959001097, heatW: 1628.3715412, fansW: 416.53760702, intoRoomsKgPerS: 0.34042609944 })) expect(done[key], key).toBeCloseTo(value, value > 10 ? 5 : 9)
  })
  it('is a unit with fresh air alone when all of its air must be fresh', () => {
    const all = { terminals: [{ ...terminal(1000, 1000), freshFlowInUse: 1000 }], ducts: tight }, plain = { terminals: [terminal(1000, 1000)], ducts: tight }
    const [one, other] = [again('STANDARD', { supply: all, extract: plain }), ventilation(unitOf({ supply: plain, extract: plain }))].map(machine => machine.advance(at(5)))
    expect(one).toEqual(other)
  })
  it('needs its flows and limits, and no control by people', () => {
    expect(() => again('STANDARD', { supply: extract })).toThrow(/freshFlowInUse/)
    expect(() => again('OTHER')).toThrow(/control/)
    expect(() => again('STANDARD', { recirculation: { ...recirculation, allFreshAirAtC: 5 } })).toThrow(/no higher/)
    expect(() => again('STANDARD', { extract: { terminals: [{ ...terminal(1000, 100), control: 'PRESENCE' }], ducts: tight } })).toThrow(/p. 337/)
    expect(() => again('STANDARD', { recirculation: undefined })).toThrow(/needs recirculation/)
    const coiled = (follows, coils, more) => () => again('STANDARD', { recirculation: { ...recirculation, follows, coils }, ...more })
    expect(coiled(undefined, {})).toThrow(/follows/)
    expect(coiled('TEMPERATURE', { heating: { supplyC: 30 } })).toThrow(/supplyC/)
    expect(coiled('TEMPERATURE', { cooling: {} })).toThrow(/coilWaterC/)
    expect(coiled('TEMPERATURE', undefined, { preheating: { outdoorBelowC: 15, supplyC: 18 } })).toThrow(/pp. 380/)
    expect(coiled('TEMPERATURE', undefined, { humidifier: { by: 'EVAPORATION', humidity: 0.006 } })).toThrow(/Eq. 600/)
  })
})

describe('several balanced units for the same rooms (AMB-573)', () => {
  it('each treat their own air, and the rooms get the sum', () => {
    const plain = flow => ({ terminals: [terminal(flow, 0, 0)], ducts: tight }), settings = { startHour: 21, endHour: 7, startsAboveC: 24, stopsBelowC: 22, smallestDifferenceK: 2, outdoorAboveC: 10 }
    const strong = unitOf(), bare = unitOf({ exchanger: 'NONE', supply: plain(500), extract: plain(300), fans: { supply: fan(0), extract: fan(30, 0, 70) }, extraVentilation: { when: 'SUMMER_NIGHTS', summer: settings, restOfYear: settings } })
    const machine = ventilation(strong, { otherUnits: [bare] }), day = machine.advance(hour(1))
    // 1000 m³/h at 24 °C and 500 at 20, with densities that follow from 1.2 kg/m³ at 19 °C in dry air: the heat and the mass of both together.
    expect(day.units.map(({ supplied }) => supplied)).toEqual([expect.closeTo(24, 10), expect.closeTo(20, 10)])
    const [warm, cool] = [1000 / 297, 500 / 293], { supplyFlow, supplyAir, extractFlow } = day.mechanical
    expect(supplyAir.temperature).toBeCloseTo((24 * warm + 20 * cool) / (warm + cool), 10)
    expect(supplyFlow / (273 + supplyAir.temperature)).toBeCloseTo(warm + cool, 10)
    expect(supplyAir.humidityRatio).toBe(0.006)
    expect([extractFlow, day.fansW]).toEqual([1300, 50])
    // At night only the second has extra ventilation. Its fans run. The first stands still, but for the 20 W of its exchanger.
    const night = machine.advance(hour(2, { legalHour: 23, inUse: false }))
    expect(night.units.map(({ extraVentilation }) => extraVentilation)).toEqual([false, true])
    expect(night.fansW).toBe(90)
  })
  it('need a first unit, and names that differ', () => {
    expect(() => ventilation('NONE', { otherUnits: [unitOf()] })).toThrow(/beside the first one/)
    expect(() => ventilation(unitOf({ sharedAs: 'a' }), { otherUnits: [unitOf({ sharedAs: 'a' })] })).toThrow(/same name/)
  })
})

describe('air without a unit', () => {
  const none = 'NONE'
  it('adds up systems that only draw air out', () => {
    const extractOnly = [{ id: 'toilets', terminals: [terminal(90, 90)], ducts: tight, fan: fan(30, 30) }, { id: 'rooms', terminals: [terminal(600, 0)], ducts: tight, fan: fan(80) }]
    const machine = prepareOfficeVentilation({ unit: none, extractOnly, airingByHand: none })
    expect(machine.advance(hour(1))).toMatchObject({ mechanical: { kind: 'extraction-only', extractFlow: 690 }, fansW: 110, airingKgPerS: 0 })
    expect(machine.advance(hour(2, { inUse: false }))).toMatchObject({ mechanical: { extractFlow: 90 }, fansW: 30 })
  })
  it('divides one fan by the air of each group (Eq. 642)', () => {
    // By hand: 90 of 360 m³/h in use. Nobody draws air in empty hours, so the parts stay the same, or go to the one that does.
    const of = (inUse, empty) => ({ terminals: [terminal(inUse, empty)], ducts: tight })
    expect(fanOfGroup(fan(40, 20), [of(90, 0), of(270, 0)], 0)).toEqual({ inUseW: 10, whenEmptyW: 5 })
    expect(fanOfGroup(fan(40, 20), [of(90, 0), of(270, 50)], 0)).toEqual({ inUseW: 10, whenEmptyW: 0 })
  })
  it('lets 1.7 times the flow through windows that people open for fresh air', () => {
    // §6.2.3.2.3: 1.7 × 1500 m³/h × 1.2 kg/m³ = 0.85 kg/s
    const machine = prepareOfficeVentilation({ unit: none, extractOnly: [], airingByHand: { flowInUse: 1500, flowWhenEmpty: 0 } })
    expect(machine.advance(hour(1)).airingKgPerS).toBeCloseTo(0.85, 12)
    expect(machine.advance(hour(2, { inUse: false })).airingKgPerS).toBe(0)
  })
  it('refuses hours out of order and flows that are not there', () => {
    expect(() => ventilation(unitOf()).advance(hour(2))).toThrow(/expected 1, received 2/)
    expect(() => ventilation(unitOf({ supply: { terminals: [terminal(-1, 0)], ducts: tight } }))).toThrow(/flowInUse must be a finite number from 0/)
    expect(() => ventilation(unitOf({ supply: { terminals: [terminal(1000, 0, 2000)], ducts: tight } }))).toThrow(/extraFlow needs extraVentilation/)
  })
})

describe('shutters of offices in the adaptive period (Table 34)', () => {
  const closing = (pmType, etpLux, previousDayMaxOperativeC, usage = 3) => computeDhManualShutterRprot({ mode: 'TH_D', usage, pmType, gpmControl: 'manual', pmMotorized: false, hasSecondPM: false,
    etpLux, ioccGpm: etpLux === 0 ? -1 : 0, saisonGpm: 'summer', adaptiveComfortPeriod: true, previousDayMaxOperativeC, storeIsExterior: true, windSpeedMs: 0 }).rprot
  it('stay open as much as before in the night after a hot day, at least half, where a home closes 70 %', () => {
    expect(closing('volet', 0, 27)).toBe(0.3) // min(50 %, the 30 % of Th-BC)
    expect(closing('store_enroulable', 0, 27)).toBe(0.5)
    expect(closing('volet', 0, 27, 1)).toBe(0.7)
  })
  it('close 70 % at most in a restaurant at night, a blind too, and at least 60 % by day (AMB-646)', () => {
    // min(70 %, the 80 % of Th-BC) by hand, and the hot day of the specification, without people.
    for (const type of ['volet', 'store_enroulable']) expect([closing(type, 0, 27, 26), closing(type, 1000, 27, 27)]).toEqual([0.7, 0.6])
  })
  it('are down for at least 70 % in the empty rooms of the day after', () => expect(closing('volet', 1000, 27)).toBeGreaterThanOrEqual(0.7))
})

it('has the limit of category 1 at every hour, without the lower one of the night in homes', () => {
  // Eq. 2543: 0.33 × 24 + 20.8 = 28.72, and at most 26 + 2
  const limits = usage => calculateResidentialDhRawComfortInputs({ mode: 'TH_D', temperatureBasis: 'SITE_CORRECTED', groupId: 'group', usage,
    hourlyWeather: Array.from({ length: 8760 }, (_, i) => ({ endHour: i + 1, outdoorTemperature: 24 + 273.15 })),
    hourlyScenarios: Array.from({ length: 8760 }, (_, i) => ({ endHour: i + 1, zoneOccupied: true, occupiedCoolingSetpoint: 26 + 273.15 })) }).hourlyInputs.slice(4800, 4824)
  for (const { rawComfortTemperature } of limits(3)) expect(rawComfortTemperature - 273.15).toBeCloseTo(28, 9)
  expect(new Set(limits(1).map(({ rawComfortTemperature }) => Math.round(rawComfortTemperature - 273.15)))).toEqual(new Set([26, 28]))
})

describe('the highest DH allowed (annexe R.172-4, III.IV.3)', () => {
  const maximum = changes => calculateOfficeDhMaximum({ partId: 'office', permitDepositDate: '2025-01-17', climateZone: 'H2c', airConditioned: false, category: 1, ...changes })
  it.each([[{}, 1150], [{ airConditioned: true }, 1150], [{ climateZone: 'H3' }, 1150], [{ climateZone: 'H2d', airConditioned: true }, 2400], [{ category: 2 }, 2600]])('is, with %o, %i', (changes, value) => expect(maximum(changes).dhMaxRaw).toBe(value))
  it('is absent in category 3', () => expect(maximum({ category: 3 })).toBeUndefined())
  it('starts on 1 July 2022', () => expect(() => maximum({ permitDepositDate: '2022-06-30' })).toThrow(/2022-07-01/))
})

describe('a study', () => {
  const climate = loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year', id: 'invented' }, thD: { csv: weather({ hotSpell: true }), source: 'spec/year', id: 'invented' } })
  const compile = async changes => compileBioclimatic({ ...globalThis.structuredClone(office), officeEquipment: equipment, ...changes }, await climate), bare = async changes => compileBioclimatic({ ...globalThis.structuredClone(office), ...changes }, await climate)

  it('without equipment has the Bbio only, as before', async () => {
    const study = await bare()
    expect(study.preflight).toMatchObject({ bbio: { status: 'ready' }, dh: { status: 'unsupported' }, thc: { status: 'unsupported' } })
    const { bbio, dh } = await simulate(study)
    expect([bbio.status, dh]).toEqual(['computed', undefined])
  })
  it('with equipment has DH beside its maximum, and says why Cep is not there', async () => {
    const study = await compile({ officeEquipment: Object.fromEntries(Object.entries(equipment).filter(([name]) => name !== 'heating')), dhFiling: { permitDepositDate: '2025-03-21', category: 1 } })
    expect(study.preflight).toMatchObject({ dh: { status: 'ready' }, thc: { status: 'unsupported' } })
    const { dh, cep, limits } = await simulate(study, { indicators: ['dh', 'cep'] })
    expect(dh).toMatchObject({ status: 'computed', unit: '°C·h' })
    expect(limits.dh.value).toMatchObject({ dhMaxRaw: 1150, row: 'OFFICE_CATEGORY_1' })
    expect(cep).toMatchObject({ status: 'unsupported', reasons: [{ message: 'The Cep of offices needs their heating and their hot water.' }] })
  }, 30000)
  it('of a cooled office is calculated without its cooling (§13.5.3.1)', async () => {
    const cooled = globalThis.structuredClone(office)
    cooled.building.zones[0].isCooled = true
    const [with_, without] = await Promise.all([compile(cooled), compile({})].map(async study => (await simulate(await study, { indicators: ['dh'] })).dh))
    expect(with_.value).toBe(without.value)
    expect([with_.detail.coolingSwitchedOff, without.detail.coolingSwitchedOff]).toEqual([true, false])
  }, 30000)
  it('takes an entered daily inertia: that of class 3 in Tableau 53 gives the same as the class', async () => {
    const entered = globalThis.structuredClone(office), [group] = entered.building.zones[0].groups
    Object.assign(group, { inertiaClass: 0, customInertia: { Amq_surf: 2.5, Cmq_surf: 165 } })
    const [own, table] = await Promise.all([compile(entered), compile({})].map(async study => (await simulate(await study, { indicators: ['dh'] })).dh.value))
    expect(table).toBeGreaterThan(0)
    expect(own).toBe(table)
  }, 30000)
  it('needs the lamps of every room', async () => {
    const dark = globalThis.structuredClone(office)
    delete dark.building.zones[0].groups[0].roomLighting.locals[2].lamps
    expect((await compile(dark)).preflight.dh).toMatchObject({ status: 'unsupported', issues: [{ code: 'DH_EQUIPMENT_UNSUPPORTED', message: expect.stringContaining('installed lamps') }] })
  })
  it('refuses equipment that it does not understand', async () => {
    await expect(compile({ officeEquipment: { ...equipment, fans: 2 } })).rejects.toThrow(/officeEquipment.fans/)
    await expect(compile({ officeEquipment: { ...equipment, ventilation: {} } })).rejects.toThrow(/officeEquipment.ventilation/)
    await expect(bare({ dhFiling: { permitDepositDate: '2025-03-21', category: 1 } })).rejects.toThrow(/dhFiling/)
  })
})

