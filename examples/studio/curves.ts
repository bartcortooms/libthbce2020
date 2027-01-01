// What the pictures read from a run: one number per hour and per quantity. The full records of the 8,760 hours take
// some 100 MB and stay in the worker. These curves take under 2 MB, so two houses can be compared hour by hour.
import { withoutHomes } from './use-words.ts'
import { shownIn, wholeOf } from './home-words.ts'
import { L, n, upper } from './i18n.ts'
import type { Curves, EnergyCurves, EnergyRun, NeedCurves, Run, Series, SummerCurves, Use } from './types.ts'
import type { BioclimaticDeclaration, BbioGroupHour, BbioHour, EnergyHour, HourlyResults } from '../../dist/index.js'

export const curve = <Row>(rows: readonly Row[], read: (row: Row) => number): Series => Float32Array.from(rows, read)
/** The part of the glazing behind a closed shutter, from 0 to 1. A window without one counts as open. */
function shutOf(bays: readonly { areaM2: number; shade?: { rprot: number } }[]) {
  let all = 0,
    shut = 0
  for (const { areaM2, shade } of bays) {
    all += areaM2
    shut += areaM2 * (shade?.rprot ?? 0)
  }
  return all ? shut / all : 0
}
/** What an hour spent on each post of the method. */
type Post = keyof EnergyHour['importedWh']
type Posts = Readonly<Partial<Record<Post, number>>>
const sum = (record: Posts | undefined) => {
  let total = 0
  for (const key in record) total += record[key as Post]!
  return total
}

/** The uses of energy, in the order in which they are drawn. Pumps go with the fans. */
export const uses: Use[] = ['heating', 'water', 'cooling', 'light', 'fans']
const posts: Record<Use, Post[]> = {
  heating: ['heating'],
  water: ['ecs'],
  cooling: ['cooling'],
  light: ['lighting'],
  fans: ['ventilationAuxiliary', 'distributionAuxiliary', 'occupantMobility']
}
export const byUse = (record: Posts | undefined, use: Use) =>
  posts[use].reduce((total, post) => total + (record?.[post] ?? 0), 0)

/** Radiators that heat with computers give heat from electricity that counts nowhere. */
const computersOf = (energy: readonly EnergyHour[]) =>
  energy[0].radiatorsWithComputers && {
    computers: curve(energy, ({ radiatorsWithComputers: r }) => r!.suppliedWh - r!.consumedWh)
  }

/** Heat of the electric coils in balanced ventilation (AMB-435), in Wh. */
export const coilHeatOf = ({ ventilationCoils: coils }: Pick<EnergyHour, 'ventilationCoils'>) =>
  coils ? coils.frostWh + coils.preheatingWh : 0
const freshAirOf = (energy: readonly EnergyHour[]) =>
  energy[0].ventilationCoils && { freshAir: curve(energy, coilHeatOf) }

/** The air of the ventilation where a heat pump for the rooms and the water takes all its heat from it. */
const extractedAirOf = (energy: readonly EnergyHour[]) =>
  energy[0].extractedAirSource &&
  energy.every(row => !row.extractedAirSource?.outdoorShare) && {
    extractedAir: curve(energy, row => row.extractedAirSource!.sourceC)
  }
/** What a buffer tank takes from the heat pump and does not pass on: its losses, and what it keeps for later. */
const bufferOf = (energy: readonly EnergyHour[]): Pick<EnergyCurves, 'buffer'> =>
  energy[0].bufferTank ? { buffer: curve(energy, r => r.bufferTank!.suppliedWh - r.bufferTank!.deliveredWh) } : {}

export function curvesOf({ bbio, comfort, energy }: Pick<HourlyResults, 'bbio' | 'comfort' | 'energy'>): Curves {
  const out: Curves = {}
  if (bbio.length) {
    // Of a building in parts, the heat of both is added. Its temperatures are the mean of the parts by floor area.
    type Read = (group: BbioGroupHour) => number
    const over = ({ groups }: BbioHour, read: Read) => groups.reduce((total, group) => total + read(group), 0),
      b = (read: Read) => curve(bbio, row => over(row, read)),
      mean = (read: Read) =>
        curve(bbio, row =>
          row.groups.length === 1
            ? read(row.groups[0])
            : over(row, group => group.areaM2 * read(group)) / over(row, group => group.areaM2)
        ),
      any = (read: (group: BbioGroupHour) => boolean) => curve(bbio, row => (row.groups.some(read) ? 1 : 0))
    out.need = {
      out: curve(bbio, row => row.outdoorC),
      held: mean(r => r.mean.operativeC),
      alone: mean(r => r.freeOperativeC),
      air: mean(r => r.mean.airC),
      surface: mean(r => r.mean.surfaceC),
      mass: mean(r => r.mean.massC),
      massBefore: mean(r => r.previousMassC),
      heating: b(r => r.heatingW),
      cooling: b(r => r.coolingW),
      light: b(r => r.lightingW),
      sun: b(r => r.flows.solarInjectedW),
      people: b(r => r.flows.internalInjectedW),
      fabric: b(r => r.flows.transmissionLossW),
      renewal: b(r => r.flows.ventilationLossW),
      store: b(r => r.flows.storageW),
      airOutside: b(r => r.model.airOutsideWK),
      surfaceOutside: b(r => r.model.surfaceOutsideWK),
      massOutside: b(r => r.model.massOutsideWK),
      airSurface: b(r => r.model.airSurfaceWK),
      surfaceMass: b(r => r.model.surfaceMassWK),
      capacity: b(r => r.model.capacityJK),
      sunAir: b(r => r.flows.solarAirW),
      sunSurface: b(r => r.flows.solarSurfaceW),
      sunMass: b(r => r.flows.solarMassW),
      peopleAir: b(r => r.flows.internalAirW),
      peopleSurface: b(r => r.flows.internalSurfaceW),
      peopleMass: b(r => r.flows.internalMassW),
      systemAir: b(r => r.flows.systemAirW),
      systemSurface: b(r => r.flows.systemSurfaceW),
      systemMass: b(r => r.flows.systemMassW),
      intoAir: b(r => r.inputs.airW),
      intoSurface: b(r => r.inputs.surfaceW),
      intoMass: b(r => r.inputs.massW),
      heatTo: mean(r => r.heatingSetpointC),
      coolTo: mean(r => r.coolingSetpointC),
      heatOn: any(r => r.heatingAuthorized),
      coolOn: any(r => r.coolingAuthorized),
      opening: b(r => r.bays.reduce((area, bay) => area + (bay.opening?.actualM2 ?? 0), 0)),
      shut: curve(bbio, row => shutOf(row.groups.flatMap(group => group.bays)))
    }
  }
  if (comfort.length)
    out.summer = {
      out: curve(comfort, r => r.outdoorC),
      felt: curve(comfort, r => r.operativeC),
      limit: curve(comfort, r => r.correctedComfortC),
      rawLimit: curve(comfort, r => r.rawComfortC),
      excess: curve(comfort, r => r.degreeHours),
      counted: curve(comfort, r => (r.occupied && r.adaptiveComfortPeriod ? 1 : 0)),
      opening: curve(comfort, r => r.openingAreaM2 ?? 0),
      flow: curve(comfort, r => r.openingFlowM3PerHour ?? 0),
      sun: curve(comfort, r => r.solar?.fs1W ?? 0),
      air: curve(comfort, r => r.end.airC),
      walls: curve(comfort, r => r.end.radiantC),
      mass: curve(comfort, r => r.end.massC),
      rolling: curve(comfort, r => r.rollingOutdoorC),
      drift: curve(comfort, r => r.operativeDriftK),
      shut: curve(comfort, r => shutOf(r.bays))
    }
  if (comfort[0]?.groundCooling) out.floor = { cold: curve(comfort, r => r.groundCooling!.removedWh) }
  if (energy.length) {
    const [first] = energy as [EnergyHour],
      e = (read: (row: EnergyHour) => number) => curve(energy, read)
    const flows: Omit<EnergyCurves, 'bought'> & { bought?: Series } = {
      out: e(r => r.outdoorC),
      inside: e(r => r.end.operativeC),
      carried: e(r => r.services.heating.requestedWh - r.services.heating.freshWh),
      owed: e(r => r.services.heating.remainingWh),
      useful: e(r => r.usefulHeatingWh),
      // Behind a buffer tank `services.heating` is what leaves it for the rooms. The machine gives what enters it.
      given: e(r => (r.bufferTank?.suppliedWh ?? r.services.heating.suppliedWh) + coilHeatOf(r)),
      drawn: e(r => r.ecsWaterWh),
      waterGiven: e(r => (r.storage ? r.storage.suppliedChargeWh : r.services.ecs.suppliedWh))
    }
    if (first.services.cooling)
      Object.assign(flows, {
        coldCarried: e(r => r.services.cooling!.requestedWh - r.services.cooling!.freshWh),
        coldOwed: e(r => r.services.cooling!.remainingWh)
      })
    for (const use of uses) {
      flows[('grid.' + use) as `grid.${Use}`] = e(r => byUse(r.importedWh, use))
      flows[('sun.' + use) as `sun.${Use}`] = e(r => byUse(r.electricityWh, use) - byUse(r.importedWh, use))
      if (first.gasWh) flows[('gas.' + use) as `gas.${Use}`] = e(r => byUse(r.gasWh, use))
      if (first.woodWh) flows[('wood.' + use) as `wood.${Use}`] = e(r => byUse(r.woodWh, use))
      if (first.networkHeatWh) flows[('network.' + use) as `network.${Use}`] = e(r => byUse(r.networkHeatWh, use))
    }
    // A carrier or a use that this house never has leaves no empty curve behind.
    for (const [name, values] of Object.entries(flows) as [keyof EnergyCurves, Series][])
      if (/\./.test(name) && !values.some(value => Math.abs(value) > 1e-6)) delete flows[name as 'tank']
    // The top of the tank from which the hot water leaves, that is the second one if there are two.
    if (first.storage) flows.tank = e(r => (r.storage!.secondTankTemperaturesC ?? r.storage!.zoneTemperaturesC)[3])
    // What the collectors of a solar water heater bring into its tank.
    if (first.storage?.kind === 'SOLAR') flows.sunHeat = e(r => r.storage!.baseChargeWh ?? 0)
    // What the compressor takes out of the ground, whatever a cooled floor gives back to it.
    if (first.groundSource) {
      const cold = first.groundSource.cooling
      Object.assign(flows, {
        ground: e(({ groundSource: g }) => Math.max(0, (g!.cooling?.heatIntoGroundWh ?? 0) - g!.heatIntoGroundWh)),
        groundWater: e(r => r.groundSource!.fluidC),
        groundPump: e(({ groundSource: g }) => g!.pumpHeatingWh + g!.pumpEcsWh),
        // What the water of the ground takes out of the rooms through the floor in summer, and the pumps for it.
        ...(cold && {
          floorCold: e(r => r.groundSource!.cooling!.removedWh),
          floorPumps: e(({ groundSource: g }) => g!.cooling!.floorPumpWh + g!.cooling!.pumpGroundWh)
        })
      })
    }
    Object.assign(flows, computersOf(energy), extractedAirOf(energy), freshAirOf(energy), bufferOf(energy))
    if (first.photovoltaic)
      Object.assign(flows, {
        produced: e(r => r.photovoltaic!.productionWh),
        exported: e(r => r.photovoltaic!.exportedWh)
      })
    flows.bought = e(r => sum(r.importedWh) + sum(r.gasWh) + sum(r.woodWh) + sum(r.networkHeatWh))
    out.energy = flows as EnergyCurves
  }
  return out
}

/** The house is above the cooling setpoint and the method, outside its cooling season, counts no need for it. */
export const tooHot = (need: NeedCurves, r: number) => !need.coolOn[r] && need.alone[r] > need.coolTo[r]
/** What the method takes off the felt temperature while the heating runs, as a sentence. */
export function correctedFelt({ drift }: SummerCurves) {
  const most = drift.reduce((max, value) => Math.max(max, value), 0)
  return most > 0.05
    ? L(
        ` Quand le chauffage marche, la méthode en retire jusqu’à ${n(most, 1)} °C.`,
        ` While the heating runs, the method takes up to ${n(most, 1)} °C off it.`
      )
    : ''
}

/** The sorts of water heaters of a building whose homes do not each have one tank of their own, or undefined (AMB-193). */
export const waterHeatersOf = (run: Run) =>
  (run as Partial<EnergyRun>).report?.finalEnergy?.detail?.annual.thermodynamicWaterHeater?.heaters

/** Whether a coil with water from the plant warms the supplied air of these offices. */
const warmsAir = (house: unknown) => {
  const heating = (house as Partial<BioclimaticDeclaration> | undefined)?.officeEquipment?.heating
  if (heating?.kind === 'AIR_TO_WATER_CIRCUITS')
    return [heating.airUnit, ...(heating.otherAirUnits ?? [])].some(circuits => circuits?.warm)
  return (heating?.kind === 'HEAT_NETWORK' || heating?.kind === 'BOILER') && heating.airUnit !== undefined
}
/** Every series that can be laid out over the year, by figure: [key, name, unit, scale, what to look at]. */
export const series = (house?: unknown, tanks?: ReturnType<typeof waterHeatersOf>) => ({
  bbio: [
    [
      'need.out',
      L('Température dehors', 'Outside temperature'),
      '°C',
      'temp',
      L(
        'Une colonne par jour : la nuit en haut et en bas, l’après-midi au milieu.',
        'One column per day: night at the top and bottom, afternoon in the middle.'
      )
    ],
    [
      'need.alone',
      L(`${upper(wholeOf(house).the)} seul${wholeOf(house).e}`, `${upper(wholeOf(house).the)} on its own`),
      '°C',
      'temp',
      L(
        `La température qu’${wholeOf(house).it} prendrait à chaque heure sans chauffage ni froid. L’écart avec la consigne est le besoin.`,
        'The temperature it would take at each hour with no heating or cooling. The gap to the setpoint is the need.'
      )
    ],
    [
      'need.mass',
      L('Température de la masse', 'Temperature of the mass'),
      '°C',
      'temp',
      L(
        'Lente et lissée : c’est elle que le calcul transmet d’une heure à la suivante.',
        'Slow and smooth: this is what the calculation carries from one hour to the next.'
      )
    ],
    [
      'need.sun',
      L('Soleil par les fenêtres', 'Sun through the windows'),
      'W',
      'heat',
      L('Étroit en hiver, large en été.', 'Narrow in winter, wide in summer.')
    ],
    [
      'need.people',
      L('Occupants et appareils', 'People and appliances'),
      'W',
      'heat',
      L(
        'Le scénario conventionnel d’occupation, semaine après semaine.',
        'The conventional occupancy, week after week.'
      )
    ],
    [
      'need.fabric',
      L('Pertes par les parois', 'Losses through the fabric'),
      'W',
      'signed',
      L('Positif : la chaleur sort. Négatif : elle entre.', 'Positive: heat leaves. Negative: it comes in.')
    ],
    [
      'need.renewal',
      L('Pertes par l’air', 'Losses with the air'),
      'W',
      'signed',
      L(
        'Positif : l’air emporte de la chaleur, y compris par les fenêtres ouvertes. Négatif : il en apporte.',
        'Positive: the air carries heat away, open windows included. Negative: it brings heat in.'
      )
    ],
    [
      'need.store',
      L('Stockage dans la masse', 'Storage in the mass'),
      'W',
      'signed',
      L(
        'Positif : la masse se charge. Négatif : elle rend sa chaleur.',
        'Positive: the mass charges. Negative: it gives its heat back.'
      )
    ]
  ],
  dh: [
    [
      'summer.out',
      L('Température dehors', 'Outside temperature'),
      '°C',
      'temp',
      L('L’année météo du DH, qui n’est pas celle du Bbio.', 'The weather year of DH, which is not that of Bbio.')
    ],
    [
      'summer.felt',
      L('Température ressentie', 'Felt temperature'),
      '°C',
      'temp',
      L(
        `Sans climatisation, la température ${shownIn(house, 'dh').of} monte librement l’été.`,
        `With no air conditioning, the temperature ${shownIn(house, 'dh').of} rises freely in summer.`
      )
    ],
    [
      'summer.opening',
      L('Fenêtres ouvertes', 'Open windows'),
      'm²',
      'cold',
      // Without homes they can open by themselves.
      withoutHomes(house)
        ? L('La surface libre des fenêtres ouvertes.', 'The free area of the open windows.')
        : L(
            'La surface libre que les occupants conventionnels ouvrent.',
            'The free area that the conventional occupants open.'
          )
    ],
    [
      'summer.sun',
      L('Soleil par les fenêtres', 'Sun through the windows'),
      'W',
      'heat',
      L('Après les volets et les masques.', 'After shutters and masks.')
    ]
  ],
  cep: [
    [
      'energy.useful',
      L('Chaleur utile aux pièces', 'Useful heat to the rooms'),
      'Wh',
      'heat',
      warmsAir(house)
        ? L(
            'Ce que les pièces et l’air soufflé demandent, avec les équipements installés.',
            'What the rooms and the supplied air ask for, with the installed equipment.'
          )
        : L(
            'Ce que les pièces demandent, avec les équipements installés.',
            'What the rooms ask for, with the installed equipment.'
          )
    ],
    [
      'energy.drawn',
      L('Eau chaude puisée', 'Hot water drawn'),
      'Wh',
      'heat',
      L('Les mêmes heures tous les jours : des bandes horizontales.', 'The same hours every day: horizontal bands.')
    ],
    [
      'energy.tank',
      tanks
        ? L('Température haute des ballons', 'Temperature at the top of the tanks')
        : L('Température haute du ballon', 'Temperature at the top of the tank'),
      '°C',
      'heat',
      tanks && tanks.length > 1
        ? L(
            'Celle de l’eau qui part vers les robinets, en moyenne sur les ballons du bâtiment.',
            'That of the water leaving for the taps, the mean of the tanks of the building.'
          )
        : L('Celle de l’eau qui part vers les robinets.', 'That of the water leaving for the taps.')
    ],
    [
      'energy.produced',
      L('Soleil transformé en électricité', 'Sun turned into electricity'),
      'Wh',
      'heat',
      L('La production des panneaux photovoltaïques.', 'The output of the photovoltaic panels.')
    ],
    [
      'energy.exported',
      L('Électricité envoyée au réseau', 'Electricity sent to the grid'),
      'Wh',
      'heat',
      L(
        `Ce que ${wholeOf(house).the} ne sait pas utiliser sur le moment.`,
        `What ${wholeOf(house).the} cannot use at that moment.`
      )
    ]
  ]
})
