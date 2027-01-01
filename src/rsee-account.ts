// Accounting for an imported study file: which elements of the thermal input were read, which
// are known and deliberately not used, and which the importer does not recognise.
//
// Nothing here lists what the importer reads. The importer reads through a Ledger, which records
// every element it hands out, so "read" is what the import of this file actually touched. What
// was not touched is looked up in `inventory`, the fields known to be of no use to the Th-B
// calculation of a house, each under a note code with a stated effect. A name found in neither
// place is reported as unrecognised. A field the importer starts or stops reading therefore
// moves by itself, and a field nobody has examined can only end up in the unrecognised list.
import { roomsOf, saidOf } from './rsee-office.js'
import type { XmlNode } from './rsee-xml.js'

export type RseeNeed = 'heating' | 'cooling' | 'lighting'
/**
 * Whether a report line can change a Th-B result (Bbio and the heating, cooling and lighting needs).
 * `none`: it cannot. `direction-known`: it can, and `direction` says which need and which way.
 * `direction-unknown`: it can, and the sign of the change is not established.
 */
export type RseeEffect = 'none' | 'direction-known' | 'direction-unknown'
/** How this calculation's need stands against the one of the engine which wrote the file. */
export type RseeDirection = Partial<Record<RseeNeed, 'higher' | 'lower'>>

interface Classified { readonly effect: RseeEffect, readonly direction?: RseeDirection }
const none: Classified = { effect: 'none' }
const unknown: Classified = { effect: 'direction-unknown' }
const known = (direction: RseeDirection): Classified => ({ effect: 'direction-known', direction })

// The effect of every report line on the Th-B results, by code. Section, table, figure and equation
// numbers are those of Annexe III. A code missing here does not compile.
export const effects = {
  // Read and carried as written.
  SITE: none, TWO_ZONES: none, ZONES_JOINED: none, GROUP: none, SEVERAL_DWELLINGS: none, SEVERAL_GROUPS: none, HALL_GROUP: none, FLATS: none, OPAQUE: none, BUFFER_SURFACES: none, BAYS: none, PROTECTIONS: none, AUTOMATIC_PROTECTIONS: none, VENETIAN_BLINDS: none, AUTOMATIC_VENETIAN_BLINDS: none,
  // AMB-441: every loss, gain, leak and opening of a surface is in proportion to its area.
  NO_AREA: none,
  // AMB-446: Tableau 42 applies to windows that people open.
  NOISE_CLASS_UNUSED: none,
  // AMB-448: half a degree at most.
  TILT_ROUNDED: unknown,
  NEAR_MASKS: none, GLARE_SCREENS: none, BRIDGES: none, SUNLIT_SPACE: none,
  // AMB-246: the file has no usable airflow, or its indicator says that there are no blinds beside factors with them. The other reading is possible.
  SUNLIT_SPACE_AIR: unknown, SUNLIT_SPACE_BLINDS: unknown,
  // AMB-605: 0 m² divides by zero in Eq. 125, and Tableau 14 does not have 180°. Another program may read them in another way.
  SUNLIT_SPACE_FLOOR: unknown, SUNLIT_SPACE_FACE_DOWN: unknown,
  // §5.4.3.3 uses no volume and no fixed factor b of such a space.
  SUNLIT_SPACE_UNUSED: none,
  // §5.6.3.3.3: the engine multiplies a permeability measured by sampling by 1.2, as the import does.
  PERMEABILITY_SAMPLING: none,
  // AMB-572: the default of the method, where the file asks for it.
  PERMEABILITY_DEFAULT: none,
  // AMB-600: the protection is carried, with the most open class that Tableau 40 has for one.
  PROTECTION_AIR_CLASS: none,
  // §3.1.3.4 corrects the weather by altitude class, to the height the declaration carries.
  ALTITUDE_CLASS: none,
  // AMB-232: the values are those of the file, so the file's engine used the same.
  LATER_PERMIT: none,
  // AMB-191: the 36 heights are those of the sectors of Figure 10.
  FAR_MASKS: none, FLAT_BAY_HORIZON: none,
  // Eqs. 291–292 use the vegetated solar factor during the vegetation period. Its sign against the ordinary one is the file's.
  GREEN_SURFACE: unknown,
  // The sun, daylight and opening of such a bay in the buffer-space model are not carried.
  BUFFER_BAY: unknown,
  // Figure 44 closes an automatic shutter on winter nights and, in an empty house, on summer days.
  // A manual one (Figure 35) does neither: more heat is lost at night and more sun enters in summer.
  // The same holds for a Venetian blind whose control cannot be read: Figure 46 closes it on winter nights and summer days and opens it on winter days, Figure 41 does each in part.
  AUTOMATIC_PROTECTION: known({ heating: 'higher', cooling: 'higher' }),
  VENETIAN_SETTINGS: known({ heating: 'higher', cooling: 'higher' }),
  // Tableau 33 gives the settings no conventional value: those of the file's engine are not known.
  AUTOMATIC_SETTINGS_SUPPLIED: unknown, VENETIAN_LIMITS_ASSUMED: unknown,
  AUTOMATIC_MATRIX: unknown,
  // §5.13: an automatic opening follows its own parameters, not the occupants' rule of Figure 62.
  AUTOMATIC_OPENING: unknown,
  // Tableau 22 fixes a single-family house as through-ventilated in winter, whatever the file says.
  WINTER_TRAVERSANCE: none,
  WINTER_CROSSING_CONTRADICTED: unknown,
  // AMB-442: the engine of the file may have used the whole height, or 1.5 m.
  OPENING_HEIGHT_LIMIT: unknown,
  // A common height offset of one zone with one group.
  ZONE_BASE_HEIGHT: none,
  // §5.21.3: sequential and annual inertia are not taken into account in Th-B.
  LONG_INERTIA: none,
  // A mask removed lets more sun reach the surface.
  DECIDUOUS_MASK: known({ heating: 'lower', cooling: 'higher' }),
  FAR_VERTICAL_MASK: known({ heating: 'lower', cooling: 'higher' }),
  OPAQUE_NEAR_MASK: known({ heating: 'lower', cooling: 'higher' }),
  // §5.18.3: a thermal bridge without geometry has neither mask nor buffer space. A surface facing an
  // unheated space which is not sunlit receives no sun.
  SUNLESS_MASK: none,
  // An automatic blind whose control cannot be read and that has no slats at 45°. Figure 46 lowers it on every summer day. Without it more sun enters.
  // In winter it is lowered at night only, so the heating need depends on its U-value.
  VENETIAN_BLIND: known({ cooling: 'higher' }),
  // A blind or a second protection removed: more sun and daylight, and another night U-value.
  VENETIAN_SLATS: unknown, UNKNOWN_PROTECTION: unknown, SECOND_PROTECTION: unknown,
  // §6.1.3 and §8.1.3.1.1: Bbio uses a conventional ventilation system and a conventional emitter.
  EQUIPMENT: none,
  // The lighting records describe non-residential rooms. A dwelling has the conventional lighting.
  ARTIFICIAL_LIGHTING: none,
  // The ceiling is a limit, not a result of the Th-B calculation.
  BBIO_CEILING: none,
  IDENTITY: none, LIFE_CYCLE: none,
  // §8.5.1: restart programming applies to a consumption calculation only. The rest is energy accounting.
  CEP_ONLY: none,
  RUN_OPTIONS: none,
  // AMB-445: switches at 0, places of files, and the 53 °C of Tableau 278, which Th-B does not use and DH and Cep take anyway.
  RUN_SWITCHES: none, RUN_PATHS: none, WATER_PIPE_TEMPERATURE: none,
  // Tableau 43 (summer cross-ventilation of a house), §6.1.3 (constant hygiene airflow), and fields
  // which only say where an operand came from.
  NOT_AN_OPERAND: none,
  UNUSED_VALUES: none,
  NEUTRAL_VALUES: none,
  // AMB-165: the inlets belong to the ventilation of the project, which Bbio replaces by a conventional one
  // (Annexe II, pp. 36, 93 and 94). A described house leaves them out of its Bbio in the same way.
  AIR_INLETS: none,
  // Eq. 800 shifts the cooling setpoint where ceiling fans exist.
  CEILING_FANS: unknown,
  // §5.6.3.3.3 raises a measured permeability by 0.3 m³/(h·m²) while works remain. It is not carried: no file examined asks for it.
  PERMEABILITY_FLAGS: unknown,
  // AMB-241: the file does not say what the reduction of the missing space is.
  BRIDGE_SPACE_MISSING: unknown,
  // AMB-242: the sum of the leaks is that of Eq. 150. Their division over façades and roof can differ.
  AIRTIGHTNESS_MEAN: unknown,
  // §5.13.3.2.4, Tableau 44: a default ratio by type of opening. Whether the ratio written beside it is the operand is not established.
  OPENING_RATIO_DEFAULT: unknown,
  // Tableau 35 lists the variable. No rule using it is carried.
  PASSING_ROOM_BAY: unknown,
  // The rooms and the flows of offices. AMB-361: another airflow in the file than that of the method. AMB-362: parts of the floor as written.
  // AMB-470: no study of offices with several groups has been compared.
  OFFICE_GROUPS_NOT_COMPARED: unknown,
  // AMB-471: no study of a school has been compared.
  SCHOOL_NOT_COMPARED: unknown,
  // AMB-500, AMB-483 and AMB-662: no study of a sports hall, a canteen or a restaurant has been opened. AMB-505: a hall whose windows the file may have marked wrongly.
  SPORTS_HALL_NOT_COMPARED: unknown, CANTEEN_NOT_COMPARED: unknown, RESTAURANT_NOT_COMPARED: unknown, USE_NOT_COMPARED: unknown, HALL_WITHOUT_DAYLIGHT: unknown, HALL_WINDOWS: none, NO_LARGE_ROOM: unknown,
  // AMB-471: one study of higher education has been compared, for its Bbio.
  TEACHING_ONE_STUDY: unknown,
  // AMB-363: 50 lux instead of 500 gives less light and more heating. The other value may hold, for a permit before or after 1 May 2026.
  OFFICE_ROOMS: none, OFFICE_AIRFLOW: none, OFFICE_AIRFLOW_DIFFERS: unknown, LIGHT_SHARES: unknown, MEETING_ROOM_LIGHT: unknown, MEETING_ROOM_50_LUX: unknown,
  // Latitude and longitude only place the sun of a teaching climate. A conventional year has its own solar angles.
  COORDINATES: none,
  // Eq. 365 and Eq. 834 leave the first hour unspecified: the two calculations may start apart.
  INITIAL_STATE: unknown
} as const satisfies Record<string, Classified>

export type RseeCode = keyof typeof effects

/** One line of the import report. `count` is the number of file elements concerned. */
export interface RseeNote {
  readonly code: string
  readonly count?: number
  readonly message: string
  /** Whether this line can change a Th-B result. */
  readonly effect: RseeEffect
  /** For `direction-known`: this calculation's need against that of the file's engine. */
  readonly direction?: RseeDirection
  /** The fields concerned, as `Parent/Name`, when the line was established by the accounting. */
  readonly fields?: readonly string[]
}

/** Content of the thermal input which the importer does not know. Never silently skipped. */
export interface RseeUnrecognised {
  /** `value`: a value outside the ones known for a field which is read or checked. */
  readonly kind: 'element' | 'attribute' | 'value'
  /** `Parent/Name`, `Parent/Name/@attribute` or `Parent/Name=value`. */
  readonly name: string
  readonly count: number
}

export interface RseeCoverage {
  /** Elements of the thermal input the importer read for this building. */
  readonly read: number
  /** Elements known and deliberately not used. A whole unused record counts once. */
  readonly unused: number
  /** Elements, attributes and values which are not recognised. */
  readonly unrecognised: number
}

export class Notes {
  private readonly lines = new Map<RseeCode, { count: number, counted: boolean, message: string, fields: Set<string> }>()
  add(code: RseeCode, message: string, count?: number, field?: string) {
    let line = this.lines.get(code)
    if (line) line.count += count ?? 0
    else this.lines.set(code, line = { count: count ?? 0, counted: count !== undefined, message, fields: new Set() })
    if (field) line.fields.add(field)
  }

  /** What every zone says for itself, one after another in the same line. */
  append(code: RseeCode, message: string, count?: number) {
    const line = this.lines.get(code)
    if (line) line.message += ' ' + message
    this.add(code, message, count)
  }

  has(code: RseeCode) { return this.lines.has(code) }

  list(): RseeNote[] {
    return [...this.lines].map(([code, { count, counted, message, fields }]) => ({ code, ...(counted ? { count } : {}), message,
      ...effects[code], ...(fields.size ? { fields: [...fields].sort() } : {}) }))
  }
}

interface Unused {
  readonly code: RseeCode
  /** The whole record is left out, whatever it holds. An empty one is not reported. */
  readonly subtree?: true
  /** The values with which nothing is lost. Another value is flagged or reported as unrecognised. */
  readonly neutral?: readonly string[]
  readonly flagged?: Readonly<Record<string, RseeCode>>
}

const unused = (code: RseeCode, names: string): [string, Unused][] => names.split(/\s+/).filter(Boolean).map(name => [name, { code }])
const records = (code: RseeCode, names: string): [string, Unused][] => names.split(/\s+/).filter(Boolean).map(name => [name, { code, subtree: true }])
const neutral = (name: string, values: string, flagged?: Record<string, RseeCode>): [string, Unused][] =>
  [[name, { code: 'NEUTRAL_VALUES', neutral: values.split(' '), ...(flagged ? { flagged } : {}) }]]
/** AMB-447: whether two values are the same text or the same number, so 0.0 and 0,0 are 0. An empty field is not 0. */
const sameValue = (known: string, value: string): boolean => known === value || (value !== '' && Number(known) === Number(value.replace(',', '.')))
/** Fields that are accepted with one value only, under a line of their own. */
const only = (code: RseeCode, value: string, names: string): [string, Unused][] => names.split(/\s+/).filter(Boolean).map(name => [name, { code, neutral: [value] }])

// Known and deliberately not used, as `Parent/Name`. `*` stands for any parent and `Projet` for the
// root of the thermal input. A field the importer reads on some elements only (the closed U-value
// of a bay without shutter) is listed for the elements on which it is not read.
const inventory: ReadonlyMap<string, Unused> = new Map<string, Unused>([
  ...unused('IDENTITY', '*/Name */Description */Index Projet/Comment Projet/Date Projet/SousVersion'),
  ...records('EQUIPMENT', `Projet/Generation_Collection Projet/Distribution_Intergroupe_Chaud_Collection Projet/Distribution_Intergroupe_ECS_Collection
    Projet/Distribution_Intergroupe_Evacuation_EG_Collection Projet/Distribution_Intergroupe_Froid_Collection Projet/Distribution_Intergroupe_Mixte_Collection
    Projet/PCAD_Collection Projet/PV_install_Collection Projet/Parking_Collection Batiment/Ascenseur_Collection Batiment/Escalator_Collection
    Batiment/PV_install_Collection Zone/Ventilation_Mecanique_Collection Zone/Puits_Climatique_Collection Zone/Puits_Hydraulique_Collection
    Groupe/Emetteur_Collection Groupe/Emetteur_ECS_Collection Groupe/Bouche_Conduit_Collection Groupe/Emission_Rafraichissement_Direct_Collection
    Groupe/Ventilation_Naturelle_Hybride_Collection Groupe/Aeration_Collection`),
  ...records('ARTIFICIAL_LIGHTING', 'Groupe/Eclairage_Collection'),
  ...unused('ARTIFICIAL_LIGHTING', 'Zone/is_Rat_l Zone/Rat_l'),
  ...records('AIR_INLETS', 'Groupe/Entree_Air_Collection'),
  ...records('CEILING_FANS', 'Groupe/Brasseur_Air_Collection'),
  ...unused('CEP_ONLY', `Projet/PEF_bois Projet/PEF_rdch Projet/Statut_PEF_Projet Simu/Avec_Clim_Fictive Batiment/Is_Reseau_Classe Batiment/RatENR_rdch
    Batiment/Type_Reseau Zone/HSP_moy Groupe/Bois_Energie Groupe/Contenu_CO2_Reseau_Ch Groupe/Contenu_CO2_Reseau_Fr Groupe/Is_Reseau_Ch
    Groupe/Is_Reseau_Fr Groupe/Type_Pgrm_Ch Groupe/Type_Pgrm_Fr`),
  ...unused('RUN_OPTIONS', 'Simu/Mode Simu/Write_Csv'),
  // AMB-445: an engine input written for a run with hourly results. A path can hold the name of a person or a project, so it is never quoted.
  ...only('RUN_SWITCHES', '0', 'Simu/Source_Meteo Simu/Temp_base Zone/OpenScenarii_Mode Inertie/Use_Custom_Inerties_Sequentielle_Annuelle_ThBC'),
  ...unused('RUN_PATHS', 'Simu/Repertoire_meteo Zone/FullPathScenario'),
  ...only('WATER_PIPE_TEMPERATURE', '53', 'Simu/Theta_2nd_e'),
  ...unused('BBIO_CEILING', 'Simu/Date_depot_PC Groupe/S_combles'),
  ...unused('NOT_AN_OPERAND', `Simu/Zone_Ete_Int_Lit Zone/Nocc Groupe/SU Groupe/Delta_trav_surv Groupe/Exp_BR_Groupe Groupe/Qv_inocc_BBIO
    Baie/Type_Ouvrant`),
  ...unused('LONG_INERTIA', `Inertie/Type_Inertie_Sequentielle Inertie/Type_Inertie_Annuelle Inertie/Ams_surf Inertie/Cms_surf Inertie/Ama_surf Inertie/Cma_surf`),
  ...unused('UNUSED_VALUES', `Inertie/Amq_surf Inertie/Cmq_surf Paroi_Opaque/T_Simul_Deb_V Paroi_Opaque/T_Simul_Fin_V Paroi_Opaque/Sfc_Vk Paroi_Opaque/Sfe_Vk
    Masque_Lointain_Azimutal/Debut_Vegetation Masque_Lointain_Azimutal/Fin_Vegetation
    Baie/Uap_Vert Baie/Uap_Horiz Baie/Sw1_ap Baie/Sw2_ap Baie/Sw3_ap Baie/Tli_ap Baie/Tlid_ap Baie/Prot_Ext Baie/Type_Horl Baie/M_Horl_Jour Baie/Detec_Pres
    Baie/Eclim_Auto Baie/Temp_Op_Limh_Auto Baie/Temp_Op_Limb_Auto Baie/Vvent_Lim_Auto Baie/M_Rprot1_Auto Baie/M_Rprot1_Auto_SV
    Baie/M_suntracking_Sw_BC Baie/M_suntracking_Sw_E Baie/M_suntracking_Tl_BCE Baie/M_fixe_Sw_BC Baie/M_fixe_Sw_E Baie/M_fixe_Tl_BC Baie/M_fixe_Tl_E
    Baie/Valeur_Declaree_Defaut_Ouverture_Baie_Auto Baie/Param_OuvBaie_Ete Baie/Param_OuvBaie_Hiver Baie/Param_OuvBaie_MiSaison`),
  ...unused('SUNLIT_SPACE_UNUSED', 'Espace_Tampon_Solarise/Volet Espace_Tampon_Solarise/Protet_ext Espace_Tampon_Solarise/Vventc_lim'),
  // Tableau 19 gives every such space 200 kJ/(m²·K), and Tableau 15 lets its walls be opened.
  ...neutral('Espace_Tampon_Solarise/Cm_et_surf', '200'), ...neutral('Espace_Tampon_Solarise/Id_surv', '1'),
  ...neutral('Simu/Option_Sensibilite', '0'),
  ...neutral('Groupe/Is_Hall', '0'), ...neutral('Groupe/Categorie_CE', '1 2'), ...neutral('Groupe/Is_Surelevation_Clim', '0'),
  // The daylight model carried is the one of an ordinary room: Type_baie 2 in a classic volume.
  ...neutral('Baie/Type_Baie', '2'), ...neutral('Baie/Type_volume', '1'),
  ...neutral('Baie/Loc_Occ_Pass', '0', { 1: 'PASSING_ROOM_BAY' }),
  // A permeability with no works outstanding, and an entered opening ratio.
  ...neutral('Permeabilite/id_travaux_supplementaires', '0', { 1: 'PERMEABILITY_FLAGS' }),
  // Read for a bay that opens. A bay that does not open has no use for it.
  ...neutral('Baie/Valeur_Saisie_Defaut_Rouvmax', '0 1')
])

const notOperands = 'airflow when unoccupied (§6.1.3: constant), occupant count, useful area, noise class of the group (each bay has its own), summer zone, the way the opening height was chosen and the type of opening of a bay.'

// What the accounting says of each code it can raise by itself, and in which list of the report.
const accounted: Partial<Record<RseeCode, readonly ['approximated' | 'dropped', string]>> = {
  IDENTITY: ['dropped', 'Names, descriptions, comments, dates and record numbers. Elements are numbered in file order.'],
  EQUIPMENT: ['dropped', 'All installed equipment: heat generators, distribution, emitters, hot water, ventilation units and ducts, photovoltaics, lifts, car parks. Bbio is computed with the conventional ventilation and emitter of the method (Annexe III §6.1.3, §8.1.3.1.1). Cep, Cep,nr and DH cannot be computed from an import.'],
  ARTIFICIAL_LIGHTING: ['dropped', 'The lighting records: Th-B uses the conventional lighting of a dwelling.'],
  AIR_INLETS: ['dropped', 'Air inlets. They belong to the ventilation of the project, and Bbio is calculated with a conventional one that needs none (Annexe II, pp. 36, 93 and 94). They count in DH and Cep. The text does not say it outright: a calculation which keeps them in the Bbio has a higher heating need (AMB-165).'],
  CEILING_FANS: ['dropped', 'Ceiling fans, which shift the cooling setpoint (Annexe III Eq. 800). They are not carried into Bbio. DH and Cep have them.'],
  CEP_ONLY: ['dropped', 'Fields of the consumption calculation: energy factors and networks, restart programming (Annexe III §8.5.1: consumption only), fictitious cooling, ceiling height of the emitters.'],
  RUN_OPTIONS: ['dropped', 'Options of the run which wrote the file: which calculations it made and what it saved.'],
  RUN_SWITCHES: ['dropped', 'Settings of a run with hourly results that are at 0: another source of weather, a base temperature, own schedules and own values of the sequential and annual inertia. The file does not explain them. 0 is read as not used, and any other value is named as not recognised (AMB-445).'],
  RUN_PATHS: ['dropped', 'Places of files on the computer that made the calculation: its folder of weather files and a file of schedules. They are not used, and they are not quoted here because they can hold names (AMB-445).'],
  WATER_PIPE_TEMPERATURE: ['dropped', 'The temperature of the hot-water pipes in the homes, 53 °C. Annexe III Tableau 278 (p. 1069) gives this value, and DH and Cep use it here anyway. Bbio does not need it. Another temperature is named as not recognised (AMB-445).'],
  BBIO_CEILING: ['dropped', 'The Bbio ceiling is not recomputed. The file\'s own Bbio_max is shown when present.'],
  NOT_AN_OPERAND: ['dropped', 'Fields which are not operands of the Th-B calculation of a single-family house: summer cross-ventilation (fixed by Annexe III Tableau 43), ' + notOperands],
  SUNLIT_SPACE_UNUSED: ['dropped', 'Fields of a sunlit unheated space which the method does not use: its volume, and the place and the wind limit of blinds which it does not have.'],
  LONG_INERTIA: ['dropped', 'Sequential and annual inertia: not taken into account in Th-B (Annexe III §5.21.3).'],
  UNUSED_VALUES: ['dropped', 'Values of something the element does not have: a shutter on a bay without one, the slats of a Venetian blind on a bay with another protection or none, automatic management on a manual shutter, automatic opening on a bay opened by hand, vegetation on an ordinary wall or mask, entered inertia beside an inertia class.'],
  NEUTRAL_VALUES: ['dropped', 'Options left at the value which changes nothing here: an ordinary room for daylight, a group which is no hall, an entered airtightness with no works outstanding, an entered opening ratio.'],
  PERMEABILITY_FLAGS: ['approximated', 'The airtightness is marked as measured before works which remain to be done. The method then raises it by 0.3 m³/(h·m²) (Annexe III §5.6.3.3.3). This is not applied: Q4Pa-surf is carried as entered.'],
  PASSING_ROOM_BAY: ['approximated', 'Bays in rooms where people only pass through, such as a stairwell (Loc_Occ_Pass 1, a yes or no in this format: Annexe III Tableau 35 numbers it the other way round). No rule using it is carried.']
}

const notAnOperandWithRooms = (use: string) => 'Fields which are not operands of the Th-B calculation of ' + use + ': the number of occupants, the noise class of the group (each bay has its own), summer cross-ventilation (fixed by Annexe III Tableau 43), the way the opening height was chosen and the type of opening of a bay.'
/** The fields that decide nothing, in the words for the use of the building. */
const notAnOperandOf = (usage: number, ofHouses: string) => {
  const rooms = roomsOf(usage)
  return rooms ? notAnOperandWithRooms(saidOf(rooms)) : usage === 2 ? notAnOperandOfFlats : ofHouses
}

/** For flats Tableau 43 leaves the summer cross-ventilation to the project, and the importer reads it. */
const notAnOperandOfFlats = 'Fields which are not operands of the Th-B calculation of flats: ' + notOperands

/** Hands out the elements of the thermal input and remembers which ones were asked for. */
export class Ledger {
  private readonly read = new Set<XmlNode>()
  private readonly whole = new Set<XmlNode>()
  private readonly values = new Map<string, number>()

  child(node: XmlNode, name: string): XmlNode | undefined {
    const found = node.children.find(item => item.name === name)
    if (found) this.read.add(found)
    return found
  }

  children(node: XmlNode | undefined, name: string): XmlNode[] {
    const found = node ? node.children.filter(item => item.name === name) : []
    for (const item of found) this.read.add(item)
    return found
  }

  /** Trimmed text of a direct child, or undefined when the element is absent. */
  text(node: XmlNode, name: string): string | undefined {
    return this.child(node, name)?.text.trim()
  }

  touch(node: XmlNode) { this.read.add(node) }

  /** The record is dealt with as a whole by a line of the report: its fields are not examined one by one. */
  cover(node: XmlNode | undefined) { if (node) this.whole.add(node) }

  /** A value outside the ones known for a field. Only a short number or code is quoted: free text never leaves the file. */
  unknownValue(parent: XmlNode, name: string, value: string) {
    const key = parent.name + '/' + name + '=' + (/^[-+.,\w]{1,12}$/.test(value) ? value : '…')
    this.values.set(key, (this.values.get(key) ?? 0) + 1)
  }

  /**
   * Account for every element and attribute below `root`, leaving out the records in `outside`
   * (the other buildings of the file). Lines are added to the report lists.
   */
  audit(root: XmlNode, outside: ReadonlySet<XmlNode>, lists: { approximated: Notes, dropped: Notes }, usage: number): { unrecognised: RseeUnrecognised[], coverage: RseeCoverage } {
    const elements = new Map<string, number>(), attributes = new Map<string, number>()
    const count = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1)
    const parentName = (node: XmlNode) => node === root ? 'Projet' : node.name
    let read = 0, known = 0
    const note = (code: RseeCode, field: string) => {
      const line = accounted[code]
      // A code without wording of its own is raised by the importer, which words it from the element.
      if (line) lists[line[0]].add(code, code === 'NOT_AN_OPERAND' ? notAnOperandOf(usage, line[1]) : line[1], 1, field)
    }
    const walk = (node: XmlNode, parent: XmlNode | undefined) => {
      if (outside.has(node)) return
      for (const name of Object.keys(node.attributes)) {
        // A namespace declaration is not data.
        if (name !== 'xmlns' && !name.startsWith('xmlns:')) count(attributes, (parent ? parentName(parent) + '/' : '') + parentName(node) + '/@' + name)
      }
      if (this.whole.has(node)) { read++; return }
      if (this.read.has(node) || !parent) {
        read++
        for (const item of node.children) walk(item, node)
        return
      }
      const field = parentName(parent) + '/' + node.name
      const entry = inventory.get(field) ?? inventory.get('*/' + node.name)
      const general = inventory.has(field) ? field : '*/' + node.name
      if (!entry) return void count(elements, field)
      if (entry.subtree) {
        known++
        if (node.children.length || node.text.trim()) note(entry.code, general)
        return
      }
      // A field known as a plain value which holds records is not the field that is known.
      if (node.children.length) return void count(elements, field)
      const value = node.text.trim()
      const flagged = Object.entries(entry.flagged ?? {}).find(([known]) => sameValue(known, value))?.[1]
      if (flagged) { known++; note(flagged, general) }
      else if (entry.neutral && !entry.neutral.some(known => sameValue(known, value))) this.unknownValue(parent, node.name, value)
      else { known++; note(entry.code, general) }
    }
    walk(root, undefined)
    const list = (kind: RseeUnrecognised['kind'], map: Map<string, number>) =>
      [...map].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, count]) => ({ kind, name, count }))
    const unrecognised = [...list('element', elements), ...list('attribute', attributes), ...list('value', this.values)]
    return { unrecognised, coverage: { read, unused: known, unrecognised: unrecognised.reduce((sum, item) => sum + item.count, 0) } }
  }
}

/** One thing in the file which is not computed as the file's engine computes it. */
export interface RseeDifference {
  readonly code: string
  readonly count?: number
  readonly message: string
  readonly effect: Exclude<RseeEffect, 'none'>
  readonly direction?: RseeDirection
  /** For unrecognised content (`UNRECOGNISED_ELEMENT`, `_ATTRIBUTE`, `_VALUE`): its name in `unrecognised`. */
  readonly name?: string
}

/** What a comparison of this calculation with the results printed in the file can mean. */
export interface RseeVerdict {
  /**
   * True when every input of the file which enters the Th-B calculation was read and is computed as
   * the method says: a difference from the file's results is then a difference between the two
   * calculations. False when `differences` lists what makes a difference expected.
   */
  readonly complete: boolean
  readonly differences: readonly RseeDifference[]
  /** Values the file does not hold and this calculation assumes, when they can change a result. */
  readonly assumed: readonly RseeDifference[]
  /** The comparison only holds for a run with the conventional Th-BC year of this zone and altitude. */
  readonly weather: { readonly climateZone: string, readonly altitudeM: number }
  /** The statement in English. */
  readonly message: string
}

const moves = (note: RseeNote): RseeDifference[] => note.effect === 'none' ? [] : [{ code: note.code,
  ...(note.count === undefined ? {} : { count: note.count }), message: note.message, effect: note.effect,
  ...(note.direction ? { direction: note.direction } : {}) }]

const unrecognisedText: Record<RseeUnrecognised['kind'], (name: string) => string> = {
  element: name => 'Element ' + name + ', which the importer does not know. It is not read.',
  attribute: name => 'Attribute ' + name + ', which the importer does not know. It is not read.',
  value: name => 'Value ' + name + ', which is not one the importer knows for this field.'
}

/** The statement which the report supports about a comparison with the file's own results. */
export function verdict(report: { approximated: readonly RseeNote[], dropped: readonly RseeNote[], defaults: readonly RseeNote[],
  unrecognised: readonly RseeUnrecognised[] }, weather: RseeVerdict['weather']): RseeVerdict {
  const differences = [...report.approximated.flatMap(moves), ...report.dropped.flatMap(moves),
    ...report.unrecognised.map((item): RseeDifference => ({ code: 'UNRECOGNISED_' + item.kind.toUpperCase(), count: item.count,
      message: unrecognisedText[item.kind](item.name), effect: 'direction-unknown', name: item.name }))]
  const assumed = report.defaults.flatMap(moves)
  const year = 'the conventional Th-BC year of zone ' + weather.climateZone + ' at ' + weather.altitudeM + ' m'
  const message = differences.length
    ? differences.length + (differences.length > 1 ? ' things in this file are' : ' thing in this file is') +
      ' not computed as the file\'s engine computes ' + (differences.length > 1 ? 'them' : 'it') + ', so a difference from its results is expected, also with ' + year + '.'
    : 'Every input of this file which enters the Th-B calculation was read. With ' + year +
      ', a difference from the file\'s results is a difference between the two calculations.'
  return { complete: differences.length === 0, differences, assumed, weather, message }
}
