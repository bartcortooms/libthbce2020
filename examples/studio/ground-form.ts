// « Votre sonde et votre pompe »: what somebody with a heat pump on the ground can say of it, folded under that choice. The
// page works without any of it. Each value says that it is assumed until it is given, and can be assumed again.
import { fold } from './controls.ts'
import { L, n } from './i18n.ts'
import { h } from './live.ts'
import { groundOf } from './own-ground.ts'
import { looksRunning, type GroundKey } from './ground-values.ts'
import { answer, assumedMark, forget, number, wrong } from './own-form.ts'
import { describedBy } from './own.ts'
import { answerName } from './wrong-setting.ts'
import type { Child } from './dom.ts'
import type { Inputs } from './types.ts'

const units: Record<GroundKey, string> = {
  pumpCop: '',
  probeM: 'm',
  groundWinter: '°C',
  groundSummer: '°C',
  floorWater: '°C',
  floorLimit: '°C'
}
const under = (): Partial<Record<GroundKey, string>> => ({
  pumpCop: L('chauffage, sur la fiche technique (NF EN 14511)', 'heating, on the data sheet (EN 14511)'),
  floorLimit: L('plus chaude, elle ne rafraîchit plus le plancher', 'warmer, it no longer cools the floor')
})
/** One value: its name, whether it is assumed, and its field. */
function row(key: GroundKey, inputs: Inputs) {
  const { own, answers } = describedBy(inputs),
    given = own[key] !== undefined,
    note = under()[key]
  return h(
    'div.probeRow',
    h(
      'div',
      h('label', { for: 'own-' + key }, answerName(key)),
      note ? h('small', note) : null,
      given
        ? h(
            'button.link',
            { type: 'button', 'data-key': 'unknown-' + key, onclick: () => forget([key]) },
            L('Je ne sais plus', 'I am not sure')
          )
        : assumedMark()
    ),
    h('span.field', number(key, answers), h('i', units[key])),
    wrong(key)
  )
}
/** A report of the drilling gives one temperature. It holds for the whole year. */
function oneForBoth(inputs: Inputs) {
  const { groundWinter: winter, groundSummer: summer } = describedBy(inputs).own
  if ((winter === undefined) === (summer === undefined)) return null
  const value = (winter ?? summer)!
  return h(
    'p',
    L(
      'Le rapport de forage donne une seule température moyenne ? ',
      'Does the drilling report give one mean temperature? '
    ),
    h(
      'button.link',
      {
        type: 'button',
        'data-key': 'ground-both',
        onclick: () => answer(winter === undefined ? { groundWinter: value } : { groundSummer: value })
      },
      L(`Mettre ${n(value, 1)}\u00a0°C toute l’année`, `Take ${n(value, 1)}\u00a0°C all year`)
    )
  )
}
/** When a sensor of the machine shows the ground, and not what the machine does to it. */
const whenToRead = () =>
  fold('ground-read', L('Lire ces températures sur la machine', 'Read these temperatures on the machine'), () => [
    h(
      'p',
      L(
        'Le capteur mesure le liquide de la sonde, pas le sol. Lisez la température du liquide qui arrive de la sonde quand :',
        'The sensor measures the liquid of the probe, not the ground. Read the temperature of the liquid that comes from the probe when:'
      )
    ),
    h(
      'ul',
      h(
        'li',
        L('le compresseur est arrêté depuis plusieurs heures,', 'the compressor has stood still for several hours,')
      ),
      h('li', L('le liquide circule,', 'the liquid is moving,')),
      h('li', L('le plancher n’est pas en train d’être rafraîchi.', 'the floor is not being cooled.'))
    ),
    h(
      'p',
      L('Une fois en fin d’hiver, une fois en fin d’été.', 'Once at the end of winter, once at the end of summer.')
    )
  ])
/** The whole part, or nothing where the house has no such heat pump or is not the visitor’s. */
export function groundForm(key: string, inputs: Inputs): Child {
  const { keys, given } = key === 'heat' ? groundOf(inputs) : { keys: [], given: 0 },
    left = keys.length - given
  if (!keys.length) return null
  return fold(
    'ground-own',
    L('Votre sonde et votre pompe', 'Your probe and your heat pump'),
    () => [
      keys.map(item => row(item, inputs)),
      oneForBoth(inputs),
      looksRunning(describedBy(inputs).own)
        ? h(
            'p.note',
            { role: 'status' },
            L(
              'Ces températures ressemblent à celles d’une machine en marche, ou de tubes près de la surface. Si la machine tournait, le calcul compterait deux fois le froid qu’elle fait.',
              'These temperatures look like those of a running machine, or of pipes near the surface. If the machine was running, the calculation would count twice the cold that it makes.'
            )
          )
        : null,
      whenToRead(),
      inputs.heat === 'ground-cooled'
        ? h(
            'p.note',
            L(
              'Le calcul montre peut-être un rafraîchissement trop favorable : le sol près d’une sonde se réchauffe au fil de l’été.',
              'The calculation may show the cooling too favourably: the ground beside a probe warms up over the summer.'
            )
          )
        : null
    ],
    {
      hint: !given
        ? L('valeurs supposées', 'assumed values')
        : left
          ? L(
              `${given} donnée${given > 1 ? 's' : ''}, ${left} supposée${left > 1 ? 's' : ''}`,
              `${given} given, ${left} assumed`
            )
          : L('toutes données', 'all given')
    }
  )
}
