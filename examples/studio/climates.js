// Names of the bundled climates. The warming levels are those of the French reference trajectory
// for adaptation (TRACC): warming of metropolitan France since pre-industrial times.
import { L } from './i18n.js'

export const climateNames = () => ({
  now: L('Aujourd’hui · relevés 2000–2018', 'Today · records 2000–2018'),
  '2c': L('France à +2 °C · vers 2030', 'France at +2 °C · around 2030'),
  '27c': L('France à +2,7 °C · vers 2050', 'France at +2.7 °C · around 2050'),
  '4c': L('France à +4 °C · vers 2100', 'France at +4 °C · around 2100')
})
