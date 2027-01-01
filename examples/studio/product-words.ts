// What a house of the visitor says of its products, in the words of the settings and of a comparison.
import { L, inFull, n } from './i18n.ts'
import { groundOf } from './own-ground.ts'
import { machineOf, productQuestions } from './own-machine.ts'
import type { Answer } from './own.ts'
import { answerName } from './wrong-setting.ts'
import type { EnergyCurves, Inputs, Run } from './types.ts'

/** The machine on outdoor air as its data sheet was given, or nothing while the page assumes all of it. */
export function sheetWords(inputs: Inputs) {
  const { values, given } = machineOf(inputs)
  if (!given) return undefined
  const [cop, kw, split, splitKw] = [
    [values.airCop, 2],
    [values.airKw, 1],
    [values.splitCop, 2],
    [values.splitKw, 1]
  ].map(([value, digits]) => n(value, digits))
  switch (inputs.heat) {
    case 'pump':
      return L(
        `radiateurs, COP ${cop} certifié à 7/35 °C, ${kw} kW`,
        `radiators, certified COP ${cop} at 7/35 °C, ${kw} kW`
      )
    case 'floor':
      return L(
        `eau à 35 °C dans le plancher, COP ${cop} certifié, ${kw} kW`,
        `water at 35 °C in the floor, certified COP ${cop}, ${kw} kW`
      )
    default: {
      const said = !values.splitCop
          ? L('COP par défaut de la méthode', 'default COP of the method')
          : L(`COP ${split} à 7/20 °C`, `COP ${split} at 7/20 °C`),
        rest =
          inputs.heat === 'air-living'
            ? L(', et des radiateurs électriques dans les autres pièces', ', and electric heaters in the other rooms')
            : ''
      return L(`split de ${splitKw} kW, ${said}`, `${splitKw} kW split, ${said}`) + rest
    }
  }
}
/** Another value of a product, or nothing where the answer is something else or no longer asked. */
export function productChange(key: string, before: Inputs, after: Inputs) {
  const name = key as Answer
  if (!productQuestions.includes(name)) return undefined
  const both = [before, after],
    product = (inputs: Inputs) =>
      [groundOf(inputs), machineOf(inputs)].find(({ keys }) => (keys as Answer[]).includes(name))
  if (!both.some(product)) return undefined
  const [from, to] = both.map(inputs => {
    const { values } = Object.hasOwn(groundOf(inputs).values, key) ? groundOf(inputs) : machineOf(inputs)
    const value = (values as Partial<Record<Answer, number>>)[name]!
    return value ? inFull(value, 2) : L('par défaut', 'default')
  })
  return `${answerName(name)} ${from} → ${to}`
}
/** The share of the heat that the rooms asked for and never got, from 0 to 1: what an hour leaves over and the next one drops. */
export function missedHeat({ owed, carried, given }: EnergyCurves) {
  let missed = 0,
    all = 0
  for (let hour = 0; hour < owed.length; hour++) {
    missed += Math.max(0, owed[hour] - (carried[hour + 1] ?? 0))
    all += given[hour]
  }
  return missed / (missed + all)
}
/** Said where a heat pump is too small for the house: the calculation then buys less, which looks like a better house. */
export function tooSmall(inputs: Inputs, run: Run | undefined) {
  const { keys } = machineOf(inputs),
    curves = run?.curves.energy
  if (!curves || !keys.length || inputs.heat === 'air-living') return null
  const share = missedHeat(curves)
  return share < 0.01
    ? null
    : L(
        `La pompe est trop petite pour cette maison : dans le calcul, ${n(100 * share, 0)} % de la chaleur demandée n’arrive jamais. Le Cep paraît donc trop bon.`,
        `The heat pump is too small for this house: in the calculation ${n(100 * share, 0)}% of the heat asked for never comes. So Cep looks too good.`
      )
}
