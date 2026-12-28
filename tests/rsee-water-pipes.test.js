// AMB-266: the hot-water pipes of a study file that run outside the heated volume, for Cep. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeZones } from 'libthbce2020'
import { codes, component, onOneBoiler, replaced, run, sharedPump } from './rsee-homes.js'

/** Four flats on two heat pumps for the building. `lengths` are those outside the heated volume, for each flat. The space 7 has b = 0.8. */
const flats = (lengths, space) => {
  let flat = 0
  const xml = replaced(sharedPump(4), /<l_hvc_2nd_e>0</g, () => `<l_hvc_2nd_e>${lengths[flat++] ?? 0}<`)
  return space === undefined ? xml : replaced(xml, /(<Distribution_Groupe_ECS>)/g, `$1<Id_Et>${space}</Id_Et>`)
}
const read = xml => { const found = importRseeEnergy(xml); expect(codes(found.blockers)).toEqual([]); return found }
const pipeOf = xml => component(read(xml).declaration, 'heat-pump').system.secondary.outsidePipe

describe('hot-water pipes outside the heated volume', () => {
  it('are those of the mean home, with the space that the file names', () => {
    expect(pipeOf(flats([]))).toBe('NONE')
    // 6 + 2 + 0 + 0 m for four homes.
    expect(pipeOf(flats([6, 2]))).toEqual({ length: 2, bufferThermalCoefficient: 1 })
    expect(pipeOf(flats([6, 2], 7))).toEqual({ length: 2, bufferThermalCoefficient: 0.8 })
    // The loss follows the volume of water: a pipe of twice the diameter counts four times, at the diameter of the first record.
    let flat = 0
    const wide = replaced(flats([6, 2]), /<d_int_2nd_e>([\d.]+)</g, (text, value) => flat++ === 1 ? `<d_int_2nd_e>${2 * value}<` : text)
    expect(pipeOf(wide)).toEqual({ length: 3.5, bufferThermalCoefficient: 1 })
    expect(codes(read(flats([6])).approximated)).toEqual(expect.arrayContaining(['WATER_PIPES_OUTSIDE', 'OUTDOOR_PLANT']))
  })

  it('lose heat to that space in each hour with a draw, which only Cep counts (Eqs. 1730 and 1733)', async () => {
    const [without, outdoors] = await Promise.all([[], [40]].map(lengths => run(read(flats(lengths)).declaration)))
    expect(outdoors.dh.value).toBe(without.dh.value)
    expect(outdoors.cep.value).toBeGreaterThan(without.cep.value)
    const { pipeInternalDiameter: diameter } = component(read(flats([40])).declaration, 'heat-pump').system.secondary, litres = 10 * Math.PI * diameter ** 2 / 4 * 1000
    let draws = 0
    outdoors.hours.energy.forEach(({ ecsWaterWh, ecsPipeLossWh, outdoorC }, i, hours) => {
      const more = ecsPipeLossWh - without.hours.energy[i].ecsPipeLossWh
      if (i === 0) return
      // Three cold plugs of the pipe from 53 °C down to the outdoor air, and two thirds of that when the hour before had a draw too. The loss of the loop stays.
      expect(more).toBeCloseTo(ecsWaterWh > 0 ? 1.163 * litres * (53 - outdoorC) * 3 * (hours[i - 1].ecsWaterWh > 0 ? 2 / 3 : 1) : 0, 6)
      if (more > 0) draws++
    })
    expect(draws).toBeGreaterThan(1000)
  }, 120000)

  it('stop Cep when a value is missing, and a declaration needs a real pipe', () => {
    const blockers = xml => codes(importRseeEnergy(xml).blockers)
    expect(blockers(flats([6], 99))).toEqual(['HOT_WATER_PIPES_OUTSIDE'])
    const { declaration } = read(flats([6]))
    for (const outsidePipe of [undefined, { length: -1, bufferThermalCoefficient: 1 }, { length: 2 }, { length: 2, bufferThermalCoefficient: 1.2 }, { length: 2, bufferThermalCoefficient: 1, place: 'roof' }]) {
      component(declaration, 'heat-pump').system.secondary.outsidePipe = outsidePipe
      expect(() => compileDeclaration(declaration, undefined), JSON.stringify(outsidePipe)).toThrow()
    }
  })

  it('belong to the zone that has them', () => {
    const { zones } = importRseeZones(onOneBoiler(flats([6, 2]), replaced(replaced(sharedPump(4), '<Is_Traversant>1<', '<Is_Traversant>0<'), '<Delta_trav_surv>1<', '<Delta_trav_surv>0<')))
    expect(zones.map(({ declaration }) => component(declaration, 'heat-pump').system.secondary.outsidePipe)).toEqual([{ length: 2, bufferThermalCoefficient: 1 }, 'NONE'])
  })
})
