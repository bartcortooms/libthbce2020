// The figures the regulation judges, named once for the whole page.
// A plain name leads. The regulatory name and the unit always stay beside it.
import { L } from './i18n.js'
import { state } from './store.js'

export const computed = measure => measure?.status === 'computed'

export const indicators = () => ({
  bbio: { name: L('Besoin du bâti', 'Building need'), short: 'Bbio', term: 'bbio', unit: 'points', digits: 1, view: 'balance',
    judges: L('ce que la maison demande, avant tout équipement', 'what the house asks for, before any equipment') },
  dh: { name: L('Inconfort d’été', 'Summer discomfort'), short: 'DH', term: 'dh', unit: '°C·h', digits: 0, view: 'summer',
    judges: L('la chaleur ressentie en été, sans climatisation', 'how hot it feels in summer, without air conditioning') },
  cep: { name: L('Énergie primaire', 'Primary energy'), short: 'Cep', term: 'cep', unit: L('kWhep/m²·an', 'kWhep/m²·yr'), digits: 1, view: 'energy',
    judges: L('l’énergie consommée, comptée à sa source', 'the energy used, counted at its source') },
  cepNr: { name: L('Part non renouvelable', 'Non-renewable share'), short: 'Cep,nr', term: 'cepnr', unit: L('kWhep/m²·an', 'kWhep/m²·yr'), digits: 1, view: 'energy',
    judges: L('la même, sans la part renouvelable', 'the same, without the renewable share') },
  finalEnergy: { name: L('Énergie achetée', 'Energy bought'), short: L('énergie finale', 'final energy'), term: 'final', unit: L('kWh/an', 'kWh/yr'), digits: 0, view: 'energy',
    judges: L('ce qui passe au compteur, sans plafond', 'what crosses the meter, no ceiling') }
})

/** Name with its regulatory acronym, for a sentence or a list. */
export const fullName = item => item.name + ' (' + item.short + ')'

/** The three ceilings come first. The method level adds the two figures behind Cep. */
export function shownKeys(run = state.run) {
  if (run?.shell) return ['bbio']
  return state.level === 1 ? ['bbio', 'dh', 'cep'] : ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']
}
