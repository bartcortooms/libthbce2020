/** Explicit method conventions for the compact equipment declarations. */
type AnchorFile = 'A' | 'A4' | 'J';
/** A primary-text line or line range (`A:29523`, `A:18158-18163`), or an accepted AMB decision document (`AMB-063`). */
export type SourceAnchor = `${AnchorFile}:${number}` | `${AnchorFile}:${number}-${number}` | `AMB-${number}`;

/** The entry applies only when the resolved value at `path` is one of `oneOf`. */
export interface ReferenceCondition { readonly path: string; readonly oneOf: readonly unknown[] }

export interface ConventionalEntry {
  readonly bucket: 'CONVENTIONAL';
  /** The engine literal written at the path (the elected status or class), never a caller value. */
  readonly value: unknown;
  /** The method status or class the literal stands for, as the caller would see it. */
  readonly election: string;
  readonly rule: string;
  readonly anchors: readonly SourceAnchor[];
  /** `ENGINEERING_ASSUMPTION` only for an accepted 🔧 AMB decision that the route itself names. */
  readonly authority: 'REGULATORY_TEXT' | 'ENGINEERING_ASSUMPTION';
  readonly ambiguity?: `AMB-${number}`;
  readonly when?: ReferenceCondition;
}

function conventional(value: unknown, election: string, rule: string, anchors: SourceAnchor[],
  extra?: Pick<ConventionalEntry, 'when' | 'ambiguity'> & { authority: ConventionalEntry['authority'] }): ConventionalEntry {
  if (extra === undefined) return { bucket: 'CONVENTIONAL', value, election, rule, anchors, authority: 'REGULATORY_TEXT' };
  return { bucket: 'CONVENTIONAL', value, election, rule, anchors, ...extra };
}

const IDLE_RATIO_DEFAULT = conventional({ status: 'SOURCE_DEFAULT' }, 'Statut_taux = 2 (par défaut)',
  '§8.23.3.6.1: « Statut_taux = 2 : autres cas, valeur par défaut … En mode chauffage ou ECS : Taux = 0,02 »; for a ' +
  'reversible, double- or triple-service machine « La valeur par défaut de Taux est celle du mode chauffage ».',
  ['A:29519-29523', 'A:29527-29529']);
const CONTINUOUS_DEFAULT = (compressorPath: string) => conventional({ status: 'SOURCE_DEFAULT' },
  'Statut_Fonctionnement_Continu = 2 (par défaut)', '« valeur par défaut … LRcontmin = 0,4 ; CcP_LRcontmin = 1 »',
  ['A:29574-29579'], { authority: 'REGULATORY_TEXT', when: { path: `${compressorPath}.kind`, oneOf: ['VARIABLE'] } });

const NON_JOULE_TEMPORAL_DEFAULT = conventional('SOURCE_DEFAULT', 'δθvt_ch à défaut de valeur certifiée',
  '§8.1.3.1.6 Tableau 88: « A défaut de valeur certifiée » 2,0 K without and 1,8 K with total shutoff of the emission.',
  ['A:18158-18163']);

export const CET_METHOD_CONVENTIONS = deepFreeze({
  hysteresis: conventional({ status: 'SOURCE_DEFAULT_2K' } as const, 'δθbase = 2 °C (IdCET output to Th-BCE)',
    '§9.22.3.5 Sorties table « Hystérésis du système de régulation de la base | K | 2 » and Eq. 2262 « L\'hystérésis de ' +
    'régulation du thermostat de la pompe à chaleur est égale à la valeur par défaut : δθbase = 2 °C ».',
  ['A:46844', 'A:47540-47545']) as ConventionalEntry & { readonly value: { readonly status: 'SOURCE_DEFAULT_2K' } },
  compressorControl: conventional('ON_OFF', 'Fonc_compr = 2, cycles marche arrêt (IdCET output to Th-BCE)',
    '§9.22.3.5 Sorties table « Fonc_compr … 2 » and §9.22.3.5.3 « Le compresseur de la pompe à chaleur est supposé ' +
    'fonctionner en cycle marche-arrêt : Fonc_compr=2 ».', ['A:46837', 'A:47529-47530']) as ConventionalEntry & { readonly value: 'ON_OFF' },
  condenserCorrection: conventional({ kind: 'AMB_063_CONVENTIONAL_UAHX' } as const, 'AMB-063 decision D, UAhx = 6·Vtot',
    'Accepted 🔧 engineering reading of the CET condenser exchanger correction (edition-chain evidence), not a printed ' +
    'Th-BCE 2020 rule: UAhx(Vtot) = 6·Vtot W/K from the 2012 fiche, on Vtot = Vtot^IdCET (Eq. 2261) and the Eq. 2118 ' +
    'UAhx(Vtot) form. The compact IdCET declaration uses this convention. Generic products can declare an attributable UA.',
  ['AMB-063', 'A:47536', 'A:45082'], { authority: 'ENGINEERING_ASSUMPTION', ambiguity: 'AMB-063' }) as ConventionalEntry &
    { readonly value: { readonly kind: 'AMB_063_CONVENTIONAL_UAHX' } },
});
/**
 * The compact CET description represents one unit per house (Rdim = 1).
 * IdCET omits Rdim from its outputs (A:46829–46847, §9.22.3.5 A:47420–47546).
 * Its « R_dim … 1 » (A:47152) applies to the identification test.
 */
export const CET_FAMILY_STRUCTURE = deepFreeze({ identicalMachines: 1 } as const);

const AA = 'installation.components.HEATING.generator';

export const AIR_TO_AIR_HEATING_CONVENTIONS = deepFreeze({
  idleRatio: IDLE_RATIO_DEFAULT as ConventionalEntry & { readonly value: { readonly status: 'SOURCE_DEFAULT' } },
  emitterTypology: conventional(4, 'Typo_emetteur_ch = 4', '« 4 : très légère: systèmes à air » — the ' +
    'family\'s emitter is the pump\'s own indoor units.', ['A:27014']) as ConventionalEntry & { readonly value: 4 },
  continuous: CONTINUOUS_DEFAULT(`${AA}.compressor`) as ConventionalEntry & { readonly value: { readonly status: 'SOURCE_DEFAULT' } },
  temporalStatus: NON_JOULE_TEMPORAL_DEFAULT as ConventionalEntry & { readonly value: 'SOURCE_DEFAULT' },
});

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
