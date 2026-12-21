/** Ordinary new metropolitan single dwellings. DH-only and Bbio-only routes
 * have independent applicability before this library's all-indicator window. */
export type ResidentialEdition = 'BEFORE_RETEX_2024' | 'RETEX_2024' | 'GTM_2026' | 'RIVATON_2026';

export function isPermitDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value.slice(0, 4) !== '0000' &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

/**
 * ✅ Annexe R.172-4, version of 1 July 2022, then décrets 2024-1258 art. 3,
 * 2026-16 art. 6 and 2026-200 art. 3.
 * The 2024 start is the scope verified here, not the commencement of RE2020.
 */
export function residentialEdition(date: unknown): ResidentialEdition | undefined {
  if (!isPermitDate(date) || date < '2024-01-01') return undefined;
  if (date < '2025-01-01') return 'BEFORE_RETEX_2024';
  if (date < '2026-05-01') return 'RETEX_2024';
  return date < '2026-07-01' ? 'GTM_2026' : 'RIVATON_2026';
}

/** ✅ Arrêté du 19 mars 2026, replacement Annexe IV from May. */
export function uses2026Envelope(edition: ResidentialEdition): boolean {
  return edition === 'GTM_2026' || edition === 'RIVATON_2026';
}
