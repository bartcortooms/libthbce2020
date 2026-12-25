// A good and ordinary house, to be taken apart: a described house with every answer given, so that the plan, the questions
// and the settings work on it. It is invented. Its features are listed beside the picture, and each can be taken away.
import { L } from './i18n.ts'
import { describedInputs } from './model.ts'
import { decisions, describedBy, read, write } from './own.ts'
import { withGlass } from './glazing.ts'
import type { Own } from './own.ts'
import type { Inputs } from './types.ts'

/** Over the two large windows: how far it stands out, and how far above them, in cm. */
const overhang = 'o120-20'
const plan =
  'e980k.n680k.w980k.s680k_w35_c2-150-600-300.h250.f.n' +
  `_gb0-120-300-215-0${overhang}.b0-560-240-215-0${overhang}.w1-250-120-125-90.d2-50-90-215-0.w3-250-120-125-90` +
  '_tw0-100-120-125-90.w0-430-120-125-90.w0-760-120-125-90.w1-300-100-125-90.w2-600-60-75-140.w3-300-100-125-90'
const own: Own = {
  place: '37',
  altitude: 'low',
  storeys: 'two',
  roof: 'attic',
  wet: 'one',
  recharge: 'any',
  frontBeside: 'open',
  rightBeside: 'open',
  backBeside: 'open',
  leftBeside: 'trees',
  leftAway: 8,
  pitch: 35,
  ceiling: 2.5,
  area: 105,
  front: 0,
  rooms: 5,
  living: 40,
  plan,
  decided: [...decisions]
}
/** The house as it opens. Values of a careful new house, none of them extreme. */
export function goodInputs(): Inputs {
  const inputs = describedInputs(own)
  return {
    ...inputs,
    ...withGlass(inputs, 1.2),
    wall: 0.18,
    roof: 0.11,
    q4: 0.4,
    inertia: 4,
    shutters: 'motor',
    wallColour: 'CLAIR',
    open: 100,
    side: 100,
    fans: 'both',
    solar: true
  }
}

type Patch = Partial<Inputs>
export interface Feature {
  key: string
  name: string
  /** What stands there without it. */
  without: string
  /** Whether the house has it now. */
  has: (inputs: Inputs) => boolean
  add: (inputs: Inputs) => Patch
  remove: (inputs: Inputs) => Patch
}
const described = (inputs: Inputs, patch: Own): Patch => ({ own: write({ ...read(inputs.own), ...patch }) })
const planOf = (inputs: Inputs) => read(inputs.own).plan ?? ''
const same = (inputs: Inputs, patch: Patch) =>
  (Object.keys(patch) as (keyof Inputs)[]).every(key => inputs[key] === patch[key])
const setting = (key: string, name: string, without: string, good: Patch, bare: Patch): Feature => ({
  key,
  name,
  without,
  has: inputs => same(inputs, good),
  add: () => good,
  remove: () => bare
})
export const features = (): Feature[] => [
  {
    key: 'south',
    name: L('Grandes fenêtres au sud', 'Large windows to the south'),
    without: L('tournées vers l’ouest', 'turned to the west'),
    has: inputs => describedBy(inputs).answers.front === 0,
    add: inputs => described(inputs, { front: 0 }),
    remove: inputs => described(inputs, { front: 90 })
  },
  {
    key: 'overhang',
    name: L('Avancée de 1,20 m au-dessus', 'Overhang of 1.20 m above them'),
    without: L('sans avancée', 'without an overhang'),
    has: inputs => planOf(inputs).includes(overhang),
    add: inputs => described(inputs, { plan: planOf(inputs).replace(/(b0(?:-\d+){4})(?![\d-]|o)/g, '$1' + overhang) }),
    remove: inputs => described(inputs, { plan: planOf(inputs).replaceAll(overhang, '') })
  },
  setting(
    'shutters',
    L('Volets roulants', 'Roller shutters'),
    L('sans volets', 'without shutters'),
    { shutters: 'motor' },
    { shutters: false }
  ),
  {
    key: 'trees',
    name: L('Arbres à l’ouest', 'Trees to the west'),
    without: L('rien à l’ouest', 'nothing to the west'),
    has: inputs => describedBy(inputs).answers.leftBeside === 'trees',
    add: inputs => described(inputs, { leftBeside: 'trees', leftAway: 8 }),
    remove: inputs => described(inputs, { leftBeside: 'open' })
  },
  setting(
    'open',
    L('Fenêtres qui s’ouvrent en grand', 'Windows that open wide'),
    L('ouvertes à 40\u00a0%', 'opened to 40%'),
    { open: 100, side: 100 },
    { open: 40, side: 40 }
  ),
  setting(
    'inertia',
    L('Intérieur lourd', 'Heavy inside'),
    L('intérieur très léger', 'very light inside'),
    { inertia: 4 },
    { inertia: 1 }
  ),
  setting(
    'walls',
    L('Murs clairs', 'Light walls'),
    L('murs foncés', 'dark walls'),
    { wallColour: 'CLAIR' },
    { wallColour: 'SOMBRE' }
  ),
  setting(
    'fans',
    L('Ventilateurs de plafond', 'Ceiling fans'),
    L('sans ventilateurs', 'without fans'),
    { fans: 'both' },
    { fans: 'none' }
  ),
  setting(
    'insulation',
    L('Murs bien isolés', 'Well insulated walls'),
    L('isolation moyenne, U = 0,25', 'medium insulation, U = 0.25'),
    { wall: 0.18 },
    { wall: 0.25 }
  ),
  setting(
    'solar',
    L('Panneaux solaires', 'Solar panels'),
    L('sans panneaux', 'without panels'),
    { solar: true },
    { solar: false }
  )
]
