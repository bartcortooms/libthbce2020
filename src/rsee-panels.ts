// The solar panels on a building in a study file (Annexe III §§12.3 and 12.4, AMB-225).
import { assessBuildingPhotovoltaicInstallation, type BuildingPhotovoltaicInstallation, type PhotovoltaicField } from './method/core/generation/photovoltaic-field.js'
import { file, type Reading } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** In the order of p. 1349. */
const technologies = ['MONOCRYSTALLINE_SILICON', 'MULTICRYSTALLINE_SILICON', 'CDTE', 'CIS', 'AMORPHOUS_SILICON', 'OTHER']
/** Valeur_Declaree_Defaut, as Tableau 418 (p. 1819) gives its codes for the panels of a water heater (AMB-225). */
const statuses = ['SOURCE_DEFAULT', 'DECLARED', 'JUSTIFIED', 'CERTIFIED']
/** Type_Confinement, in the order of p. 1351 and with the codes of p. 1820. */
const backs = ['FREE_BACK', 'CONFINED_BACK', 'OTHER']

const coded = (records: Records, node: XmlNode, name: string, values: readonly string[]) => values[records.number(node, name) ?? -1]

/** AMB-413: the six loads that the text asks for (p. 1354), with 20 % when there are seven values. The file does not name its loads. */
const loads = [0.05, 0.1, 0.25, 0.5, 0.75, 1], sevenLoads = [0.05, 0.1, 0.2, 0.25, 0.5, 0.75, 1]
function curveOf(records: Records, node: XmlNode) {
  const values = (records.text(node, 'ValeurRefCourbe') ?? '').trim().split(/\s+/).map(Number), at = values.length === 6 ? loads : values.length === 7 ? sevenLoads : undefined
  return at && { kind: 'MEASURED_CURVE', points: at.map((loadRatio, i) => ({ loadRatio, efficiency: values[i] })) }
}

/** An inverter: Type_CourbeRend 0 nothing known, 1 its European efficiency. A measured curve is refused in homes, because the file does not say at which loads. */
function inverterOf(records: Records, node: XmlNode, inverterId: string, curves: boolean) {
  const efficiency = [{ kind: 'NO_INFORMATION' }, { kind: 'EUROPEAN', etaEu: records.amount(node, 'n_EU') }, curves ? curveOf(records, node) : undefined][records.number(node, 'Type_CourbeRend') ?? -1]
  // 1 entered, in W. 2 the default.
  const acNominalPower = [undefined, { kind: 'DECLARED', valueW: records.amount(node, 'Pac_Onduleur') }, { kind: 'SOURCE_DEFAULT' }][records.number(node, 'Valeur_Declaree_Defaut_Pac_Onduleur') ?? -1]
  return efficiency && acNominalPower && { inverterId, acNominalPower, efficiency }
}

/** The equal panels behind an inverter, or undefined when something is missing. The library has one such field for each inverter. */
function fieldOf(records: Records, node: XmlNode, number: number, curves: boolean): PhotovoltaicField | undefined {
  const panels = records.list(node, 'Capteur_PV_Collection', 'Capteur_PV'), [panel] = panels
  if (panels.length !== 1 || !panel || records.any(panel, 'Masque_Collection')) return undefined
  const status = coded(records, panel, 'Valeur_Declaree_Defaut', statuses), amount = (name: string) => records.amount(panel, name)
  const inverter = inverterOf(records, node, `inverter-${number}`, curves)
  if (!status || !inverter) return undefined
  // AMB-373: a data sheet writes the change of power, which is negative. The text has the loss (Tableau 327).
  const lossPerKelvin = (name: string) => { const written = records.number(panel, name); return written === undefined ? undefined : Math.abs(written) }
  const valued = (key: string, name: string, read = amount) => status === 'SOURCE_DEFAULT' ? { status } : { status, [key]: read(name) }
  return {
    fieldId: `panels-${number}`, moduleKind: 'PHOTOVOLTAIC_MODULES', technology: coded(records, panel, 'Type_Techno_Capteur', technologies), moduleCount: amount('Nb_capteurs_PV'),
    peakPower: { status, valueW: amount('Pc') }, temperatureCoefficient: valued('perKelvin', 'Mu', lossPerKelvin), noct: valued('valueC', 'NOCT'), moduleSunlitAreaM2: amount('S'),
    rearConfinement: coded(records, panel, 'Type_Confinement', backs), tiltDeg: amount('Beta'), azimuthDeg: ((records.number(panel, 'Alpha') ?? Number.NaN) % 360 + 360) % 360, farMasks: { kind: 'NO_FAR_MASK', source: file }, inverter
  } as unknown as PhotovoltaicField
}

/** The panels of the building for its `homes` homes, 'NONE', or undefined after naming what is in the way. */
export function panelsOf({ records, mapped, approximated, blockers, flats, homes: together }: Reading, homes: number, curves = false): BuildingPhotovoltaicInstallation | 'NONE' | undefined {
  // The panels of a project are shared out by what each building uses (Eq. 2525), so the only one has them all (AMB-682). A row of houses is calculated as its mean house.
  const ofProject = records.any(records.input, 'PV_install_Collection'), onBuilding = records.any(records.building, 'PV_install_Collection')
  if (ofProject && (onBuilding || records.list(records.input, 'Batiment_Collection', 'Batiment').length !== 1)) return void blockers.add('ELECTRICITY_PRODUCTION')
  if (!ofProject && !onBuilding) return 'NONE'
  if (!flats && together > 1) return void blockers.add('ELECTRICITY_PRODUCTION')
  const installs = records.list(ofProject ? records.input : records.building, 'PV_install_Collection', 'PV_install')
  const inverters = installs.flatMap(item => records.list(item, 'Onduleur_PV_Collection', 'Onduleur_PV')), fields = inverters.map((node, i) => fieldOf(records, node, i + 1, curves))
  const installation = { kind: 'BUILDING_PHOTOVOLTAIC', attribution: ofProject ? 'PROJECT_OF_ONE_BUILDING' : 'BUILDING_SUPPORTED', gridConnection: 'GRID_CONNECTED', buildingPermit: 'IN_BUILDING_PERMIT', ...(homes > 1 ? { homes } : {}), fields }
  if (fields.includes(undefined) || assessBuildingPhotovoltaicInstallation(installation).length) return void blockers.add('SOLAR_PANEL_VALUES')
  mapped.add('SOLAR_PANELS', fields.length)
  if (inverters.some(node => records.list(node, 'Capteur_PV_Collection', 'Capteur_PV').some(panel => (records.number(panel, 'Mu') ?? 0) < 0))) approximated.add('SOLAR_PANEL_LOSS_SIGN')
  approximated.add('SOLAR_PANEL_READING')
  return installation as BuildingPhotovoltaicInstallation
}
