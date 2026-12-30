// How many results of real studies come close to those of their files, for the page and for both editions of docs/official-results.md.
// tests/compared.test.js holds the tables of those documents to these numbers.

/** `of` is how many were compared, buildings for Bbio and Cep and values for DH. DH is that of the study for DH and Cep, but for one value of a study for DH alone. The others are those within so many percent. */
interface Counts {
  readonly of: number
  readonly within1: number
  readonly within2?: number
  readonly within3?: number
  readonly within5: number
}
type Figure = 'bbio' | 'dh' | 'cep'

export const asPublished: Readonly<Record<Figure, Counts>> = {
  bbio: { of: 76, within1: 32, within2: 42, within5: 55 },
  dh: { of: 107, within1: 7, within3: 18, within5: 31 },
  cep: { of: 72, within1: 22, within2: 38, within3: 49, within5: 63 }
}
/** With the rules that official results seem to follow. */
export const closest: Readonly<Record<Figure, Counts>> = {
  bbio: { of: 76, within1: 73, within2: 76, within5: 76 },
  dh: { of: 107, within1: 73, within3: 103, within5: 107 },
  cep: { of: 72, within1: 66, within2: 71, within3: 71, within5: 71 }
}
