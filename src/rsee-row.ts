// A building of equal homes which a study file describes as one zone and one group, for Th-D and Th-C.
//
// The library calculates such a building as its mean home (AMB-177 and AMB-180). That holds only when every home
// has the same equipment. The functions here compare the records of the homes.
import type { XmlNode } from './rsee-xml.js'

/** What a home has of its own although the equipment is the same: the numbers of its records and its part of the floor. */
const own = new Set(['Index', 'Name', 'Description', 'Rat_s_ch', 'Rat_s_fr', 'Rat_em_e'])

/** The airflow of a fan in an emitter, where that fan takes no power: there is none, and the number means nothing. */
const ofNoFan = ({ children }: XmlNode) => {
  const powers = children.filter(({ name }) => /^P_VCV_/i.test(name))
  return powers.length > 0 && powers.every(({ text }) => Number(text) === 0) ? /^Q_v_recirc_/i : undefined
}

function written(node: XmlNode, besides: readonly string[]): string {
  if (!node.children.length) return '<' + node.name + '>' + node.text.trim()
  const idle = ofNoFan(node)
  return '<' + node.name + '>' + node.children.filter(({ name }) => !own.has(name) && !besides.includes(name) && !idle?.test(name)).map(item => written(item, besides)).join('')
}

/** Whether the records say the same of every home. `besides` names what the caller compares or adds up itself. */
export const alike = (records: readonly XmlNode[], ...besides: readonly string[]) => records.every(record => written(record, besides) === written(records[0]!, besides))

/** Whether the parts of the floor make up the whole. Some files round each part at the fourth digit, so many parts can miss it by more. */
export const wholeFloor = (shares: readonly (number | undefined)[]) =>
  shares.every(share => share !== undefined && share > 0) && Math.abs(shares.reduce<number>((sum, share) => sum + share!, 0) - 1) <= Math.max(1e-4, 5e-5 * shares.length)

/**
 * What raises the part of the floor of each emitter to its share of the heat. The text allows a sum below 1, for rooms without
 * an emitter, and divides each part by it (Annexe III p. 520, Eq. 797, AMB-258). Undefined for a sum of 0 or above 1.
 */
export function raisedBy(parts: readonly (number | undefined)[]): number | undefined {
  if (wholeFloor(parts)) return 1
  const sum = parts.reduce<number>((total, part) => total + (part ?? 0), 0)
  return sum < 1 && parts.every(part => part !== undefined && part > 0) ? 1 / sum : undefined
}
