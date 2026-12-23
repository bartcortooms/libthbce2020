// Names of the bundled climates. The warming levels are those of the French reference trajectory
// for adaptation (TRACC): warming of metropolitan France since pre-industrial times.
import { L } from './i18n.ts'
import type { Future } from './types.ts'

export const climateNames = (): Record<Future, string> => ({
  now: L('Aujourd’hui · relevés 2000–2018', 'Today · records 2000–2018'),
  '2c': L('France à +2 °C · vers 2030', 'France at +2 °C · around 2030'),
  '27c': L('France à +2,7 °C · vers 2050', 'France at +2.7 °C · around 2050'),
  '4c': L('France à +4 °C · vers 2100', 'France at +4 °C · around 2100')
})
export const climateShort = (): Record<Future, string> => ({
  now: '',
  '2c': L('climat à +2 °C', '+2 °C climate'),
  '27c': L('climat à +2,7 °C', '+2.7 °C climate'),
  '4c': L('climat à +4 °C', '+4 °C climate')
})
