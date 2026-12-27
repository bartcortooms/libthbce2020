// A building of equal homes which a study file describes as one zone and one group, for Th-D and Th-C.
//
// The library calculates such a building as its mean home (AMB-177 and AMB-180). That holds only when every home
// has the same equipment. The functions here compare the records of the homes.
import type { XmlNode } from './rsee-xml.js'

/** What a home has of its own although the equipment is the same: the numbers of its records and its part of the floor. */
const own = new Set(['Index', 'Name', 'Description', 'Rat_s_ch', 'Rat_s_fr', 'Rat_em_e'])

const written = (node: XmlNode, besides?: string): string => node.children.length
  ? '<' + node.name + '>' + node.children.filter(({ name }) => !own.has(name) && name !== besides).map(item => written(item, besides)).join('')
  : '<' + node.name + '>' + node.text.trim()

/** Whether the records say the same of every home. `besides` names a link that the caller follows itself. */
export const alike = (records: readonly XmlNode[], besides?: string) => records.every(record => written(record, besides) === written(records[0]!, besides))

/** Whether the parts of the floor make up the whole. Some files round each part at the fourth digit, so many parts can miss it by more. */
export const wholeFloor = (shares: readonly (number | undefined)[]) =>
  shares.every(share => share !== undefined && share > 0) && Math.abs(shares.reduce<number>((sum, share) => sum + share!, 0) - 1) <= Math.max(1e-4, 5e-5 * shares.length)
