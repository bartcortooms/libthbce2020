// Years of several studies that run side by side, hour by hour: the groups of a zone (AMB-230, AMB-233) two zones on one plant (AMB-220) or beside one sunlit space (AMB-371), or the zones of several buildings on one (AMB-256).
import { simulateBeside, type OtherZone, type SimulationOptions } from './simulate.js'
import type { Study } from './study.js'
import type { Report } from './report.js'
import type { GroupOfZone, YearTogether } from './method/authoring/residential-composed-evaluation.js'
import type { ZoneOnPlant } from './method/core/thermal-model/zones-on-one-plant.js'
import { ConsumerInputError } from './method/composition/consumer-input.js'
import type { GroupInZone } from './method/simulation/shared-zone-dh.js'
import { withInvariantViolationScope } from './method/validation/invariants/invariant-violation-log.js'

type ResultOf<Year extends 'dh' | 'thc' | 'officeDh' | 'officeThc'> = Awaited<ReturnType<GroupOfZone[Year]>>
type Member<Result> = Parameters<YearTogether<Result>>[0]
interface Arrived<Result> { readonly group: GroupInZone<Result>, readonly resolve: (result: Result) => void, readonly reject: (error: unknown) => void }

/** The year of the DH, or that of the consumption. */
export type YearName = 'Th-D' | 'Th-C'
/** Who run side by side, and how. */
interface Together {
  readonly word: 'group' | 'zone' | 'member' | 'building'
  readonly ids: readonly string[]
  readonly homes: readonly number[]
  /** The number of the building of each, where a plant serves several. */
  readonly buildings?: readonly number[]
  /** Runs the years of all of them, hour by hour. */
  readonly run: <Result>(years: readonly GroupInZone<Result>[], name: YearName) => Result[] | Promise<Result[]>
}
const anotherFailed = (word: Together['word']) => new ConsumerInputError({ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: [word === 'member' ? 'zones' : `${word}s`],
  message: word === 'group' ? 'Another group of this zone cannot be calculated. The groups share their air, so none of them has a result.'
    : word === 'zone' ? 'The other zone of this building cannot be calculated. They share a boiler, a heat pump or a sunlit space, so neither has a result.'
      : word === 'member' ? 'Another group of this building cannot be calculated. The building needs all of them, so none has a result.'
      : 'Another zone of these buildings cannot be calculated. They share what heats them, so none of them has a result.' })

/** Where the years wait until all are there. When one cannot come, none has a result. */
class Meeting<Result> {
  readonly #arrived = new Map<number, Arrived<Result>>()
  #missing = false
  #failed: number | undefined
  constructor(private readonly name: YearName, private readonly all: Together) {}

  join(index: number): YearTogether<Result> {
    return ({ within, ...member }: Member<Result>) => new Promise((resolve, reject) => {
      const groupId = this.all.ids[index]!
      this.#arrived.set(index, { resolve, reject, group: { ...member, groupId, homes: this.all.homes[index]!, ...(this.all.buildings && { building: this.all.buildings[index]! }),
        within: body => {
          try { return within(() => withInvariantViolationScope(`${this.name} annual year, ${this.all.word === 'group' || this.all.word === 'member' ? 'group' : 'zone'} ${groupId}`, body)) } catch (error) { this.#failed = index; throw error }
        } } })
      void this.#go()
    })
  }

  /** Tells the others that a study ended. If its year never came, they need not wait for it. */
  left(index: number): void {
    if (this.#arrived.has(index)) return
    this.#missing = true
    void this.#go()
  }

  async #go(): Promise<void> {
    const waiting = [...this.#arrived.values()]
    if (this.#missing) {
      for (const { reject } of waiting) reject(anotherFailed(this.all.word))
      return
    }
    if (waiting.length < this.all.ids.length) return
    try {
      const inOrder = this.all.ids.map((_, i) => this.#arrived.get(i)!)
      const results = await this.all.run(inOrder.map(({ group }) => group), this.name)
      results.forEach((result, i) => { inOrder[i]!.resolve(result) })
    } catch (error) {
      for (const [i, { reject }] of this.#arrived) reject(this.#failed === undefined || this.#failed === i ? error : anotherFailed(this.all.word))
    }
  }
}

export interface BesideOthers extends Pick<OtherZone, 'season' | 'panels' | 'spaces'>, Pick<GroupOfZone, 'airMachines'> { readonly plant?: ZoneOnPlant }

/** One year of all studies side by side. */
export async function yearsTogether(studies: readonly Study[], asked: Omit<SimulationOptions, 'onProgress'>, { groupOf, beside, progressOf, ...all }: Together & {
  readonly groupOf: (i: number) => Pick<GroupOfZone, 'adultsPerM2' | 'flats' | 'office'>, readonly beside: (i: number) => BesideOthers, readonly progressOf: (i: number) => SimulationOptions['onProgress'] }): Promise<Report[]> {
  const dh = new Meeting<ResultOf<'dh'>>('Th-D', all), thc = new Meeting<ResultOf<'thc'>>('Th-C', all), officeDh = new Meeting<ResultOf<'officeDh'>>('Th-D', all), officeThc = new Meeting<ResultOf<'officeThc'>>('Th-C', all)
  return Promise.all(studies.map(async (study, i) => {
    try {
      const onProgress = progressOf(i)
      const { airMachines, ...others } = beside(i)
      return await simulateBeside(study, onProgress === undefined ? asked : { ...asked, onProgress }, { ...others, group: { ...groupOf(i), ...(airMachines && { airMachines }), dh: dh.join(i), thc: thc.join(i), officeDh: officeDh.join(i), officeThc: officeThc.join(i) } })
    } finally { for (const meeting of [dh, thc, officeDh, officeThc]) meeting.left(i) }
  }))
}

/**
 * All years end an hour before one of them starts the next, so the own seasons of each are known in time and no year is repeated (AMB-233).
 * `besides` names those that share a generation with each, and `cooled` those that one machine cools with it.
 */
export function seasonsTogether(besides: readonly (readonly number[])[], cooled: readonly (readonly number[])[]) {
  const own: boolean[][] = besides.map(() => []), cooling: boolean[][] = besides.map(() => [])
  const of = (all: readonly boolean[][], i: number, others: readonly number[]) => ({ own: all[i]!, others: (hour: number) => others.some(k => all[k]![hour] === true) })
  return { own, of: (i: number) => besides[i]!.length ? { season: { ...of(own, i, besides[i]!), ...(cooled[i]!.length && { cooling: of(cooling, i, cooled[i]!) }) } } : {} }
}
