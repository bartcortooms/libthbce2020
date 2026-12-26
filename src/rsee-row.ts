// A building of equal homes which a study file describes as one zone and one group, for Th-D and Th-C.
//
// The library calculates such a building as its mean home (AMB-177 and AMB-180). That holds only when every home
// has the same equipment. The functions here compare the records of the homes.
import type { XmlNode } from './rsee-xml.js'

/** What a home has of its own although the equipment is the same: the numbers of its records and its part of the floor. */
const own = new Set(['Index', 'Name', 'Description', 'Rat_s_ch', 'Rat_em_e'])

const written = (node: XmlNode): string => node.children.length
  ? '<' + node.name + '>' + node.children.filter(item => !own.has(item.name)).map(written).join('')
  : '<' + node.name + '>' + node.text.trim()

/** Whether the records say the same of every home. */
export const alike = (records: readonly XmlNode[]) => records.every(record => written(record) === written(records[0]!))

/** Whether the parts of the floor make up the whole. The files round them at the sixth or seventh digit. */
export const wholeFloor = (shares: readonly (number | undefined)[]) =>
  shares.every(share => share !== undefined && share > 0) && Math.abs(shares.reduce<number>((sum, share) => sum + share!, 0) - 1) <= 1e-4
