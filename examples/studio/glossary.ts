// Short definitions for the words of the method. Each entry opens from any underlined term.
import { h } from './live.ts'
import { language, rich } from './i18n.ts'
import type { Language } from './i18n.ts'
import { isBelowAllowance, isOffice } from './home-words.ts'

export function annex(page: number, label: string) {
  return h('span.cite', 'Annexe III, p. ' + page + (label ? ' · ' + label : ''))
}

const entries = {
  re2020: {
    fr: [
      'RE2020',
      'La réglementation environnementale des bâtiments neufs en France. Pour l’énergie, elle fixe trois exigences de résultat calculées par la méthode Th-BCE 2020 : le besoin bioclimatique **Bbio**, les consommations **Cep** et **Cep,nr**, et l’inconfort d’été **DH**. Les indicateurs carbone (Ic énergie, Ic construction) relèvent de l’analyse du cycle de vie et ne sont pas traités ici.'
    ],
    en: [
      'RE2020',
      'France’s environmental regulation for new buildings. For energy it sets three performance requirements computed with the Th-BCE 2020 method: the bioclimatic need **Bbio**, consumption **Cep** and **Cep,nr**, and summer discomfort **DH**. The carbon indicators (Ic énergie, Ic construction) come from life-cycle analysis and are outside this tool.'
    ]
  },
  thbce: {
    fr: [
      'Th-BCE 2020',
      'La méthode de calcul réglementaire, publiée en annexe III de l’arrêté du 4 août 2021. Elle simule le bâtiment heure par heure sur une année conventionnelle de 8 760 heures. Trois calculs s’enchaînent : **Th-B** pour les besoins, **Th-D** pour l’inconfort d’été, **Th-C** pour les consommations des équipements installés.'
    ],
    en: [
      'Th-BCE 2020',
      'The regulatory calculation method, published as Annexe III of the order of 4 August 2021. It simulates the building hour by hour over a conventional year of 8,760 hours. Three calculations follow one another: **Th-B** for needs, **Th-D** for summer discomfort, **Th-C** for the consumption of the installed equipment.'
    ]
  },
  thb: {
    fr: [
      'Th-B',
      'Le calcul des besoins. Le bâtiment est simulé avec des équipements conventionnels parfaits : seuls l’enveloppe, l’orientation, l’inertie et le climat comptent. Il produit le Bbio. Une maison sans climatiseur peut donc avoir un besoin de froid.'
    ],
    en: [
      'Th-B',
      'The needs calculation. The building is simulated with perfect conventional equipment: only the envelope, orientation, thermal mass and climate matter. It yields Bbio. A house without air conditioning can therefore have a cooling need.'
    ]
  },
  thd: {
    fr: [
      'Th-D',
      'Le calcul de l’inconfort d’été. Il utilise une année météo distincte, avec une séquence caniculaire, et suit la température ressentie quand la maison n’est pas climatisée. Il produit les degrés-heures DH.'
    ],
    en: [
      'Th-D',
      'The summer discomfort calculation. It uses a separate weather year that includes a heat wave, and follows the felt temperature when the house is not actively cooled. It yields the degree-hours DH.'
    ]
  },
  thc: {
    fr: [
      'Th-C',
      'Le calcul des consommations. Les équipements réellement déclarés (émetteurs, générateurs, ballon, ventilation, photovoltaïque) répondent aux besoins heure par heure. Il produit l’énergie finale par usage, puis Cep et Cep,nr.'
    ],
    en: [
      'Th-C',
      'The consumption calculation. The equipment actually declared (emitters, generators, tank, ventilation, PV) meets the needs hour by hour. It yields final energy per use, then Cep and Cep,nr.'
    ]
  },
  bbio: {
    fr: [
      'Bbio · besoin bioclimatique',
      'Un score en points, sans unité, qui juge la conception du bâti indépendamment des équipements : {Bbio = 2 × B_ch + 2 × B_fr + 5 × B_ecl}, avec les besoins de chauffage, de refroidissement et d’éclairage en kWh/m²/an. Plus il est bas, moins le bâtiment a besoin d’énergie. Il doit rester sous **Bbio_max**.'
    ],
    en: [
      'Bbio · bioclimatic need',
      'A dimensionless score in points that judges the building design independently of its equipment: {Bbio = 2 × B_ch + 2 × B_fr + 5 × B_ecl}, with heating, cooling and lighting needs in kWh/m²/year. The lower it is, the less energy the building needs. It must stay below **Bbio_max**.'
    ]
  },
  bbiomax: {
    fr: [
      'Bbio_max',
      'Le plafond du Bbio. Il part d’une valeur de base (63 points pour une maison) corrigée par des modulations : zone climatique et altitude, combles aménagés, surface moyenne des logements, surface totale, exposition au bruit et, selon l’édition, hauteur sous plafond. La date de dépôt du permis fixe l’édition applicable.'
    ],
    en: [
      'Bbio_max',
      'The Bbio ceiling. It starts from a base value (63 points for a house) adjusted by modulations: climate zone and altitude, finished attic, mean dwelling area, total area, noise exposure and, depending on the edition, ceiling height. The permit filing date selects the applicable edition.'
    ]
  },
  dh: {
    fr: [
      'DH · degrés-heures d’inconfort',
      'La somme, sur les heures occupées de la période de confort adaptatif, des degrés au-dessus de la température limite : une heure à 30 °C pour une limite de 28 °C compte 2 °C·h. Sous 350 °C·h, le confort est jugé acquis. Au-delà de 1 250 °C·h, l’exigence n’est pas respectée. Entre les deux, un forfait de refroidissement est ajouté au Cep.'
    ],
    en: [
      'DH · discomfort degree-hours',
      'The sum, over occupied hours in the adaptive comfort period, of the degrees above the limit temperature: one hour at 30 °C against a 28 °C limit counts 2 °C·h. Below 350 °C·h comfort is deemed achieved. Above 1,250 °C·h the requirement fails. In between, a flat cooling allowance is added to Cep.'
    ]
  },
  cep: {
    fr: [
      'Cep · énergie primaire',
      'La consommation conventionnelle d’énergie primaire, en kWhep/m²/an, pour les usages réglementés : chauffage, refroidissement, eau chaude sanitaire, éclairage, auxiliaires de ventilation et de distribution. L’énergie achetée est multipliée par un coefficient par vecteur : 2,3 pour l’électricité, 1 pour le gaz et le bois.'
    ],
    en: [
      'Cep · primary energy',
      'Conventional primary energy use, in kWhep/m²/year, for the regulated uses: heating, cooling, domestic hot water, lighting, ventilation and distribution auxiliaries. Purchased energy is multiplied by a factor per carrier: 2.3 for electricity, 1 for gas and wood.'
    ]
  },
  cepnr: {
    fr: [
      'Cep,nr · énergie primaire non renouvelable',
      'Le même calcul que le Cep, mais les énergies renouvelables comptent pour zéro : le coefficient du bois est 0, celui de l’électricité reste 2,3 et celui du gaz 1. C’est l’indicateur qui pousse à sortir des énergies fossiles.'
    ],
    en: [
      'Cep,nr · non-renewable primary energy',
      'The same calculation as Cep, but renewable energy counts for zero: the factor for wood is 0, electricity stays at 2.3 and gas at 1. This is the indicator that pushes designs away from fossil fuels.'
    ]
  },
  final: {
    fr: [
      'Énergie finale',
      'L’énergie livrée au compteur : kWh d’électricité, de gaz ou de bois achetés pour les usages réglementés. L’énergie primaire ajoute ce qu’il a fallu dépenser en amont pour la produire et l’acheminer.'
    ],
    en: [
      'Final energy',
      'The energy delivered at the meter: kWh of electricity, gas or wood bought for the regulated uses. Primary energy adds what was spent upstream to produce and deliver it.'
    ]
  },
  shab: {
    fr: [
      'SHAB · surface habitable',
      'La surface de référence des indicateurs en maison : la surface de plancher construite, déduction faite des murs, cloisons, escaliers et des parties de hauteur inférieure à 1,80 m. Tous les kWh/m² se rapportent à elle.'
    ],
    en: [
      'SHAB · habitable area',
      'The reference area for the indicators in a house: floor area net of walls, partitions, stairs and parts lower than 1.80 m. Every kWh/m² refers to it.'
    ]
  },
  need: {
    fr: [
      'Besoin',
      'La chaleur (ou le froid) qu’il faut fournir à la pièce pour tenir la consigne, avant tout rendement d’équipement. La consommation est ce que l’équipement achète pour couvrir ce besoin, pertes comprises.'
    ],
    en: [
      'Need',
      'The heat (or cooling) that must be delivered to the room to hold the setpoint, before any equipment efficiency. Consumption is what the equipment buys to cover that need, losses included.'
    ]
  },
  operative: {
    fr: [
      'Température opérative',
      'La température ressentie par un occupant : elle combine la température de l’air et celle des parois qui rayonnent vers lui. La méthode régule et juge le confort sur cette température, pas sur l’air seul.'
    ],
    en: [
      'Operative temperature',
      'The temperature an occupant feels: it combines the air temperature with that of the surfaces radiating towards them. The method controls and judges comfort on this temperature, not on air alone.'
    ]
  },
  nodes: {
    fr: [
      'Modèle à trois nœuds',
      'Chaque groupe de locaux est réduit à trois températures : l’air {θ_i}, les surfaces intérieures {θ_s} et la masse {θ_m} qui porte l’inertie. Cinq conductances les relient entre elles et à l’extérieur. Seule la masse a une capacité : c’est elle qui garde la mémoire d’une heure à l’autre.'
    ],
    en: [
      'Three-node model',
      'Each group of rooms is reduced to three temperatures: the air {θ_i}, the interior surfaces {θ_s} and the mass {θ_m} that carries thermal inertia. Five conductances link them to each other and to the outside. Only the mass has a capacity: it carries the memory from one hour to the next.'
    ]
  },
  inertia: {
    fr: [
      'Inertie quotidienne',
      'La capacité du bâtiment à stocker la chaleur sur un cycle de 24 h, de « très légère » (ossature, isolation intérieure) à « très lourde » (dalles et murs lourds en contact avec l’air). Elle fixe la capacité {C_m} du nœud de masse et sa surface d’échange.'
    ],
    en: [
      'Daily inertia',
      'The building’s ability to store heat over a 24 h cycle, from “very light” (framed, internally insulated) to “very heavy” (heavy slabs and walls exposed to room air). It sets the capacity {C_m} of the mass node and its exchange area.'
    ]
  },
  u: {
    fr: [
      'U · coefficient de transmission',
      'Le flux de chaleur qui traverse 1 m² de paroi pour 1 K d’écart entre l’intérieur et l’extérieur, en W/(m²·K). Plus U est petit, plus la paroi isole : c’est l’inverse de R, la résistance. {U_w} désigne la fenêtre complète, vitrage et menuiserie.'
    ],
    en: [
      'U · thermal transmittance',
      'The heat flow through 1 m² of an element per 1 K of difference between inside and outside, in W/(m²·K). The smaller U is, the better the element insulates: it is the inverse of R, the resistance. {U_w} is the whole window, glazing and frame.'
    ]
  },
  r: {
    fr: [
      'R · résistance thermique',
      'Ce qui retient la chaleur dans une paroi, en m²·K/W. Plus R est grand, plus la paroi isole. C’est l’inverse de U, sans l’air sur ses deux faces. L’étiquette d’un isolant donne son R à lui seul : la paroi entière a un peu plus.'
    ],
    en: [
      'R · thermal resistance',
      'What holds the heat back in a wall or roof, in m²·K/W. The higher R is, the better it insulates. It is the inverse of U, without the air on its two faces. The label of an insulation gives its own R: the whole wall has a little more.'
    ]
  },
  shutter: {
    fr: [
      'Volet roulant · Uw volet fermé',
      'Le Uw d’une fenêtre, l’air et le volet compris, quand il est baissé. Ouvert, il ne change rien. Fermé, il arrête presque tout le soleil et ralentit un peu les pertes. La méthode décide de l’heure où un volet manuel se ferme, selon l’occupation, la saison et la chaleur.'
    ],
    en: [
      'Roller shutter · Uw shutter closed',
      'The Uw of a window with its shutter down, air gap included. Open, a shutter changes nothing. Closed, it stops almost all the sun and slows the losses a little. The method decides when a manual shutter closes, from occupancy, season and heat.'
    ]
  },
  psi: {
    fr: [
      'Pont thermique ψ',
      'Une fuite de chaleur le long d’une jonction (plancher-mur, mur-toiture, angle), comptée par mètre de linéaire en W/(m·K). Dans une maison bien isolée, les ponts thermiques pèsent autant qu’une paroi entière.'
    ],
    en: [
      'Thermal bridge ψ',
      'A heat leak along a junction (floor-wall, wall-roof, corner), counted per metre of length in W/(m·K). In a well-insulated house, thermal bridges weigh as much as an entire wall.'
    ]
  },
  sw: {
    fr: [
      'Facteur solaire Sw',
      'La part du rayonnement solaire reçu par une baie qui entre dans le local. La méthode en distingue trois composantes : {Sw_1} transmise directement, {Sw_2} réémise vers l’intérieur après absorption, {Sw_3} liée à une lame d’air ventilée.'
    ],
    en: [
      'Solar factor Sw',
      'The share of solar radiation received by a window that enters the room. The method splits it in three: {Sw_1} transmitted directly, {Sw_2} re-emitted inwards after absorption, {Sw_3} from a ventilated air gap.'
    ]
  },
  q4: {
    fr: [
      'Perméabilité Q4Pa-surf',
      'Le débit de fuite d’air de l’enveloppe sous 4 Pa, rapporté à la surface de parois froides hors plancher bas, en m³/(h·m²). C’est la valeur mesurée par le test d’infiltrométrie. Elle alimente les infiltrations du calcul aéraulique. Le n50 des maisons passives est une autre mesure : sous 50 Pa, et rapportée au volume d’air de la maison.'
    ],
    en: [
      'Airtightness Q4Pa-surf',
      'The envelope’s air leakage at 4 Pa per unit of cold envelope area excluding the lowest floor, in m³/(h·m²). It is the value measured by the blower-door test, and it feeds the infiltration part of the airflow calculation. The n50 of passive houses is another measure: at 50 Pa, and per volume of air in the house.'
    ]
  },
  ecs: {
    fr: [
      'ECS · eau chaude sanitaire',
      'L’eau chaude des robinets et des douches. Son besoin ne dépend pas de l’isolation : dans une maison performante, il peut dépasser celui du chauffage. Le ballon perd de la chaleur même robinets fermés.'
    ],
    en: [
      'DHW · domestic hot water',
      'Hot water for taps and showers. Its need does not depend on insulation: in an efficient house it can exceed the heating need. The tank loses heat even with the taps closed.'
    ]
  },
  cop: {
    fr: [
      'COP',
      'Le coefficient de performance d’une pompe à chaleur : la chaleur fournie divisée par l’électricité consommée. Il baisse quand l’air extérieur, ou le sol, est froid et quand l’eau de chauffage est chaude. La méthode le recalcule chaque heure. L’étiquette d’un appareil donne plutôt un SCOP, la moyenne d’une saison de chauffage, ou une ETAS, cette efficacité comptée en énergie primaire : ils ne se comparent pas directement à un COP.'
    ],
    en: [
      'COP',
      'A heat pump’s coefficient of performance: heat delivered divided by electricity consumed. It drops when the outdoor air, or the ground, is cold and when the heating water is hot. The method recomputes it every hour. The label of a machine gives a SCOP instead, the mean of a heating season, or an ETAS, that efficiency counted in primary energy: neither compares directly with a COP.'
    ]
  },
  zone: {
    fr: [
      'Zone climatique',
      'La France métropolitaine est découpée en huit zones, de H1a (nord) à H3 (pourtour méditerranéen). La zone et l’altitude choisissent les fichiers météo conventionnels et modulent les plafonds.'
    ],
    en: [
      'Climate zone',
      'Metropolitan France is divided into eight zones, from H1a (north) to H3 (Mediterranean rim). The zone and altitude select the conventional weather files and modulate the ceilings.'
    ]
  },
  adaptive: {
    fr: [
      'Confort adaptatif',
      'La température limite d’inconfort n’est pas fixe : elle suit la moyenne glissante de la température extérieure, entre 26 et 28 °C. Après plusieurs jours chauds, on tolère un intérieur plus chaud.'
    ],
    en: [
      'Adaptive comfort',
      'The discomfort limit is not fixed: it follows the running mean of outdoor temperature, between 26 and 28 °C. After several hot days, a warmer interior is tolerated.'
    ]
  },
  forfait: {
    fr: [
      'Forfait de refroidissement',
      'Quand une maison non climatisée dépasse 350 °C·h, la méthode suppose que ses occupants finiront par s’équiper. Elle ajoute au Cep une consommation fictive de refroidissement, proportionnelle aux DH plafonnés à 1 250.'
    ],
    en: [
      'Flat cooling allowance',
      'When a house without cooling exceeds 350 °C·h, the method assumes its occupants will eventually equip it. It adds a notional cooling consumption to Cep, proportional to DH capped at 1,250.'
    ]
  },
  teaching: {
    fr: [
      'Météo de l’atelier',
      'Les fichiers météo réglementaires ne peuvent pas être redistribués. L’atelier utilise à leur place, pour chaque zone, une année type reconstituée selon la norme ISO 15927-4 à partir des relevés horaires 2000–2018 de la station Météo-France de référence. L’année de confort d’été y insère la canicule de 2003 relevée à la même station. Sur le Bbio, l’écart mesuré avec les fichiers réglementaires est de l’ordre de 4 %.'
    ],
    en: [
      'Studio weather',
      'The regulatory weather files may not be redistributed. In their place the studio uses, for each zone, a typical year rebuilt by ISO 15927-4 from the 2000–2018 hourly records of the reference Météo-France station. The summer-comfort year inserts the 2003 heatwave recorded at the same station. On Bbio, the measured difference from the regulatory files is about 4%.'
    ]
  },
  tracc: {
    fr: [
      'Climats futurs',
      'Les trois niveaux sont ceux de la trajectoire de réchauffement de référence pour l’adaptation (TRACC) : la France métropolitaine à +2 °C vers 2030, +2,7 °C vers 2050 et +4 °C vers 2100, par rapport à l’ère préindustrielle. Elle correspond à peu près au scénario intermédiaire SSP2-4.5 du GIEC. Les années horaires sont les fichiers prospectifs publiés par l’ADEME, Météo-France, le CSTB et la DHUP : une année type et la même avec une canicule, tirées d’un seul modèle climatique. Certaines canicules y atteignent des températures peu vraisemblables. Les plafonds affichés restent ceux d’aujourd’hui : un climat futur montre une sensibilité, pas une conformité.'
    ],
    en: [
      'Future climates',
      'The three levels are those of the French reference warming trajectory for adaptation (TRACC): metropolitan France at +2 °C around 2030, +2.7 °C around 2050 and +4 °C around 2100, relative to pre-industrial times. It roughly matches the IPCC intermediate scenario SSP2-4.5. The hourly years are the prospective files published by ADEME, Météo-France, CSTB and DHUP: a typical year and the same with a heatwave, drawn from a single climate model. Some of their heatwaves reach temperatures that are hard to believe. The ceilings shown remain today’s: a future climate shows sensitivity, not compliance.'
    ]
  },
  pv: {
    fr: [
      'Autoconsommation',
      'La production photovoltaïque est répartie heure par heure entre les usages réglementés, les autres usages du logement et l’export vers le réseau. Seule la part consommée par les usages réglementés réduit le Cep.'
    ],
    en: [
      'Self-consumption',
      'PV production is allocated hour by hour between the regulated uses, the dwelling’s other uses and export to the grid. Only the share consumed by regulated uses lowers Cep.'
    ]
  },
  setpoint: {
    fr: [
      'Consigne',
      'La température à laquelle le calcul tient la maison. Pour le Bbio, le chauffage la ramène à 19 °C en hiver quand le logement est occupé, plus bas la nuit et pendant les absences, et le froid l’empêche de dépasser une limite en été.'
    ],
    en: [
      'Setpoint',
      'The temperature at which the calculation holds the house. For Bbio, heating brings it back to 19 °C in winter when the dwelling is occupied, lower at night and during absences, and cooling keeps it from exceeding a limit in summer.'
    ]
  },
  utc: {
    fr: [
      'Heure TU',
      'Les 8 760 heures de l’année météo sont numérotées en temps universel à partir du 1er janvier minuit. Les scénarios d’occupation suivent l’heure légale, décalée d’une ou deux heures.'
    ],
    en: [
      'UTC hour',
      'The 8,760 hours of the weather year are indexed in universal time from midnight on 1 January. Occupancy schedules follow legal time, shifted by one or two hours.'
    ]
  }
}

/** The same words where the entry above speaks of a home, and the building on screen has none. */
const withoutHomes: Record<string, Record<Language, string[]>> = {
  psi: {
    fr: [
      'Pont thermique ψ',
      'Une fuite de chaleur le long d’une jonction (plancher-mur, mur-toiture, angle), comptée par mètre de linéaire en W/(m·K). Dans un bâtiment bien isolé, les ponts thermiques pèsent autant qu’une paroi entière.'
    ],
    en: [
      'Thermal bridge ψ',
      'A heat leak along a junction (floor-wall, wall-roof, corner), counted per metre of length in W/(m·K). In a well-insulated building, thermal bridges weigh as much as an entire wall.'
    ]
  },
  q4: {
    fr: [
      'Perméabilité Q4Pa-surf',
      'Le débit de fuite d’air de l’enveloppe sous 4 Pa, rapporté à la surface de parois froides hors plancher bas, en m³/(h·m²). C’est la valeur mesurée par le test d’infiltrométrie. Elle alimente les infiltrations du calcul aéraulique. Le n50 des bâtiments passifs est une autre mesure : sous 50 Pa, et rapportée au volume d’air du bâtiment.'
    ],
    en: [
      'Airtightness Q4Pa-surf',
      'The envelope’s air leakage at 4 Pa per unit of cold envelope area excluding the lowest floor, in m³/(h·m²). It is the value measured by the blower-door test, and it feeds the infiltration part of the airflow calculation. The n50 of passive buildings is another measure: at 50 Pa, and per volume of air in the building.'
    ]
  },
  dh: {
    fr: [
      'DH · degrés-heures d’inconfort',
      'La somme, sur les heures occupées de la période de confort adaptatif, des degrés au-dessus de la température limite : une heure à 30 °C pour une limite de 28 °C compte 2 °C·h. Le DH le plus haut permis dépend de l’usage du bâtiment et, selon cet usage, de sa catégorie, de son climat et de sa climatisation.'
    ],
    en: [
      'DH · discomfort degree-hours',
      'The sum, over occupied hours in the adaptive comfort period, of the degrees above the limit temperature: one hour at 30 °C against a 28 °C limit counts 2 °C·h. The highest DH allowed depends on the use of the building and, for some uses, on its category, its climate and its cooling.'
    ]
  },
  bbiomax: {
    fr: [
      'Bbio_max',
      'Le plafond du Bbio. Il part d’une valeur de base, qui dépend de l’usage du bâtiment, corrigée selon la zone climatique, l’altitude, la surface et l’exposition au bruit. La date de dépôt du permis fixe l’édition applicable.'
    ],
    en: [
      'Bbio_max',
      'The Bbio ceiling. It starts from a base value that depends on the use of the building, adjusted by climate zone, altitude, area and noise exposure. The permit filing date selects the applicable edition.'
    ]
  },
  forfait: {
    fr: [
      'Forfait de refroidissement',
      'Quand un bâtiment sans climatisation dépasse 350 °C·h, la méthode suppose qu’il finira par en avoir une. Elle ajoute au Cep une consommation fictive de refroidissement, proportionnelle au DH jusqu’au plus haut permis.'
    ],
    en: [
      'Cooling allowance',
      'When a building without cooling exceeds 350 °C·h, the method assumes it will eventually get it. It adds a notional cooling consumption to Cep, proportional to DH up to the highest one allowed.'
    ]
  },
  thb: {
    fr: [
      'Th-B',
      'Le calcul des besoins. Le bâtiment est simulé avec des équipements conventionnels parfaits : seuls l’enveloppe, l’orientation, l’inertie et le climat comptent. Il produit le Bbio. Un bâtiment sans climatisation peut donc avoir un besoin de froid.'
    ],
    en: [
      'Th-B',
      'The needs calculation. The building is simulated with perfect conventional equipment: only the envelope, orientation, thermal mass and climate matter. It yields Bbio. A building without cooling can therefore have a cooling need.'
    ]
  },
  thd: {
    fr: [
      'Th-D',
      'Le calcul de l’inconfort d’été. Il utilise une année météo distincte, avec une séquence caniculaire, et suit la température ressentie dans un bâtiment sans climatisation, ou dont la climatisation est éteinte. Il produit les degrés-heures DH.'
    ],
    en: [
      'Th-D',
      'The summer discomfort calculation. It uses a separate weather year that includes a heat wave, and follows the felt temperature in a building without cooling, or with its cooling switched off. It yields the degree-hours DH.'
    ]
  },
  cep: {
    fr: [
      'Cep · énergie primaire',
      'La consommation conventionnelle d’énergie primaire du bâtiment, en kWhep/m²/an, pour les usages réglementés : chauffage, refroidissement, eau chaude, éclairage, ventilateurs et pompes, avec les parkings et locaux à vélos. L’énergie achetée est multipliée par un coefficient par vecteur : 2,3 pour l’électricité, 1 pour la chaleur d’un réseau, le gaz et le bois.'
    ],
    en: [
      'Cep · primary energy',
      'Conventional primary energy use of the building, in kWhep/m²/year, for the regulated uses: heating, cooling, hot water, lighting, fans and pumps, with car parks and bicycle stores. Purchased energy is multiplied by a factor per carrier: 2.3 for electricity, 1 for heat from a network, gas and wood.'
    ]
  },
  cepnr: {
    fr: [
      'Cep,nr · énergie primaire non renouvelable',
      'Le même calcul que le Cep, mais les énergies renouvelables comptent pour zéro : le bois, et la part renouvelable de la chaleur d’un réseau. Le coefficient de l’électricité reste 2,3 et celui du gaz 1.'
    ],
    en: [
      'Cep,nr · non-renewable primary energy',
      'The same calculation as Cep, but renewable energy counts for zero: wood, and the renewable part of the heat from a network. Electricity stays at 2.3 and gas at 1.'
    ]
  },
  shab: {
    fr: ['SU · surface utile', 'La surface à laquelle se rapportent tous les kWh/m² du bâtiment.'],
    en: ['SU · useful area', 'The area that every kWh/m² of the building refers to.']
  },
  ecs: {
    fr: [
      'ECS · eau chaude sanitaire',
      'L’eau chaude des robinets et des douches. Son besoin ne dépend pas de l’isolation. Un ballon perd de la chaleur même robinets fermés.'
    ],
    en: [
      'DHW · domestic hot water',
      'Hot water for taps and showers. Its need does not depend on insulation. A tank loses heat even with the taps closed.'
    ]
  },
  pv: {
    fr: [
      'Autoconsommation',
      'La production photovoltaïque est répartie heure par heure entre les usages réglementés, les autres usages du bâtiment et l’export vers le réseau. Seule la part consommée par les usages réglementés réduit le Cep.'
    ],
    en: [
      'Self-consumption',
      'PV production is allocated hour by hour between the regulated uses, the building’s other uses and export to the grid. Only the share consumed by regulated uses lowers Cep.'
    ]
  },
  setpoint: {
    fr: [
      'Consigne',
      'La température à laquelle le calcul tient le bâtiment. Pour le Bbio, le chauffage le ramène à cette température en hiver quand il y a du monde, à une température plus basse quand il est vide, et le froid l’empêche de dépasser une limite en été.'
    ],
    en: [
      'Setpoint',
      'The temperature at which the calculation holds the building. For Bbio, heating brings it back to it in winter when it is in use, to a lower one when it is empty, and cooling keeps it from exceeding a limit in summer.'
    ]
  }
}
/** Two rules that are said of offices only. */
const ofOffices: Record<string, Record<Language, string[]>> = {
  dh: {
    fr: [
      'DH · degrés-heures d’inconfort',
      'La somme, sur les heures occupées de la période de confort adaptatif, des degrés au-dessus de la température limite : une heure à 30 °C pour une limite de 28 °C compte 2 °C·h. Le DH le plus haut permis dépend de la catégorie des bureaux, de leur climat et de leur climatisation. Des bureaux de catégorie 3 n’en ont pas.'
    ],
    en: [
      'DH · discomfort degree-hours',
      'The sum, over occupied hours in the adaptive comfort period, of the degrees above the limit temperature: one hour at 30 °C against a 28 °C limit counts 2 °C·h. The highest DH allowed depends on the category of the offices, their climate and their cooling. Offices of category 3 have none.'
    ]
  },
  forfait: {
    fr: [
      'Forfait de refroidissement',
      'Quand des bureaux sans climatisation dépassent 350 °C·h, la méthode suppose qu’ils finiront par en avoir une. Elle ajoute au Cep une consommation fictive de refroidissement, proportionnelle au DH jusqu’au plus haut permis.'
    ],
    en: [
      'Cooling allowance',
      'When offices without cooling exceed 350 °C·h, the method assumes they will eventually get it. It adds a notional cooling consumption to Cep, proportional to DH up to the highest one allowed.'
    ]
  }
}
/** The highest DH of a canteen or of a restaurant with one meal a day is below 350 °C·h in category 1, so the allowance never comes (AMB-646 and AMB-662). */
const ofCanteens: typeof ofOffices = {
  forfait: {
    fr: [
      'Forfait de refroidissement',
      'Quand un bâtiment sans climatisation dépasse 350 °C·h, la méthode suppose qu’il finira par en avoir une, et ajoute au Cep une consommation fictive de refroidissement. Elle ne compte le DH que jusqu’au plus haut permis. Pour une cantine scolaire ou un restaurant d’un repas par jour, de catégorie 1, il est sous 350 °C·h : il n’y a alors jamais de forfait.'
    ],
    en: [
      'Cooling allowance',
      'When a building without cooling exceeds 350 °C·h, the method assumes it will eventually get it, and adds a notional cooling consumption to Cep. It counts DH only up to the highest one allowed. For a school canteen or a restaurant with one meal a day, of category 1, that is below 350 °C·h, so there is never an allowance.'
    ]
  }
}

export const termKeys = Object.keys(entries)
/** `building` is what is declared, when it has no homes. */
export function define(key: string, building?: unknown) {
  const ofUse = isOffice(building) ? ofOffices : isBelowAllowance(building) ? ofCanteens : undefined,
    own = building === undefined ? undefined : (ofUse?.[key] ?? withoutHomes[key]),
    entry = (own ?? (entries as Record<string, Record<Language, string[]>>)[key])?.[language()]
  return entry ? { title: entry[0], body: rich(entry[1]) } : undefined
}
