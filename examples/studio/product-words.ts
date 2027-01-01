// What a house of the visitor says of its products, in the words of the settings and of a comparison.
import { L, inFull, n } from './i18n.ts'
import { groundOf } from './own-ground.ts'
import { sharesOf } from './exchanger.ts'
import { exchangerOf, machineOf, productQuestions } from './own-machine.ts'
import type { Answer } from './own.ts'
import { answerName } from './wrong-setting.ts'
import type { EnergyCurves, Inputs, Run } from './types.ts'

/** The machine on outdoor air as its data sheet was given, or nothing while the page assumes all of it. */
export function sheetWords(inputs: Inputs) {
  const { values, given } = machineOf(inputs)
  if (!given) return undefined
  const certified = values.airProof === 'certified',
    fr = certified ? 'certifié' : 'déclaré',
    en = certified ? 'certified' : 'declared'
  const [cop, kw, split, splitKw] = [
    [values.airCop, 2],
    [values.airKw, 1],
    [values.splitCop, 2],
    [values.splitKw, 1]
  ].map(([value, digits]) => n(value, digits))
  switch (inputs.heat) {
    case 'pump':
      return L(`radiateurs, COP ${cop} ${fr} à 7/35 °C, ${kw} kW`, `radiators, ${en} COP ${cop} at 7/35 °C, ${kw} kW`)
    case 'floor':
      return L(
        `eau à 35 °C dans le plancher, COP ${cop} ${fr}, ${kw} kW`,
        `water at 35 °C in the floor, ${en} COP ${cop}, ${kw} kW`
      )
    default: {
      const said = !values.splitCop
          ? L('COP par défaut de la méthode', 'default COP of the method')
          : values.splitProof === 'certified'
            ? L(`COP ${split} certifié à 7/20 °C`, `certified COP ${split} at 7/20 °C`)
            : L(`COP ${split} déclaré à 7/20 °C`, `declared COP ${split} at 7/20 °C`),
        rest =
          inputs.heat === 'air-living'
            ? L(', et des radiateurs électriques dans les autres pièces', ', and electric heaters in the other rooms')
            : ''
      return L(`split de ${splitKw} kW, ${said}`, `${splitKw} kW split, ${said}`) + rest
    }
  }
}
/** The exchanger in short: what is announced of it, and what is counted without a certificate. */
export function exchangerShort(inputs: Inputs) {
  const { values, keys, given } = exchangerOf(inputs),
    { announced, counted } = sharesOf(values)
  if (values.exchanger === 'certified')
    return given < keys.length
      ? L(`échangeur certifié, ${n(announced, 1)} % supposés`, `certified exchanger, ${n(announced, 1)}% assumed`)
      : L(`échangeur certifié à ${n(announced, 1)} %`, `exchanger certified at ${n(announced, 1)}%`)
  return L(
    `échangeur annoncé à ${n(announced, 0)} %, compté à ${n(counted, 0)} %`,
    `exchanger announced at ${n(announced, 0)}%, counted at ${n(counted, 0)}%`
  )
}
/** What the method counts where the exchanger of this house has no certificate, or nothing where it has one. */
export function exchangerWords(inputs: Inputs) {
  const { announced, counted } = sharesOf(exchangerOf(inputs).values)
  return announced === counted
    ? null
    : L(
        `Sans certificat, la méthode ne compte que ${n(counted, 0)} %, même si le fabricant annonce ${n(announced, 0)} % (annexe III, éq. 398).`,
        `Without a certificate the method counts only ${n(counted, 0)}%, even if the maker announces ${n(announced, 0)}% (Annexe III, Eq. 398).`
      )
}
/** Another value of a product, or nothing where the answer is something else or no longer asked. */
export function productChange(key: string, before: Inputs, after: Inputs) {
  const name = key as Answer
  if (!productQuestions.includes(name)) return undefined
  const products = [before, after].map(inputs => [groundOf(inputs), machineOf(inputs), exchangerOf(inputs)])
  if (!products.flat().some(({ keys }) => (keys as Answer[]).includes(name))) return undefined
  const [from, to] = products.map(here => {
    const value = Object.assign({}, ...here.map(({ values }) => values))[name] as number | string
    if (typeof value === 'string') return value === 'certified' ? L('oui', 'yes') : L('non', 'no')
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
