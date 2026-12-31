// Writes small invented buildings as gbXML.
export const metric = { length: 'Meters', area: 'SquareMeters', volume: 'CubicMeters', size: 1 }
export const imperial = { length: 'Feet', area: 'SquareFeet', volume: 'CubicFeet', size: 0.3048 }

/** Writes a file. Measures are given in metres and written in the units asked for. */
export function file({ units = metric, storeys, spaces, surfaces, azimuth = 0, rest = '', root = '' }) {
  const n = (value, power = 1) => String(value / units.size ** power)
  const loop = points => `<PlanarGeometry><PolyLoop>${points.map(p => `<CartesianPoint>${p.map(x => `<Coordinate>${n(x)}</Coordinate>`).join('')}</CartesianPoint>`).join('')}</PolyLoop></PlanarGeometry>`
  return `<?xml version="1.0" encoding="UTF-8"?><gbXML xmlns="http://www.gbxml.org/schema" lengthUnit="${units.length}" areaUnit="${units.area}" volumeUnit="${units.volume}" ${root}><Campus id="c">
    <Location><CADModelAzimuth>${azimuth}</CADModelAzimuth></Location><Building id="b" buildingType="SingleFamily">
    ${storeys.map(([id, z]) => `<BuildingStorey id="${id}"><Name>${id}</Name><Level>${n(z)}</Level></BuildingStorey>`).join('')}
    ${spaces.map(({ id, storey, m2, m3, points }) => `<Space id="${id}" buildingStoreyIdRef="${storey}" conditionType="Heated"><Name>${id} &amp; co</Name><Area>${n(m2, 2)}</Area><Volume>${n(m3, 3)}</Volume>${points ? loop(points) : ''}</Space>`).join('')}
    </Building>${surfaces.map(({ type, rooms = [], points, holes = [] }, i) => `<Surface id="s${i}" surfaceType="${type}" constructionIdRef="k">${rooms.map(id => `<AdjacentSpaceId spaceIdRef="${id}"/>`).join('')}${loop(points)}
      ${holes.map(({ type: kind, points: hole }) => `<Opening id="o${i}" openingType="${kind}"><Name>Opening ${i}</Name>${loop(hole)}</Opening>`).join('')}</Surface>`).join('')}
    </Campus><Construction id="k"><U-value unit="WPerSquareMeterK">0.2</U-value><LayerId layerIdRef="l"/></Construction><Layer id="l"><MaterialId materialIdRef="m1"/><MaterialId materialIdRef="m2"/></Layer>
    <Material id="m1"><Thickness unit="Centimeters">20</Thickness></Material><Material id="m2"><Thickness unit="Inches">4</Thickness></Material>${rest}</gbXML>`
}
/** A standing rectangle whose outside is on the right on the way from one point to the other. */
export const upright = ([ax, ay], [bx, by], low, high) => [[ax, ay, low], [bx, by, low], [bx, by, high], [ax, ay, high]]
export const flat = (points, z) => points.map(([x, y]) => [x, y, z])
export const down = (points, z) => flat(points, z).reverse()

export const box = [[0, 0], [10, 0], [10, 8], [0, 8]]
export const rectangle = {
  storeys: [['ground', 0]],
  spaces: [{ id: 'room', storey: 'ground', m2: 80, m3: 200, points: flat(box, 0) }],
  surfaces: [
    ...box.map((a, i) => ({ type: 'ExteriorWall', rooms: ['room'], points: upright(a, box[(i + 1) % 4], 0, 2.5), holes: i ? [] : [{ type: 'OperableWindow', points: upright([2, 0], [3.5, 0], 0.9, 2.1) }] })),
    { type: 'SlabOnGrade', rooms: ['room'], points: down(box, 0) },
    { type: 'Roof', rooms: ['room'], points: flat(box, 2.5) }
  ]
}
