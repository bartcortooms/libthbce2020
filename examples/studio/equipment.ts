// The equipment as separate settings: their words, what the calculation accepts together, and what has to follow when
// one of them changes. The tests compile every combination in every house and compare the answer with these rules.
import { fanPlaces, placedFans } from './fans.ts'
import { L, n } from './i18n.ts'
import { describedBy } from './own.ts'
import { bufferOf } from './buffer.ts'
import { upstairsOf } from './heated-floors.ts'
import { airFlow, beyondStove, hasHygro, hygroW } from './fitted.ts'
import { airRefusal, besideHeating, fanW, onExtract } from './extract-water.ts'
import { garaged, garagePipeM, inGarage } from './garage-water.ts'
import { grounds, isGround, type Ground } from './ground.ts'
import { groundOf } from './own-ground.ts'
import { exchangerShort, sheetWords } from './product-words.ts'
import { reach } from './rooms.ts'
import { isDescribed } from './house-kind.ts'
import type { GroundKey } from './ground-values.ts'
import type { Equipment, Heat, Inputs, Patch, Vent, Water } from './types.ts'

export type EquipmentKey = keyof Equipment
export const equipmentKeys: EquipmentKey[] = ['heat', 'water', 'vent', 'cooling', 'fans', 'solar']
type Words = [words: string, value: string]

const heats = (): Record<Heat, Words> => ({
  pump: [
    L('pompe à chaleur air/eau', 'air-to-water heat pump'),
    L('radiateurs, COP 4,5 certifié à 7/35 °C, 5,5 kW', 'radiators, certified COP 4.5 at 7/35 °C, 5.5 kW')
  ],
  floor: [
    L('la même pompe, plancher chauffant', 'the same pump, heated floor'),
    L('eau à 35 °C dans le plancher', 'water at 35 °C in the floor')
  ],
  air: [
    L('pompe à chaleur air/air', 'air-to-air heat pump'),
    L('split de 4 kW, valeurs par défaut de la méthode', '4 kW split, default values of the method')
  ],
  'air-living': [
    L('pompe à chaleur air/air dans le séjour', 'air-to-air heat pump in the living room'),
    L(
      '4,5 kW, valeurs par défaut de la méthode, et des radiateurs électriques dans les autres pièces',
      '4.5 kW, default values of the method, and electric heaters in the other rooms'
    )
  ],
  gas: [L('chaudière gaz', 'gas boiler'), L('à condensation, 10 kW, radiateurs', 'condensing, 10 kW, radiators')],
  pellet: [
    L('poêle à granulés', 'pellet stove'),
    L('5 kW dans le séjour, panneaux électriques ailleurs', '5 kW in the living room, electric panels elsewhere')
  ],
  logs: [
    L('poêle à bûches', 'log stove'),
    L('4,5 kW, en appoint de panneaux électriques', '4.5 kW, a help to electric panels')
  ],
  panels: [
    L('radiateurs électriques', 'electric heaters'),
    L('panneaux rayonnants, thermostat sans certificat', 'radiant panels, thermostat without a certificate')
  ],
  'panels-certified': [
    L('radiateurs électriques certifiés', 'certified electric heaters'),
    L('panneaux rayonnants, thermostat certifié à 0,2 °C près', 'radiant panels, thermostat certified to within 0.2 °C')
  ],
  // What they are worth follows in `onGround`, with what the visitor said.
  ground: [L('pompe à chaleur géothermique', 'ground-source heat pump'), ''],
  'ground-floor': [L('géothermique, plancher chauffant', 'ground-source, heated floor'), ''],
  'ground-cooled': [L('géothermique, plancher rafraîchi l’été', 'ground-source, floor cooled in summer'), ''],
  'pump-default': [
    L('pompe à chaleur air/eau sans certificat', 'air-to-water heat pump, no certificate'),
    L('radiateurs, valeurs par défaut de la méthode', 'radiators, default values of the method')
  ],
  'pump-reset': [
    L('pompe à chaleur air/eau, loi d’eau', 'air-to-water heat pump, outdoor reset'),
    L(
      'radiateurs à débit variable, l’eau suit la température du dehors',
      'variable-flow radiators, water follows the outdoor temperature'
    )
  ],
  'floor-default': [
    L('plancher chauffant, pompe sans certificat', 'heated floor, pump with no certificate'),
    L('valeurs par défaut de la méthode', 'default values of the method')
  ]
})
const waters = (): Record<Water, Words> => ({
  same: [
    L('la machine du chauffage', 'the heating machine'),
    L('elle chauffe aussi un ballon', 'it heats a tank as well')
  ],
  'heat-pump': [
    L('chauffe-eau thermodynamique', 'heat pump water heater'),
    L('sa propre petite pompe à chaleur, 200 L', 'a small heat pump of its own, 200 L')
  ],
  'heat-pump-extract': [
    L('chauffe-eau thermodynamique sur l’air extrait', 'heat pump water heater on extracted air'),
    L(
      '200 L, prend sa chaleur dans l’air que la ventilation sort de la maison',
      '200 L, takes its heat from the air that the ventilation takes out of the house'
    )
  ],
  tank: [L('ballon électrique', 'electric tank'), L('200 L, une résistance', '200 L, an immersion element')],
  'heat-pump-garage': [
    L('chauffe-eau thermodynamique dans le garage', 'heat pump water heater in the garage'),
    L(`200 L, avec ${garagePipeM} m de tuyau dans le garage`, `200 L, with ${garagePipeM} m of pipe in the garage`)
  ],
  'tank-garage': [
    L('ballon électrique dans le garage', 'electric tank in the garage'),
    L(`200 L, avec ${garagePipeM} m de tuyau dans le garage`, `200 L, with ${garagePipeM} m of pipe in the garage`)
  ],
  gas: [L('chauffe-eau gaz', 'gas water heater'), L('instantané, 21 kW, sans ballon', 'instantaneous, 21 kW, no tank')],
  solar: [
    L('chauffe-eau solaire', 'solar water heater'),
    L(
      '4 m² de capteurs vers le sud, inclinés à 40°, ballon de 300 L, appoint électrique',
      '4 m² of collectors facing south at 40°, 300 L tank, electric backup'
    )
  ],
  'heat-pump-only': [
    L('chauffe-eau thermodynamique sans appoint', 'heat pump water heater, no backup'),
    L('200 L, sans résistance', '200 L, no immersion element')
  ]
})
const vents = (flow: number, fanW: number, exchanger: string): Record<Vent, Words> => ({
  hygro: [
    L('simple flux hygroréglable', 'extraction that follows humidity'),
    L(`hygro B, ventilateur de ${n(fanW, 0)} W`, `hygro B, ${n(fanW, 0)} W fan`)
  ],
  fixed: [
    L('simple flux à débit fixe', 'extraction at a fixed rate'),
    L(`${flow} m³/h en permanence`, `${flow} m³/h at all times`)
  ],
  recovery: [
    L('double flux', 'heat recovery'),
    L(`${exchanger}, ${flow} m³/h, deux ventilateurs`, `${exchanger}, ${flow} m³/h, two fans`)
  ]
})
/** What a described house says of its rooms. The other houses have four main rooms, a bathroom and a WC. */
const roomsOf = (inputs: Inputs) => {
  const { answers, floors } = describedBy(inputs)
  return { ...answers, floors }
}
const flowOf = (inputs: Inputs) => (isDescribed(inputs) ? airFlow(roomsOf(inputs)) : 90)
/** The power of the fan of a system that follows humidity: another one where the water heater draws the air. */
function hygroFan(inputs: Inputs) {
  if (!isDescribed(inputs)) return 7
  return onExtract(inputs.water) ? fanW(roomsOf(inputs)) : hygroW(roomsOf(inputs))
}
const upstairs = (inputs: Inputs) => (asksFloors(inputs) ? upstairsOf(inputs) : 'slab')
/** What two storeys change in the heating. It is said before the choice is made. */
function onTwoStoreys(inputs: Inputs) {
  switch (inputs.heat) {
    case 'air':
      return L('une unité intérieure par étage', 'one indoor unit per floor')
    case 'floor':
    case 'floor-default':
    case 'ground-floor':
    case 'ground-cooled':
      return upstairs(inputs) === 'both'
        ? L('le plancher chauffe aux deux niveaux', 'the floor heats on both storeys')
        : upstairs(inputs) === 'radiators'
          ? L('la dalle chauffe en bas, des radiateurs à l’étage', 'the slab heats downstairs, radiators upstairs')
          : L('seule la dalle du rez-de-chaussée chauffe', 'only the ground-floor slab heats')
    case 'air-living':
      return L('l’unité est au rez-de-chaussée', 'the unit is downstairs')
    case 'pellet':
    case 'logs':
      if (isDescribed(inputs)) return L('dans le séjour, au rez-de-chaussée', 'in the living room, downstairs')
      return L(
        'dans le séjour, au rez-de-chaussée ; deux chambres et la salle de bains sont à l’étage',
        'in the living room, downstairs; two bedrooms and the bathroom are upstairs'
      )
  }
  return undefined
}
const storeyed = (inputs: Inputs) =>
  inputs.example === 'pitched' ||
  inputs.example === 'attic' ||
  (isDescribed(inputs) && describedBy(inputs).floors.length > 1)
/** What a pellet stove leaves to the electric heaters of a large house. */
function farRooms(inputs: Inputs) {
  const count = (isDescribed(inputs) && inputs.heat === 'pellet' && beyondStove(roomsOf(inputs))?.length) || 0
  if (!count) return undefined
  const [quantity, french, english] =
    count > 1 ? [n(count, 0), 'chambres n’ont', 'bedrooms have'] : [L('une', 'one'), 'chambre n’a', 'bedroom has']
  return L(
    `la méthode limite la zone d’un poêle à ${reach} m², donc ${quantity} ${french} que des panneaux électriques`,
    `the method limits the area of a stove to ${reach} m², so ${quantity} ${english} electric panels alone`
  )
}
/** How many fans, in which rooms. */
function fanWords(inputs: Inputs): Words {
  if (inputs.fans === 'none') return [L('non', 'no'), L('aucun ventilateur', 'no fan')]
  const { living, bedrooms } = placedFans(inputs),
    count = bedrooms?.rooms.length ?? 0,
    names = {
      living: L('dans le séjour', 'in the living room'),
      bedrooms: L('dans les chambres', 'in the bedrooms'),
      both: L('séjour et chambres', 'living room and bedrooms')
    }
  return [
    names[inputs.fans],
    [
      living ? L(`${living.count} dans le séjour`, `${living.count} in the living room`) : '',
      bedrooms
        ? L(
            `${count} pour ${bedrooms.of} chambre${bedrooms.of > 1 ? 's' : ''}`,
            `${count} for ${bedrooms.of} bedroom${bedrooms.of > 1 ? 's' : ''}`
          )
        : ''
    ]
      .filter(Boolean)
      .join(', ')
  ]
}
/** The tank between the heat pump and the rooms. */
function bufferWords(inputs: Inputs) {
  const buffer = bufferOf(inputs)
  return (
    buffer &&
    L(
      `ballon tampon de ${buffer.litres} L à ${buffer.setpointC} °C`,
      `${buffer.litres} L buffer tank at ${buffer.setpointC} °C`
    )
  )
}
/** One setting of the equipment in words, and what the calculation takes. */
/** The probe and the machine of a heat pump on the ground in short, and whether they are assumed. */
function onGround(heat: Ground, inputs: Inputs) {
  const { values, keys, given } = groundOf(inputs),
    length = n(values.probeM, 0),
    cop = n(values.pumpCop, 1) + (own(inputs, 'pumpCop') ? '' : L(' supposé', ' assumed'))
  if (heat === 'ground')
    return L(
      `radiateurs, chaleur prise au sol par une sonde de ${length} m, COP ${cop}`,
      `radiators, heat taken from the ground by a ${length} m probe, COP ${cop}`
    )
  if (heat === 'ground-floor')
    return L(
      `eau à 35 °C dans le plancher, sonde de ${length} m, COP ${cop}`,
      `water at 35 °C in the floor, ${length} m probe, COP ${cop}`
    )
  const known = !given
    ? L(', valeurs supposées', ', assumed values')
    : given < keys.length
      ? L(', valeurs en partie supposées', ', values partly assumed')
      : ''
  return L(
    `eau à 35 °C dans le plancher l’hiver, à ${n(values.floorWater, 1)} °C l’été, sonde de ${length} m${known}`,
    `water at 35 °C in the floor in winter, at ${n(values.floorWater, 1)} °C in summer, ${length} m probe${known}`
  )
}
const own = (inputs: Inputs, key: GroundKey) => isDescribed(inputs) && describedBy(inputs).own[key] !== undefined
export function equipmentWords(key: EquipmentKey, inputs: Inputs): Words {
  switch (key) {
    case 'heat': {
      const [words, fixed] = heats()[inputs.heat],
        value = isGround(inputs.heat) ? onGround(inputs.heat, inputs) : (sheetWords(inputs) ?? fixed),
        floors = storeyed(inputs) ? onTwoStoreys(inputs) : undefined
      return [words, [value, bufferWords(inputs), floors, farRooms(inputs)].filter(Boolean).join(L(' ; ', '; '))]
    }
    case 'water':
      return inputs.water === 'same' && inputs.heat === 'gas'
        ? [L('la chaudière', 'the boiler'), L('à la demande, sans ballon', 'on demand, no tank')]
        : waters()[inputs.water]
    case 'vent':
      return vents(flowOf(inputs), hygroFan(inputs), exchangerShort(inputs))[inputs.vent]
    case 'cooling':
      return !inputs.cooling
        ? [L('non', 'no'), L('aucun climatiseur', 'no air conditioner')]
        : inputs.heat === 'air'
          ? [L('oui', 'yes'), L('le split du chauffage, inversé l’été', 'the heating split, reversed in summer')]
          : inputs.heat === 'air-living'
            ? [
                L('oui', 'yes'),
                L(
                  'un split de 3 kW à part : ici, celui du séjour ne fait que chauffer',
                  'a 3 kW split of its own: here the one in the living room only heats'
                )
              ]
            : [L('oui', 'yes'), L('un split de 3 kW, en plus du chauffage', 'a 3 kW split, beside the heating')]
    case 'fans':
      return fanWords(inputs)
    case 'solar':
      return inputs.solar
        ? [
            L('oui', 'yes'),
            L('3,2 kWc, 8 panneaux vers le sud, inclinés à 20°', '3.2 kWp, 8 panels facing south at 20°')
          ]
        : [L('non', 'no'), L('aucun panneau', 'no panel')]
  }
}

/** The ways to heat the water that go with each heating, the one that follows by itself first. */
const together: Record<Heat, Water[]> = {
  pump: ['same', 'heat-pump', 'tank'],
  floor: ['same', 'heat-pump'],
  air: ['heat-pump', 'tank'],
  'air-living': ['heat-pump', 'tank'],
  gas: ['same', 'heat-pump', 'tank'],
  pellet: ['heat-pump', 'tank'],
  logs: ['tank'],
  panels: ['heat-pump', 'tank', 'solar', 'gas'],
  'panels-certified': ['heat-pump', 'tank', 'solar', 'gas'],
  ground: ['same'],
  'ground-floor': ['same'],
  'ground-cooled': ['same'],
  'pump-default': ['same', 'heat-pump', 'tank'],
  'pump-reset': ['same'],
  'floor-default': ['same', 'heat-pump', 'heat-pump-only']
}
/** Whether a tank can stand in a garage here: the visitor's house has one on its plan. */
export const hasGarage = (inputs: Inputs) => isDescribed(inputs) && Boolean(describedBy(inputs).shape.garage)
/** The values of each part of the equipment that this page knows, whatever goes together. */
export const equipmentValues = (): Record<EquipmentKey, readonly unknown[]> => ({
  heat: Object.keys(together),
  water: (Object.keys(waters()) as Water[]).filter(water =>
    Object.values(together).flat().includes(besideHeating(water))
  ),
  vent: ['hygro', 'fixed', 'recovery'],
  cooling: [true, false],
  fans: fanPlaces,
  solar: [true, false]
})
/** The useful area of each floor, where it can be more than a stove or one indoor unit may heat. */
const floorsOf = (inputs: Inputs) =>
  isDescribed(inputs) ? describedBy(inputs).floors : inputs.example === 'rectangle' ? [inputs.size] : []
/** Why a stove cannot heat this house, or nothing. */
function stoveRefusal(inputs: Inputs) {
  if (floorsOf(inputs).reduce((sum, area) => sum + area, 0) <= reach) return undefined
  if (isDescribed(inputs) && inputs.heat === 'pellet')
    return beyondStove(roomsOf(inputs))
      ? undefined
      : L(
          `La méthode limite la zone d’un poêle à ${reach} m². Ici il ne chaufferait pas plus que les panneaux électriques, et le calcul ne connaît pas ce cas.`,
          `The method limits the area of a stove to ${reach} m². Here it would heat no more than the electric panels, and the calculation does not know that case.`
        )
  const limit = L(
    `La méthode limite la zone d’un poêle à ${reach} m².`,
    `The method limits the area of a stove to ${reach} m².`
  )
  return isDescribed(inputs)
    ? limit +
        L(
          ' Pour un poêle à bûches, le calcul ne connaît pas encore de pièces au-delà.',
          ' For a log stove the calculation does not know any rooms beyond it yet.'
        )
    : limit
}
/** Whether the area of the living room counts: it is what a stove or an air unit heats alone. */
export const asksLiving = ({ heat }: Inputs) => heat === 'pellet' || heat === 'logs' || heat === 'air-living'
const floorHeats: readonly Heat[] = ['floor', 'floor-default', 'ground-floor', 'ground-cooled']
/** Whether a heated floor can be upstairs too: only then does the form ask. */
export const asksFloors = (inputs: Inputs) =>
  isDescribed(inputs) && floorHeats.includes(inputs.heat) && describedBy(inputs).floors.length > 1
/** Why this heating and this hot water do not go together here, or nothing. */
function pairRefusal(inputs: Inputs) {
  const { heat, water } = inputs
  if (inGarage(water) && !hasGarage(inputs))
    return L('Cette maison n’a pas de garage pour le ballon.', 'This house has no garage for the tank.')
  if (isGround(heat) && water !== 'same')
    return L(
      'Une pompe à chaleur géothermique ne se calcule ici que si elle chauffe aussi l’eau.',
      'A ground-source heat pump can only be calculated here if it heats the water too.'
    )
  const without = airRefusal(inputs)
  if (without) return without
  if (!together[heat].includes(besideHeating(water)))
    return water === 'same'
      ? L('Ce chauffage ne chauffe pas l’eau.', 'This heating heats no water.')
      : water === 'solar'
        ? L(
            'Un chauffe-eau solaire ne se calcule ici qu’avec des radiateurs électriques.',
            'A solar water heater can only be calculated here with electric heaters.'
          )
        : L('Le calcul ne connaît pas cette paire.', 'The calculation does not know this pair.')
  return undefined
}
/** Why the calculation takes no ceiling fans beside this equipment, or nothing. It is a limit of the library, not of the method. */
function fanRefusal({ fans, heat, water }: Inputs) {
  if (fans === 'none') return undefined
  if (heat === 'ground-cooled')
    return L(
      'La méthode ne dit pas comment des ventilateurs de plafond et un plancher rafraîchi par le sol vont ensemble.',
      'The method does not say how ceiling fans and a floor cooled by the ground go together.'
    )
  if (heat === 'pellet' || heat === 'logs')
    return L(
      'Le calcul ne connaît pas encore de ventilateurs de plafond avec un poêle.',
      'The calculation does not know ceiling fans beside a stove yet.'
    )
  if ((heat === 'floor' || heat === 'floor-default') && water !== 'same')
    return L(
      'Le calcul ne connaît pas encore de ventilateurs de plafond avec un plancher chauffant et ce ballon.',
      'The calculation does not know ceiling fans with a heated floor and this tank yet.'
    )
  return undefined
}
/** Why the calculation refuses this equipment in this house, or nothing. */
export function refusal(inputs: Inputs): string | undefined {
  const { heat, water, vent, cooling } = inputs,
    floors = floorsOf(inputs),
    stove = heat === 'pellet' || heat === 'logs',
    slab = heat === 'floor' || heat === 'floor-default',
    large = floors.some(area => area > reach)
  const tooLarge = stove && stoveRefusal(inputs)
  if (tooLarge) return tooLarge
  if (large && heat === 'air')
    return L(
      `Un seul split ne chauffe pas plus de ${reach} m² dans la méthode. Avec des radiateurs électriques dans les autres pièces, la maison se calcule.`,
      `A single split heats no more than ${reach} m² in the method. With electric heaters in the other rooms the house can be calculated.`
    )
  if (vent === 'hygro' && isDescribed(inputs) && !hasHygro(roomsOf(inputs)))
    return L(
      'L’évaluation du système hygroréglable de cette page ne couvre pas ce nombre de pièces avec ces salles de bains et ces WC.',
      'The assessment of the humidity-controlled system of this page does not cover this number of rooms with these bathrooms and WCs.'
    )
  if (stove && cooling)
    return L(
      'Un poêle et une climatisation ne se calculent pas ensemble.',
      'A stove and air conditioning cannot be calculated together.'
    )
  if (heat === 'ground-cooled' && cooling)
    return L(
      'La méthode ne rafraîchit un plancher avec le sol que dans une maison sans climatisation.',
      'The method cools a floor with the ground only in a house without air conditioning.'
    )
  const still = fanRefusal(inputs)
  if (still) return still
  const unpaired = pairRefusal(inputs)
  if (unpaired) return unpaired
  if (slab && water !== 'same' && (vent !== 'fixed' || cooling))
    return L(
      'Avec un plancher chauffant, seulement en ventilation à débit fixe et sans climatisation.',
      'With a heated floor, only with fixed-rate ventilation and no air conditioning.'
    )
  return undefined
}
/** A value of a setting: what it changes, why it cannot be taken, and what follows it. */
export interface Offer {
  patch: Patch
  blocked?: string | undefined
  follows?: string | undefined
}
const offeredHeats: Heat[] = [
  'pump',
  'floor',
  'air',
  'air-living',
  ...grounds,
  'gas',
  'pellet',
  'logs',
  'panels',
  'panels-certified'
]
const offeredWaters: Water[] = [
  'same',
  'heat-pump',
  'heat-pump-extract',
  'heat-pump-garage',
  'tank',
  'tank-garage',
  'solar',
  'gas'
]
/** The heating with the hot water that goes with it: the present one if it can stay. */
function heatOffer(heat: Heat, inputs: Inputs): Offer {
  if (heat === inputs.heat) return { patch: { heat } }
  // A tank in the garage stays there when the machine has to change.
  const there = inGarage(inputs.water) ? together[heat].flatMap(water => garaged(water) ?? []) : []
  const water = [inputs.water, ...there, ...together[heat]].find(
      water => !refusal({ ...inputs, heat, water }) && (water === inputs.water || offeredWaters.includes(water))
    ),
    patch: Patch = water === undefined || water === inputs.water ? { heat } : { heat, water }
  if (water === undefined)
    // Whatever heats the water, something else is in the way: that is the reason to give.
    return { patch, blocked: refusal({ ...inputs, heat, water: together[heat][0] }) }
  return {
    patch,
    follows:
      water === inputs.water
        ? undefined
        : L('l’eau chaude suit : ', 'the hot water follows: ') + equipmentWords('water', { ...inputs, ...patch })[0]
  }
}
/** Every value of a setting of the equipment, for this house. */
export function offers(key: EquipmentKey, inputs: Inputs): Offer[] {
  if (key === 'heat') return offeredHeats.map(heat => heatOffer(heat, inputs))
  const values = {
    water: offeredWaters.filter(water => !inGarage(water) || hasGarage(inputs)),
    vent: ['hygro', 'fixed', 'recovery'],
    cooling: [false, true],
    fans: fanPlaces,
    solar: [false, true]
  }
  return values[key].map(value => {
    const patch = { [key]: value } as Patch
    return { patch, blocked: value === inputs[key] ? undefined : refusal({ ...inputs, ...patch }) }
  })
}

/** The same house, with other equipment where the calculation refuses the present one beside the rest. */
export function allowed(inputs: Inputs): Inputs {
  const patches: Partial<Equipment>[] = [
    { water: besideHeating(inputs.water) },
    { vent: 'fixed' },
    { heat: 'pump', water: 'same' },
    { vent: 'fixed', heat: 'pump', water: 'same' }
  ]
  return (
    [{}, { fans: 'none' as const }, ...patches]
      .map(patch => ({ ...inputs, ...patch }))
      .find(house => !refusal(house)) ?? inputs
  )
}
/** What can heat the water, as somebody says it who does not know the machine. */
export type WaterWord = Exclude<Water, 'heat-pump-only'>
export const waterWord = ({ heat, water }: Inputs): WaterWord =>
  heat === 'gas' && water === 'same' ? 'gas' : water === 'heat-pump-only' ? 'heat-pump' : water
/**
 * The equipment that goes with this answer. The heating follows only while nobody has decided it: gas for the water is
 * then a boiler that does both, and the sun goes with electric heaters. Without a result the present heating rules the answer out.
 */
export function waterBy(
  word: WaterWord,
  inputs: Inputs,
  freeHeat: boolean
): Pick<Inputs, 'heat' | 'water'> | undefined {
  if (word === waterWord(inputs)) return { heat: inputs.heat, water: inputs.water }
  const { heat } = inputs,
    pairs: Pick<Inputs, 'heat' | 'water'>[] =
      word === 'gas'
        ? [
            ...(heat === 'gas' ? [{ heat, water: 'same' } as const] : [{ heat, water: 'gas' } as const]),
            ...(freeHeat ? [{ heat: 'gas', water: 'same' } as const] : [])
          ]
        : word === 'solar'
          ? [{ heat, water: word }, ...(freeHeat ? [{ heat: 'panels', water: word } as const] : [])]
          : [
              // The boiler that heats the water is called gas above, and no heat pump.
              ...(word === 'same' && heat === 'gas' ? [] : [{ heat, water: word }]),
              ...(freeHeat ? [{ heat: 'pump', water: word } as const] : [])
            ]
  // The ventilation decides whether there is air for this one, and does not follow it.
  if (airRefusal({ ...inputs, water: word })) return undefined
  return pairs.find(pair => !refusal({ ...inputs, ...pair }) || !refusal({ ...inputs, ...pair, vent: 'fixed' }))
}
/** The useful areas on offer, in m². The example has 76. */
export const sizes = [76, 100, 120]
const half = (value: number) => Math.round(value * 2) / 2
/** Another useful area: the shape of the house and the share of its windows stay. */
export function sizeOffer(size: number, inputs: Inputs): Offer {
  if (size === inputs.size) return { patch: { size } }
  const patch = {
    size,
    width: Math.min(16, Math.max(6, half(inputs.width * Math.sqrt(size / inputs.size)))),
    bay: Math.min(16, Math.max(1, half((inputs.bay * size) / inputs.size)))
  }
  return {
    patch,
    follows: L(
      `la grande baie passe à ${n(patch.bay, 1)} m², les autres fenêtres suivent`,
      `the large window goes to ${n(patch.bay, 1)} m², the others follow`
    ),
    blocked: refusal({ ...inputs, ...patch })
  }
}
