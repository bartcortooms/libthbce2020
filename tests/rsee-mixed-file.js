// Homes and offices in one building of a study file. Invented: the flats and the offices of other tests, side by side.
import { joined, replaced, sharedGas, tied } from './rsee-homes.js'
import { boilerOffice, electricOffice } from './rsee-office-file.js'
import { cutOf } from './rsee-office-groups-file.js'

export const dated = text => replaced(text, '</Simu>', '<Date_depot_PC>2025-02-01</Date_depot_PC></Simu>')
const electric = dated(electricOffice), [parking] = electric.match(/<Parking_Collection>.*<\/Parking_Collection>/s)
export const withoutTaps = text => replaced(text, '<Distribution_Intergroupe_Chaud_Collection>', '<Distribution_Intergroupe_ECS_Collection></Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_Chaud_Collection>')
export const offices = withoutTaps(electric)
export const flats = tied(2)
/** The same offices in two groups. */
export const officesInGroups = cutOf(offices, offices.match(/<Groupe>.*?<\/Groupe>/s)[0], [0.25, 0.75])
/** The offices beside some homes of one zone. */
export const besideOffices = (homes, own = offices) => replaced(joined(homes, own), '<Batiment_Collection>', () => parking + '<Batiment_Collection>')
export const mixed = besideOffices(flats)
/** The same with one heater for both. */
export const onOneHeater = replaced(mixed, '<Id_Gen>105<', `<Id_Gen>${flats.match(/<Generation><Index>(\d+)</)[1]}<`)
/** Flats with boilers, a heat network or heat pumps that also heat these offices, whose own plant goes. */
export const onOnePlant = (homes = sharedGas(4), own = boilerOffice()) => replaced(replaced(joined(homes, own.includes('<Distribution_Intergroupe_ECS_Collection>') ? own : withoutTaps(own)), /<Generation><Index>105<.*?<\/Generation>/s, ''), /<Id_Gen>105</g, '<Id_Gen>7<')
/** Offices beside flats that have two zones already: theirs is the third. */
export const besideTwoZones = homes => besideOffices(homes).replace(/<Zone><Index>2<(?=\/Index>(?:(?!<Zone>).)*<Usage>3<)/s, '<Zone><Index>3<')
const outputZone = (index, dh, max) => `<Sortie_Zone_D><Index>${index}</Index><Sortie_Groupe_D_Collection><Sortie_Groupe_D><Index>1</Index><O_NbDegresHeures>${dh}</O_NbDegresHeures><O_NbDegresHeures_max>${max}</O_NbDegresHeures_max></Sortie_Groupe_D></Sortie_Groupe_D_Collection></Sortie_Zone_D>`
/** With a DH of each part and a Cep of the building, as a study prints them. */
export const withResults = file => replaced(file, '</Sortie_Projet>', () => `<Sortie_Batiment_C_Collection><Sortie_Batiment_C><Index>1</Index><O_Cep_annuel>70</O_Cep_annuel><O_Cep_Max>85</O_Cep_Max><O_Cep_nr_annuel>70</O_Cep_nr_annuel><O_Cep_nr_Max>75</O_Cep_nr_Max></Sortie_Batiment_C></Sortie_Batiment_C_Collection><Sortie_Batiment_D_Collection><Sortie_Batiment_D><Index>1</Index><Sortie_Zone_D_Collection>${outputZone(1, 900, 1250)}${outputZone(2, 640, 1150)}</Sortie_Zone_D_Collection></Sortie_Batiment_D></Sortie_Batiment_D_Collection></Sortie_Projet>`)
