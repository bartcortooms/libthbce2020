// What the file says of insulation, glass and equipment, as found. The reader uses only how thick a construction is.
import type { XmlNode } from '../xml.js'
import { all, nameOf, numeral, one, words, type Units } from './file.js'
import { measured } from './model.js'
import type { Notes } from './notes.js'
import type { AsFound, GbxmlThermal } from './types.js'

const equipment = ['Lighting', 'AirLoop', 'HydronicLoop', 'AirSystem', 'IntEquip', 'ExtEquip', 'ZoneHVACEquipment']
const mostNames = 12

const byId = (nodes: readonly XmlNode[]) => new Map(nodes.map(node => [node.attributes.id ?? '', node]))
function found(node: XmlNode): AsFound | undefined {
  const value = numeral(node.text), angle = numeral(node.attributes.solarIncidentAngle), { unit } = node.attributes
  return Number.isFinite(value) ? { value, ...(unit === undefined ? {} : { unit: words(unit) }), ...(Number.isFinite(angle) ? { angle } : {}) } : undefined
}
function uOf(node: XmlNode): { u?: AsFound } {
  const said = one(node, 'U-value'), u = said && found(said)
  return u ? { u } : {}
}
/** How thick each construction is: the sum of its materials, or nothing when one of them, or a reference, is missing. */
function thickness(root: XmlNode, units: Units, notes: Notes): (construction: XmlNode) => number | undefined {
  const layers = new Map([...byId(all(root, 'Layer'))].map(([id, layer]) => [id, all(layer, 'MaterialId').map(({ attributes }) => attributes.materialIdRef ?? '')]))
  const materials = new Map([...byId(all(root, 'Material'))].map(([id, material]) => {
    const said = one(material, 'Thickness')
    return [id, measured(said, units('length', said), notes, 'Thickness') ?? NaN]
  }))
  const sum = (values: readonly number[]) => values.length ? values.reduce((a, b) => a + b, 0) : NaN
  const ofLayers = new Map([...layers].map(([id, ids]) => [id, sum(ids.map(material => materials.get(material) ?? NaN))]))
  return construction => {
    const thick = sum(all(construction, 'LayerId').map(({ attributes }) => ofLayers.get(attributes.layerIdRef ?? '') ?? NaN))
    return thick > 0 ? thick : undefined
  }
}
export function thermalOf(root: XmlNode, units: Units, notes: Notes): GbxmlThermal {
  const thickOf = thickness(root, units, notes)
  return {
    constructions: all(root, 'Construction').map(node => {
      const thick = thickOf(node)
      return { id: node.attributes.id ?? '', name: nameOf(node), ...uOf(node), ...(thick === undefined ? {} : { thick }) }
    }),
    windows: all(root, 'WindowType').map(node => ({ id: node.attributes.id ?? '', name: nameOf(node), ...uOf(node), shgc: all(node, 'SolarHeatGainCoeff').flatMap(value => found(value) ?? []) })),
    equipment: equipment.flatMap(element => {
      const nodes = all(root, element)
      return nodes.length ? [{ element, count: nodes.length, names: [...new Set(nodes.map(nameOf).filter(Boolean))].slice(0, mostNames) }] : []
    })
  }
}
