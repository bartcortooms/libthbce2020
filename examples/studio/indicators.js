// The figures the regulation judges, named once for the whole page.
// A plain name leads. The regulatory name and the unit always stay beside it.
import { distancesToMaxima } from '../../dist/index.js'
import { L } from './i18n.js'

export const computed = measure => measure?.status === 'computed'

export const indicators = () => ({
  bbio: { name: L('Besoin du bâti', 'Building need'), short: 'Bbio', term: 'bbio', unit: 'points', digits: 1,
    judges: L('ce que la maison demande, avant tout équipement', 'what the house asks for, before any equipment') },
  dh: { name: L('Inconfort d’été', 'Summer discomfort'), short: 'DH', term: 'dh', unit: '°C·h', digits: 0,
    judges: L('la chaleur en trop l’été, sans climatisation', 'the excess heat in summer, without air conditioning') },
  cep: { name: L('Énergie primaire', 'Primary energy'), short: 'Cep', term: 'cep', unit: L('kWhep/m²·an', 'kWhep/m²·yr'), digits: 1,
    judges: L('l’énergie consommée, comptée à sa source', 'the energy used, counted at its source') },
  cepNr: { name: L('Part non renouvelable', 'Non-renewable share'), short: 'Cep,nr', term: 'cepnr', unit: L('kWhep/m²·an', 'kWhep/m²·yr'), digits: 1,
    judges: L('la même énergie, sans la part renouvelable', 'the same energy, without the renewable share') },
  finalEnergy: { name: L('Énergie achetée', 'Energy bought'), short: L('énergie finale', 'final energy'), term: 'final', unit: L('kWh/an', 'kWh/yr'), digits: 0,
    judges: L('ce qui passe au compteur, sans plafond', 'what crosses the meter, no ceiling') }
})

/** Name with its regulatory acronym, for a sentence or a list. */
export const fullName = item => item.name + ' (' + item.short + ')'

/** Which ceilings a run has, and which of them it exceeds. */
export function verdict(run) {
  const maxima = distancesToMaxima(run.report)
  const judged = ['bbio', 'dh', 'cep', 'cepNr'].filter(key => maxima[key])
  return { maxima, judged, over: judged.filter(key => maxima[key].above) }
}
