// From the controls to an editable declaration. Every edited value is recorded in the source text,
// so a saved input says which numbers are studio hypotheses.
import { exampleHouse, exampleShell, exampleSystems, exampleDrawing, examplePitched, exampleAttic, exampleFloorCooling,
  exampleFloorPv, exampleFloorCet, exampleVariableFlow, exampleLogs, exampleGasWater, exampleCombi, exampleShading } from '../../dist/index.js'
import { L } from './i18n.js'
import { siteOfZone, zones } from './weather.js'
import { rated, hygro, shuttered } from './typical.js'

export const defaults = Object.freeze({
  example: 'rectangle', system: 'typical', width: 10, bay: 8.5, wall: 0.22, roof: 0.11, glass: 1.25,
  protectedU: 1.06, open: 40, side: 80, turn: 0, filing: '', inertia: 3, q4: 0.5, climate: 'open', zone: 'H2b', future: 'now', json: ''
})

export const houses = () => [
  ['rectangle', L('Plain-pied rectangulaire', 'Single-storey rectangle'), L('76 m² habitables, toit terrasse', '76 m² living area, flat roof')],
  ['shell', L('Enveloppe seule', 'Shell only'), L('Bbio sans équipement', 'Bbio without equipment')],
  ['drawing', L('Plan en L', 'L-shaped plan'), L('76 m² habitables, baies positionnées', '76 m² living area, positioned windows')],
  ['pitched', L('Étage sous rampants', 'Heated gable'), L('2 niveaux, toiture chauffée', '2 storeys, heated roof space')],
  ['attic', L('Étage sous combles perdus', 'Unheated attic'), L('2 niveaux, plafond isolé', '2 storeys, insulated ceiling')],
  ['custom', L('Votre déclaration', 'Your declaration'), L('JSON ou étude importée', 'JSON or imported study')]
]

// The shutter's closed U-value follows its slider, so it is set in `declare`.
const extra = { typical: () => hygro(rated(exampleHouse('air-water'))), hygro: () => hygro(exampleHouse('electric')),
  'variable-flow': exampleVariableFlow, logs: exampleLogs, 'gas-water': exampleGasWater, combi: exampleCombi,
  shutters: exampleShading, 'floor-cooling': exampleFloorCooling, 'floor-pv': exampleFloorPv, 'floor-cet': exampleFloorCet }

export const systems = () => ({
  typical: [L('Maison neuve courante', 'Typical new house'), L('Pompe à chaleur air/eau certifiée (COP 4,5 à 7/35 °C) pour le chauffage et l’eau chaude, ventilation hygroréglable B, volets roulants.', 'Certified air-to-water heat pump (COP 4.5 at 7/35 °C) for heating and hot water, humidity-controlled ventilation (hygro B), roller shutters.')],
  hygro: [L('Électrique + ventilation hygroréglable', 'Electric + humidity-controlled ventilation'), L('Panneaux et ballon électriques, ventilation simple flux hygroréglable B.', 'Electric panels and tank with humidity-controlled single-flow ventilation (hygro B).')],
  electric: [L('Panneaux électriques', 'Electric panels'), L('Panneaux rayonnants de 5 kW et ballon électrique de 200 L.', '5 kW wall panels and a 200 L electric tank.')],
  'electric-pv': [L('Électrique + photovoltaïque', 'Electric + PV'), L('Panneaux et ballon électriques, 3,2 kWc en toiture.', 'Electric panels and tank with 3.2 kWp of roof-mounted PV.')],
  'double-flow': [L('Électrique + double flux', 'Electric + heat recovery'), L('Panneaux et ballon électriques, ventilation double flux avec échangeur à 75 %.', 'Electric panels and tank with balanced ventilation and a 75% exchanger.')],
  shutters: [L('Électrique + volets roulants', 'Electric + shutters'), L('Volets roulants extérieurs manuels sur chaque baie. U nu et U volet fermé déclarés séparément.', 'Manual exterior roller shutters on each window. Bare and shuttered U-values declared separately.')],
  'air-air': [L('Pompe à chaleur air/air', 'Air-to-air heat pump'), L('Split réversible avec refroidissement actif et chauffe-eau thermodynamique.', 'Reversible split with active cooling and a heat pump water heater.')],
  'air-water': [L('Pompe à chaleur air/eau', 'Air-to-water heat pump'), L('Une PAC alimente les radiateurs et un ballon indirect.', 'One heat pump supplies radiators and an indirect tank.')],
  'variable-flow': [L('Radiateurs + loi d’eau', 'Radiators + outdoor reset'), L('PAC partagée, radiateurs à débit variable, température de départ pilotée par l’extérieur.', 'A shared heat pump supplies radiators at variable flow. Outdoor temperature sets the supply temperature.')],
  'floor-cooling': [L('Plancher chauffant + clim séparée', 'Heating floor + separate AC'), L('Une PAC air/eau chauffe la dalle et le ballon. Un split air/air séparé rafraîchit.', 'An air-to-water pump heats the slab and tank. A separate air-to-air split cools the room.')],
  'floor-cet': [L('Plancher chauffant + CET indépendant', 'Heating floor + independent tank'), L('PAC air/eau en chauffage seul et chauffe-eau thermodynamique sans appoint.', 'A heating-only air-to-water pump and a separate heat pump water heater without backup.')],
  'floor-pv': [L('Plancher chauffant + PV', 'Heating floor + PV'), L('PAC air/eau en chauffage seul, chauffe-eau thermodynamique et 3,2 kWc de PV.', 'A heating-only air-to-water pump and heat pump water heater share 3.2 kWp of PV.')],
  gas: [L('Chaudière gaz à condensation', 'Condensing gas boiler'), L('Chauffage gaz par radiateurs et ballon électrique séparé.', 'Gas heating with radiators and a separate electric tank.')],
  combi: [L('Chaudière gaz mixte', 'Gas combi boiler'), L('Une chaudière à condensation chauffe les radiateurs et l’eau à la demande.', 'One condensing gas boiler serves the radiators and heats tap water on demand.')],
  'gas-water': [L('Électrique + chauffe-eau gaz', 'Electric + gas water heater'), L('Panneaux électriques et chauffe-eau gaz instantané de 21 kW, sans ballon.', 'Electric heating panels and a 21 kW instantaneous gas water heater. No storage tank.')],
  logs: [L('Poêle à bûches + panneaux', 'Log stove + electric panels'), L('Un poêle à chargement manuel assiste les panneaux. Ballon électrique.', 'A manually fired stove helps the electric panels. An electric cylinder serves the taps.')],
  pellet: [L('Poêle à granulés', 'Pellet stove'), L('Poêle à granulés avec panneaux d’appoint et ballon électrique.', 'Pellet stove with supplementary panels and an electric tank.')]
})
export const shutterSystems = ['shutters', 'typical']
export const systemKeys = Object.keys(systems()).filter(key => exampleSystems.includes(key) || key in extra)

const drawings = { drawing: exampleDrawing, pitched: examplePitched, attic: exampleAttic }
export const isDrawn = example => example in drawings
export const isSection = example => example === 'pitched' || example === 'attic'

function change(target, key, value, description) {
  if (target[key] === value) return
  target[key] = value
  target.source += ' · Studio assumption for ' + description + ' = ' + value
}

/** What a variant of an imported study may change: a share of the declared U-values, or one declared value. */
export const editRanges = { wall: [0.3, 2], roof: [0.3, 2], glass: [0.5, 3], q4: [0.1, 1.7] }

/** The opaque exterior elements of an expanded study that an edit applies to. */
export const opaque = (house, key) => house.building.envelope[key + 's'].filter(item => item.declaredEffectiveBoundary?.bTherm === 1)
const mean = (items, read) => {
  const area = items.reduce((sum, item) => sum + item.area, 0)
  return area ? items.reduce((sum, item) => sum + item.area * read(item), 0) / area : undefined
}
/** Area-weighted declared values of an expanded study, for the lines of the sheet. */
export function declared(house) {
  const { envelope, zones: [zone] } = house.building
  return { wall: mean(opaque(house, 'wall'), item => item.uValue), roof: mean(opaque(house, 'roof'), item => item.uValue),
    glass: mean(envelope.windows, item => item.uValue), windowM2: envelope.windows.reduce((sum, item) => sum + item.area, 0),
    q4: zone.effectiveQ4PaSurf, areaM2: zone.groups[0].area }
}
function edited(value, edits) {
  if (!isExpanded(value)) throw new Error(L('Cette déclaration ne peut pas être modifiée ligne par ligne.', 'This declaration cannot be changed line by line.'))
  const house = structuredClone(value)
  for (const key of ['wall', 'roof']) if (edits[key]) for (const item of opaque(house, key)) item.uValue *= edits[key]
  if (edits.glass) for (const bay of house.building.envelope.windows) {
    const ratio = Math.min(1, edits.glass / bay.uValue)
    bay.uValue *= ratio
    if (bay.uValueWithPM !== undefined) bay.uValueWithPM *= ratio
  }
  if (edits.q4) house.building.zones[0].effectiveQ4PaSurf = edits.q4
  return house
}

/** True when two sets of controls declare the same house under the same weather. */
export const sameHouse = (a, b) => [...Object.keys(defaults), 'edits'].every(key => (key === 'json' && a.example !== 'custom' && b.example !== 'custom') ||
  (a[key] === b[key]) || (key === 'edits' && JSON.stringify(a.edits) === JSON.stringify(b.edits)))

/** Build the declaration for the current controls. Throws on invalid custom JSON. */
export function declare(inputs) {
  const type = inputs.example
  if (type === 'custom') {
    const value = JSON.parse(inputs.json)
    // An expanded envelope study (BioclimaticDeclaration, for example an imported RSEE) keeps its site in the building.
    const site = siteOfDeclaration(value)
    if (!site || typeof site !== 'object')
      throw new Error(L('Fournissez une déclaration House, Drawing, Shell ou ShellDrawing avec son site.', 'Provide a House, Drawing, Shell or ShellDrawing JSON document with its site.'))
    if (!zones.includes(site.climateZone ?? site.zone))
      throw new Error(L('La zone climatique du site manque ou n’existe pas : attendu H1a, H1b, H1c, H2a, H2b, H2c, H2d ou H3.', 'The climate zone of the site is missing or unknown: expected H1a, H1b, H1c, H2a, H2b, H2c, H2d or H3.'))
    return inputs.edits ? edited(value, inputs.edits) : value
  }
  const drawn = isDrawn(type)
  let house = type === 'shell' ? exampleShell() : drawn ? drawings[type]()
    : inputs.system in extra ? extra[inputs.system]() : exampleHouse(inputs.system)
  if (type === 'rectangle' && inputs.system === 'typical') house = shuttered(house, inputs.protectedU)
  if (type === 'shell' && inputs.filing) {
    // Facts about the flat-roof teaching house only. Imported files own their filing.
    house.bbioFiling = {
      permitDepositDate: inputs.filing, applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
      noiseBasis: 'CHAPTER_V_ESTABLISHED', finishedAtticFloorAreaBelow1p8: 0
    }
    if (inputs.filing >= '2026-07-01') house.bbioFiling.ceilingHeight = {
      basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT', meters: 2.5, source: 'Classroom shell · uniform 2.5 m throughout the 76 m² dwelling'
    }
  }
  // The example houses stand at the reference weather station of the chosen zone.
  house.site = { ...house.site, ...siteOfZone(inputs.zone) }
  const envelope = house.envelope
  const wall = drawn ? envelope.wallConstructions.masonry : envelope.wall
  change(wall, 'uValue', inputs.wall, 'wall U in W/(m²·K)')
  const top = type === 'attic' ? envelope.ceiling : type === 'pitched' ? envelope.roofConstructions.tiles : envelope.roof
  change(top, 'uValue', inputs.roof, (type === 'attic' ? 'ceiling' : 'roof') + ' U in W/(m²·K)')
  const glazing = envelope.windowTypes.clear
  change(glazing, 'uValue', inputs.glass, 'window U in W/(m²·K)')
  if (type === 'rectangle' && shutterSystems.includes(inputs.system))
    change(glazing, 'uValueWithPM', inputs.protectedU, 'window U with shutter closed in W/(m²·K)')
  change(glazing, 'aouvMaxFraction', inputs.open / 100, 'maximum opening fraction')
  if (house.inertia?.daily && house.inertia.daily.inertiaClass !== inputs.inertia) house.inertia.daily.inertiaClass = inputs.inertia
  if ('q4PaSurf' in house) house.q4PaSurf = inputs.q4
  if (drawn) {
    if (!isSection(type)) house.house.rotationClockwiseDegrees = inputs.turn
    const ground = isSection(type) ? house.house.levels[0].drawing : house.house
    const bay = ground.bays.find(item => item.id === 'living')
    bay.widthM = inputs.bay / bay.heightM
  } else {
    const geometry = house.geometry
    geometry.depthM = geometry.widthM * geometry.depthM / inputs.width
    geometry.widthM = inputs.width
    for (const bridge of envelope.bridges.slice(0, 2)) bridge.lengthM = 2 * (inputs.width + geometry.depthM)
    envelope.windows.find(window => window.facade === 'SOUTH').areaM2 = inputs.bay
    // New houses of this size have about 18 m² of windows and a ground floor near U = 0.17 W/(m²·K)
    // (observatory medians). The example's side windows and slab insulation are set accordingly.
    // The large bay slides. The other windows are casements, which open wider (Annexe III §5.13.3.2.4, Table 44: 40 % and 80 %).
    envelope.windowTypes.casement = { ...structuredClone(glazing), aouvMaxFraction: inputs.side / 100, openingType: 'française',
      source: glazing.source + ' · Studio assumption for casement windows: maximum opening fraction = ' + inputs.side / 100 }
    for (const [facade, area] of [['WEST', 3.5], ['EAST', 3.5], ['NORTH', 2.5]]) Object.assign(envelope.windows.find(window => window.facade === facade), { areaM2: area, typeId: 'casement' })
    envelope.slab = { ...envelope.slab, effectiveFloorResistance: 4.49,
      source: envelope.slab.source + ' · Studio assumption for slab insulation resistance in m²·K/W = 4.49 and side windows = 3.5, 3.5 and 2.5 m²' }
  }
  return house
}

const facades = ['SOUTH', 'EAST', 'NORTH', 'WEST']

/**
 * A drawable massing in metres: footprint counter-clockwise from the south-west corner with y to the north,
 * openings positioned along the edges and an optional gable. Compact houses have no declared opening
 * positions, so their windows are centred and only their areas are exact.
 */
export function massing(house) {
  if (!house || typeof house !== 'object') return undefined
  try {
    if ('geometry' in house && house.geometry?.widthM) {
      const { widthM: w, depthM: d, heightM: z } = house.geometry
      const windows = (house.envelope?.windows ?? []).map((bay, index) => {
        const edge = facades.indexOf(bay.facade)
        const length = edge % 2 ? d : w
        const height = Math.min(z - 0.5, bay.areaM2 > 4 ? 2.05 : 1.25)
        const width = Math.min(length - 0.4, bay.areaM2 / height)
        return { index, edge, start: (length - width) / 2, width, sill: bay.areaM2 > 4 ? 0.15 : 0.9, height, areaM2: bay.areaM2 }
      })
      return { footprint: [[0, 0], [w, 0], [w, d], [0, d]], faces: ['south', 'east', 'north', 'west'], height: z,
        windows, rotation: 0, schematic: true }
    }
    const plan = house.house
    if (!plan) return undefined
    const levels = plan.levels?.map(level => ({ ...level.drawing, elevation: level.elevationM })) ?? [{ ...plan, elevation: 0 }]
    const ground = levels[0]
    const footprint = ground.exteriorVertices.map(v => [v.xM, v.yM])
    const faces = ground.faces.map(face => face.id)
    const windows = []
    for (const level of levels) for (const bay of level.bays ?? []) {
      windows.push({ index: windows.length, edge: level.faces.findIndex(face => face.id === bay.faceId), start: bay.startM,
        width: bay.widthM, sill: level.elevation + bay.sillM, height: bay.heightM, areaM2: bay.widthM * bay.heightM })
    }
    const top = levels.at(-1)
    const result = { footprint, faces, windows, rotation: ground.rotationClockwiseDegrees ?? 0, schematic: false,
      height: top.elevation + top.exteriorHeightM }
    if (plan.roofProfile) {
      result.height = top.elevation + plan.roofProfile.exteriorEavesHeightM
      result.ridge = top.elevation + plan.roofProfile.exteriorRidgeHeightM
      result.ridgeAxis = plan.ridgeAxis === 'NORTH_SOUTH' ? 'y' : 'x'
      result.attic = plan.occupancy === 'LOST_ATTIC'
      result.floors = levels.map(level => level.elevation).slice(1)
    }
    return result
  } catch {
    return undefined
  }
}

/** The site of a compact declaration, or the location of an expanded envelope study. */
export const siteOfDeclaration = house => house?.site ?? house?.building?.location
/** True for an expanded envelope study, which has component lists in place of a drawable geometry. */
export const isExpanded = house => Boolean(house?.building) && !house?.site

export function siteText(site) {
  const zone = site.climateZone ?? site.zone
  return zone + ' · ' + site.altitude + ' m · ' + site.latitude + '°, ' + site.longitude + '°'
}
