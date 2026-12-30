/** Which edition of Annexe III holds, by the date of the permit, where the order of 19 March 2026 changed a number (AMB-363, AMB-491). */
export type AnnexEdition = 'BEFORE_MAY_2026' | 'FROM_MAY_2026';
/** The first day on which that order holds. */
export const FIRST_DAY_OF_2026_EDITION = '2026-05-01';
/** Without a date the edition of 2026 holds. */
export const annexEditionOf = (permitDepositDate: string | undefined): AnnexEdition =>
  permitDepositDate !== undefined && permitDepositDate < FIRST_DAY_OF_2026_EDITION ? 'BEFORE_MAY_2026' : 'FROM_MAY_2026';
