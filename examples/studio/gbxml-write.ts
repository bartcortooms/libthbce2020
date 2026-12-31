// A described house as gbXML, and what that file says in another form or not at all. The library writes it and gives codes: here are the words.
import { isShaped } from '../../dist/index.js'
import { writeGbxml } from '../../dist/gbxml/write.js'
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { isDescribed } from './house-kind.ts'
import { isLight, outsideOf } from './wall-side.ts'
import type { GbxmlExportCode, GbxmlExportNote } from '../../dist/gbxml/index.js'
import type { Declared, Inputs } from './types.ts'

/** Only a house with a shape has something to draw. */
export const hasVolumes = isShaped
export const gbxmlOf = (house: Extract<Declared, { shape: unknown }>) =>
  writeGbxml(house, {
    names: {
      ground: L('Rez-de-chaussée', 'Ground floor'),
      upper: L('Étage', 'Upper floor'),
      attic: L('Combles', 'Attic'),
      garage: L('Garage', 'Garage'),
      sunspace: L('Véranda', 'Sunspace')
    }
  })

const words: Record<GbxmlExportCode, (metres: number) => string> = {
  INNER_FACES: metres =>
    L(
      `Les murs sont dessinés par leur face intérieure, sans épaisseur : les surfaces sont ainsi celles du calcul. L’épaisseur, ${n(metres, 2)} m, est notée à part.`,
      `The walls are drawn by their inner face, without thickness, so the areas are those of the calculation. The thickness, ${n(metres, 2)} m, is noted apart.`
    ),
  FLOOR_THICKNESS: metres =>
    L(
      `Le plancher entre les étages n’a pas d’épaisseur non plus : la maison y est plus basse de ${n(metres, 2)} m.`,
      `The floor between the storeys has no thickness either: the house is ${n(metres, 2)} m lower there.`
    ),
  GROUND_FLOOR: () =>
    L(
      'Le sol a la résistance de sa dalle, sans celle de la terre en dessous.',
      'The ground floor has the resistance of its slab, without that of the soil below.'
    ),
  CRAWL_SPACE: () =>
    L(
      'Le vide sanitaire n’est pas un volume : le format a le même mot pour un plancher au-dessus d’un vide et au-dessus de l’air libre.',
      'The crawl space is not a volume: the format has one word for a floor over a crawl space and over the open air.'
    ),
  PARTY_WALL: () =>
    L(
      'Le mur mitoyen est un mur intérieur avec un seul volume : le format n’a pas de maison voisine chauffée.',
      'The party wall is an inner wall with one volume: the format has no heated house next door.'
    ),
  GARAGE_BOX: () =>
    L(
      'Le garage est un volume simple sous un toit plat, sans U pour ses murs.',
      'The garage is a plain volume under a flat roof, without a U for its walls.'
    ),
  LOWER_ATTIC_FLAT: () =>
    L(
      'Le toit à côté de l’étage est à plat, à la hauteur du plafond et avec son U.',
      'The roof beside the upper floor lies flat, at the height of the ceiling and with its U.'
    ),
  ATTIC_FROM_PITCH: () =>
    L(
      'Les combles suivent le contour et la pente, et non la surface déclarée pour leur toit.',
      'The attic follows the outline and the pitch, and not the area declared for its roof.'
    ),
  SOLAR_FACTOR: () =>
    L(
      'Le facteur solaire des fenêtres est celui de l’hiver, sans protection baissée.',
      'The solar factor of the windows is that of winter, with no blind or shutter down.'
    ),
  SUNSPACE_FRAME: metres =>
    L(
      `Chaque paroi de la véranda est une fenêtre avec un bord de ${n(metres * 100, 0)} cm.`,
      `Each side of the sunspace is a window with an edge of ${n(metres * 100, 0)} cm.`
    ),
  THERMAL_BRIDGES: () => L('Les ponts thermiques et leurs ψ.', 'The thermal bridges and their ψ.'),
  EQUIPMENT: () =>
    L(
      'Les équipements : chauffage, eau chaude, ventilation, rafraîchissement, éclairage.',
      'The equipment: heating, hot water, ventilation, cooling, lighting.'
    ),
  AIR: () => L('L’étanchéité à l’air.', 'The airtightness.'),
  INERTIA: () => L('L’inertie.', 'The thermal mass.'),
  ROOMS: () =>
    L(
      'Les pièces et la surface habitable. Chaque étage est un seul volume, avec la surface de sol entre ses murs.',
      'The rooms and the habitable area. Each storey is one volume, with the floor area between its walls.'
    ),
  SHUTTERS: () => L('Les volets et les stores.', 'The shutters and blinds.'),
  SHADES: () =>
    L(
      'Ce qui fait de l’ombre autour des fenêtres et de la maison.',
      'What gives shade around the windows and the house.'
    ),
  COLOURS: () => L('Les teintes des murs et du toit.', 'The colours of the walls and the roof.'),
  REGULATION: () => L('Les plafonds de la RE2020.', 'The RE2020 ceilings.')
}
/** Of a house described on the page, the door is known and counted in the U of the walls. */
const doorWords = (shutters: boolean) =>
  shutters
    ? L(
        'La porte d’entrée, les coffres de volets et le bord des fenêtres sont comptés dans le U des murs, sans ouverture.',
        'The entrance door, the shutter boxes and the edges of the windows are counted in the U of the walls, without an opening.'
      )
    : L(
        'La porte d’entrée et le bord des fenêtres sont comptés dans le U des murs, sans ouverture.',
        'The entrance door and the edges of the windows are counted in the U of the walls, without an opening.'
      )
/** The format can hold the layers of a wall in their order. The page knows only the U of a wall, so it writes none. */
const sideWords = (inputs: Inputs) =>
  outsideOf(inputs)
    ? L(
        'La place de l’isolant des murs, côté extérieur : un mur n’a que son U dans ce fichier, sans ses couches.',
        'The place of the wall insulation, on the outside: a wall has only its U in this file, without its layers.'
      )
    : L(
        'La place de l’isolant des murs, côté intérieur : un mur n’a que son U dans ce fichier, sans ses couches.',
        'The place of the wall insulation, on the inside: a wall has only its U in this file, without its layers.'
      )

/** What the file says in another form, and what it does not say. */
export function gbxmlWords(notes: readonly GbxmlExportNote[], inputs: Inputs) {
  const of = (wanted: GbxmlExportNote['kind']) =>
    notes.filter(({ kind }) => kind === wanted).map(({ code, metres = 0 }) => words[code](metres))
  return {
    otherForm: [...of('other-form'), ...(isDescribed(inputs) ? [doorWords(Boolean(inputs.shutters))] : [])],
    leftOut: [...of('left-out'), ...(isDescribed(inputs) && !isLight(inputs) ? [sideWords(inputs)] : [])]
  }
}
export function gbxmlNotes(notes: readonly GbxmlExportNote[], inputs: Inputs) {
  const { otherForm, leftOut } = gbxmlWords(notes, inputs),
    list = (texts: readonly string[]) =>
      h(
        'ul',
        texts.map(text => h('li', text))
      )
  return [
    h(
      'p',
      L(
        'Ce fichier contient les volumes, les parois et les fenêtres, avec leur U, la latitude, la longitude et l’orientation. Il n’a ni nom ni adresse. Si vous le rouvrez ici, l’Atelier n’en reprend que la forme.',
        'This file holds the volumes, the surfaces and the windows, with their U, the latitude, the longitude and the orientation. It has no name or address. If you open it here again, the Atelier takes only the shape from it.'
      )
    ),
    h('h4', L('Écrit autrement', 'Written in another form')),
    list(otherForm),
    h('h4', L('Absent du fichier', 'Not in the file')),
    list(leftOut)
  ]
}
