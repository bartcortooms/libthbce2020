// Two of our own hypotheses about open windows: the height of a house as its study file has it, and windows towards an unheated space (AMB-238). All values are invented.
import { describe, expect, it } from 'vitest'
import {
  compile, compileBioclimatic, compileDeclaration, declaration, exampleHouse, exportRsee, importRsee, simulate, siteOf, teachingClimate,
  withBbioProfile, withComfortProfile, withEnergyProfile
} from 'libthbce2020'
import { bufferWindowsOf } from '../dist/method/core/ventilation/opening-hypotheses.js'
import { resolveOpeningStackHeight } from '../dist/method/core/ventilation/opening-stack-height.js'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { flatsOf } from './flats-fixture.js'
import { groupedFlats, syntheticRsee } from './rsee-fixture.js'

const height = 'hypotheses:opening-height', toBuffer = 'hypotheses:buffer-windows'
const climate = teachingClimate(siteOf(exampleHouse('electric')))
const electric = () => declaration(compile(exampleHouse('electric'), climate))
const groupsOf = ({ building }) => building.zones.flatMap(zone => zone.groups)
/** Bbio, DH or the final energy of a declaration, with a profile for that calculation alone. */
const profiled = { bbio: withBbioProfile, dh: withComfortProfile, finalEnergy: withEnergyProfile }
const figure = async (saved, key, profile) => {
  const report = await simulate(profiled[key](compileDeclaration(globalThis.structuredClone(saved), climate), profile), { indicators: [key] })
  return key === 'finalEnergy' ? report.finalEnergy.detail.annual : report[key].value
}
const bbioOf = async (saved, profile) =>
  (await simulate(withBbioProfile(compileBioclimatic(globalThis.structuredClone(saved), teachingClimate(siteOf(saved))), profile), { indicators: ['bbio'] })).bbio.value

/** Half of what a window can open, and the other half as a window of its own towards an unheated space. */
function halved(saved, windowId, written = true) {
  const copy = globalThis.structuredClone(saved), { building } = copy
  const { id, groupId, area, orientation, inclination, noiseZone = building.noiseZone, ...window } = building.envelope.windows.find(({ id }) => id === windowId)
  building.envelope.windows.find(each => each.id === id).aouvMaxFraction = window.aouvMaxFraction / 2
  if (written) groupsOf(copy).find(group => group.id === groupId).windowsToUnheatedSpaces = [{ id: id + '-buffer', area, orientation, inclination, aouvMaxFraction: window.aouvMaxFraction / 2, noiseZone }]
  return copy
}

describe('the opening height of a house in a study file', () => {
  const study = (usage, metres, flag = 1) => importRsee(syntheticRsee({ buildings: [{ exact: true, usage, dwellings: usage }] })
    .replace('<Def_Httf>0<', `<Def_Httf>${flag}<`).replace('<Httf>1.5<', `<Httf>${metres}<`)).declaration
  const heightOf = (usage, input, hypotheses) => resolveOpeningStackHeight(usage, { id: 'g', openingStackHeight: input }, hypotheses)

  it('goes with the declaration only where the text does not use it', () => {
    const [input] = groupsOf(study(1, 2.5)).map(group => group.openingStackHeight)
    expect(input).toEqual({ kind: 'GENERAL', heightInFile: 2.5 })
    for (const [usage, metres] of [[1, 1.5], [2, 2.5], [2, 12]]) expect(groupsOf(study(usage, metres))[0].openingStackHeight).toEqual({ kind: 'GENERAL' })
    const rules = { heightAsEntered: true, bufferWindows: false }
    expect([undefined, { ...rules, heightAsEntered: false }, rules].map(each => heightOf(1, input, each))).toEqual([1.5, 1.5, 2.5])
    // Flats, and a house without a file.
    expect(heightOf(2, input, rules)).toBe(1.5)
    expect(heightOf(1, { kind: 'GENERAL' }, rules)).toBe(1.5)
    expect(() => heightOf(1, { kind: 'GENERAL', heightInFile: 16 })).toThrow(/heightInFile/)
  })

  it('gives in every calculation what the same height gives where the text lets it be entered', async () => {
    const saved = electric(), entered = electric()
    groupsOf(saved)[0].openingStackHeight = { kind: 'GENERAL', heightInFile: 3 }
    groupsOf(entered)[0].openingStackHeight = { kind: 'OFFICIAL_INPUT_FILE', enteredHttf: 3 }
    for (const key of ['bbio', 'dh', 'finalEnergy']) {
      const [published, plain, compared, wanted] = [await figure(saved, key, 'published'), await figure(electric(), key, 'published'), await figure(saved, key, height), await figure(entered, key, 'published')]
      expect(published, key).toEqual(plain)
      expect(compared, key).toEqual(wanted)
      expect(compared, key).not.toEqual(published)
    }
  }, 120000)

  it('is kept in an exported file', () => {
    const saved = study(1, 2.5)
    expect(exportRsee(saved).xml).toContain('<Httf>2.5</Httf>')
  })
})

describe('windows that open towards an unheated space', () => {
  it('come from the study file with their opening share and noise class, and only when they open', () => {
    const windows = change => groupsOf(importRsee(change(syntheticRsee())).declaration)[0].windowsToUnheatedSpaces
    // Bay 5 of the invented file is the one towards the garage: 2 m², east.
    const bay = edit => xml => xml.replace(/<Baie>(?:(?!<\/Baie>)[^])*<Id_Et>7<[^]*?<\/Baie>/, edit)
    const found = windows(bay(text => text.replace(/<Baie_ouvrable>\d/, '<Baie_ouvrable>1').replace(/<Rouv_Max>[^<]*/, '<Rouv_Max>0.3').replace(/<Exp_BR>\d/, '<Exp_BR>2')))
    expect(found).toEqual([{ id: expect.stringContaining('bay-5'), area: 2, orientation: 'E', inclination: 90, aouvMaxFraction: 0.3, noiseZone: 'BR2' }])
    expect(windows(bay(text => text.replace(/<Baie_ouvrable>\d/, '<Baie_ouvrable>0')))).toBeUndefined()
  })

  it('add their area to that of the other windows, in every calculation', async () => {
    const saved = electric(), { id } = saved.building.envelope.windows.find(({ aouvMaxFraction }) => aouvMaxFraction > 0)
    for (const key of ['bbio', 'dh', 'finalEnergy']) {
      const whole = await figure(saved, key, 'published'), half = await figure(halved(saved, id, false), key, 'published')
      expect(await figure(halved(saved, id), key, 'published'), key).toEqual(half)
      const [compared, wanted] = [await figure(halved(saved, id), key, toBuffer), whole].map(value => typeof value === 'number' ? [value] : [value.finalEnergy ?? value].flatMap(each => Object.values(each).filter(Number.isFinite)))
      expect(wanted.length, key).toBeGreaterThan(0)
      compared.forEach((value, i) => expect(value, key).toBeCloseTo(wanted[i], 6))
      expect(half, key).not.toEqual(whole)
    }
  }, 180000)

  it('leave the hours of DH their windows, and count in the air of the group', async () => {
    const saved = electric(), { id } = saved.building.envelope.windows.find(({ aouvMaxFraction }) => aouvMaxFraction > 0)
    const run = async (declared, hours) => simulate(withComfortProfile(compileDeclaration(declared, climate), toBuffer), { indicators: ['dh'], hours })
    const [whole, half, alone] = [await run(saved, 'all'), await run(halved(saved, id), 'all'), await run(halved(saved, id))]
    expect(half.dh.value).toBe(alone.dh.value)
    const glazed = half.hours.comfort[0].bays.map(({ bayId }) => bayId)
    expect(glazed).toContain(id)
    expect(glazed).not.toContain(id + '-buffer')
    // The two halves open as the one window does.
    const area = ({ hours }) => Math.max(...hours.comfort.map(({ openingAreaM2 }) => openingAreaM2 ?? 0))
    expect(area(whole)).toBeGreaterThan(0)
    expect(area(half)).toBeCloseTo(area(whole), 9)
  }, 120000)

  it('are divided among the homes of a building, as its other windows are', async () => {
    const saved = flatsOf(electric(), 4), { id } = saved.building.envelope.windows.find(({ aouvMaxFraction }) => aouvMaxFraction > 0)
    expect(await figure(halved(saved, id), 'dh', toBuffer)).toBeCloseTo(await figure(saved, 'dh', 'published'), 6)
  }, 60000)

  it('do the same in groups that share the air of a zone', async () => {
    const { grouped, usual, cold } = groupedFlats(), saved = importRsee(grouped([usual, cold])).declaration
    const { id } = saved.building.envelope.windows.find(({ aouvMaxFraction, pmType }) => aouvMaxFraction > 0 && !pmType)
    const whole = await bbioOf(saved, 'published'), half = await bbioOf(halved(saved, id, false), 'published')
    expect(await bbioOf(halved(saved, id), 'published')).toBe(half)
    expect(await bbioOf(halved(saved, id), toBuffer)).toBeCloseTo(whole, 8)
    expect(half).not.toBe(whole)
  }, 120000)

  it('air a home whose other windows are all fixed', async () => {
    const open = electric(), fixed = electric(), { dh, thc } = fixed.installation.house
    const south = open.building.envelope.windows[0]
    for (const saved of [open, fixed]) saved.building.envelope.windows.forEach((window, i) => { if (i || saved === fixed) window.aouvMaxFraction = 0 })
    for (const part of [open.installation.house.dh, open.installation.house.thc]) {
      part.bayOpenings.bayIds = [south.id]
      if (part.bayOpenings.initialTemperatureOnlyRatios) part.bayOpenings.initialTemperatureOnlyRatios = [{ bayId: south.id, ratio: 0 }]
    }
    dh.bayOpenings = thc.bayOpenings = 'NONE'
    groupsOf(fixed)[0].windowsToUnheatedSpaces = [{ id: 'to-garage', area: south.area, orientation: south.orientation, inclination: 90, aouvMaxFraction: electric().building.envelope.windows[0].aouvMaxFraction, noiseZone: 'BR1' }]
    thc.initialCheckpoint.state.openingStates = []
    open.installation.house.thc.initialCheckpoint.state.openingStates = open.installation.house.thc.initialCheckpoint.state.openingStates.filter(({ bayId }) => bayId === south.id)
    expect(await figure(fixed, 'bbio', toBuffer)).toBeCloseTo(await figure(open, 'bbio', 'published'), 8)
    expect(await figure(fixed, 'dh', toBuffer)).toBeCloseTo(await figure(open, 'dh', 'published'), 6)
  }, 120000)

  it('are refused with a value that no window has', () => {
    const one = { id: 'w', area: 2, orientation: 'S', inclination: 90, aouvMaxFraction: 0.4, noiseZone: 'BR1' }, rules = { heightAsEntered: false, bufferWindows: true }
    const read = (...windows) => bufferWindowsOf({ id: 'g', windowsToUnheatedSpaces: windows }, rules)
    expect(read(one)).toEqual([one])
    for (const wrong of [{ area: 0 }, { inclination: 120 }, { aouvMaxFraction: 1.2 }, { noiseZone: 'BR4' }]) expect(() => read({ ...one, ...wrong })).toThrow(/windowsToUnheatedSpaces/)
    expect(() => read(one, one)).toThrow(/own id/)
  })
})

it('has both rules in the calculation closest to official results, for all three figures', () => {
  for (const key of ['bbio', 'dh', 'cep']) expect(rulesOfProfile(key, 'closest'), key).toEqual(expect.arrayContaining(['HOUSE_HEIGHT_AS_ENTERED', 'WINDOWS_TO_UNHEATED_SPACES']))
})
