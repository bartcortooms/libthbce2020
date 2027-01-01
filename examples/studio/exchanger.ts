// The exchanger of a ventilation with heat recovery: what the visitor knows of its certificate, and what the method counts.
// Where it comes from: docs/studio/equipment.md, "The certificate of your heat recovery".
import type { Vent } from './types.ts'

export interface ExchangerAnswers {
  /** Without a certificate the maker's own word is all there is. */
  exchanger: 'declared' | 'certified'
  /** The heat recovered by the certificate, in %. */
  recovered: number
}
export type ExchangerKey = keyof ExchangerAnswers
type Said = Partial<ExchangerAnswers>
export const exchangerQuestions: readonly ExchangerKey[] = ['exchanger', 'recovered']

/** What the exchanger of the library's example is declared to recover, in %. */
const announced = 75
export const exchangerValues = ({ exchanger = 'declared', recovered = announced }: Said): ExchangerAnswers => ({
  exchanger,
  recovered
})
/** The percentage is asked of a certificate only: declared, every exchanger above 62.5 % counts the same. */
export const exchangerKeys = (vent: Vent, said: Said): ExchangerKey[] =>
  vent !== 'recovery' ? [] : said.exchanger === 'certified' ? ['exchanger', 'recovered'] : ['exchanger']
/** What is announced, and what the calculation counts of it, in % (Annexe III, Eqs. 396 and 398). */
export const sharesOf = ({ exchanger, recovered }: ExchangerAnswers) =>
  exchanger === 'certified'
    ? { announced: recovered, counted: recovered }
    : { announced, counted: Math.min(0.8 * announced, 50) }

interface Recovering {
  exchanger?: { efficiencyStatus: string; efficiency: number; reference: string }
}
/** Puts a certificate in a ventilation with an exchanger, in place. Without one it stays what it was. */
export function certify(ventilation: object, said: Said) {
  const { exchanger } = ventilation as Recovering
  if (!exchanger || said.exchanger !== 'certified') return
  Object.assign(exchanger, {
    efficiencyStatus: 'CERTIFIED',
    efficiency: exchangerValues(said).recovered / 100,
    reference: exchanger.reference + ' · Atelier — certificate entered by the visitor'
  })
}
