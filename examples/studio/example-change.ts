// One change to begin with, over the list of settings: named with its two values, and tried with one button. It is an
// ordinary change of the house on screen, so what it shows holds for that house.
import { h } from './live.ts'
import { L } from './i18n.ts'
import { attempt, draw, go, state } from './store.ts'
import { possible, settingsOf, wordsFor } from './options.ts'
import type { Offered } from './options.ts'
import type { Figure, Inputs, Patch } from './types.ts'

interface Example {
  key: Offered
  patch: Patch
  name: string
}
/** For each figure the changes that move it, or that surprise because they do not. */
const examplesFor = (fig: Figure): Example[] => {
  const bay: Example = {
      key: 'bay',
      patch: { bay: 16 },
      name: L('Agrandir la grande baie', 'Enlarge the large window')
    },
    heavy: Example = { key: 'inertia', patch: { inertia: 5 }, name: L('Construire plus lourd', 'Build heavier') },
    bare: Example = {
      key: 'shutters',
      patch: { shutters: false },
      name: L('Retirer les volets roulants', 'Remove the roller shutters')
    },
    turned: Example = {
      key: 'turn',
      patch: { turn: 180 },
      name: L('Tourner la grande baie au nord', 'Turn the large window north')
    },
    light: Example = {
      key: 'inertia',
      patch: { inertia: 1 },
      name: L('Construire très léger', 'Build very light')
    },
    still: Example = {
      key: 'fans',
      patch: { fans: 'none' },
      name: L('Retirer les ventilateurs de plafond', 'Remove the ceiling fans')
    },
    unpaneled: Example = {
      key: 'solar',
      patch: { solar: false },
      name: L('Retirer les panneaux solaires', 'Remove the solar panels')
    },
    walls: Example = {
      key: 'wall',
      patch: { wall: 0.1 },
      name: L('Isoler davantage les murs', 'Insulate the walls more')
    },
    recovery: Example = {
      key: 'vent',
      patch: { vent: 'recovery' },
      name: L('Installer une ventilation double flux', 'Install heat-recovery ventilation')
    },
    solar: Example = {
      key: 'solar',
      patch: { solar: true },
      name: L('Ajouter des panneaux solaires', 'Add solar panels')
    },
    panels: Example = {
      key: 'heat',
      patch: { heat: 'panels', water: 'heat-pump' },
      name: L('Chauffer avec des panneaux électriques', 'Heat with electric panels')
    }
  return {
    bbio: [bay, turned, walls, light, heavy],
    dh: [bare, still, light, heavy, bay],
    cep: [panels, recovery, solar, unpaneled]
  }[fig]
}
/** Those that this house can take and has not. */
const open = (inputs: Inputs, fig: Figure) =>
  examplesFor(fig).filter(({ key, patch }) => {
    if (!settingsOf(inputs).includes(key)) return false
    const choice = possible(key, inputs).find(item =>
      (Object.keys(patch) as (keyof Patch)[]).every(name => (item.patch[name] ?? inputs[name]) === patch[name])
    )
    return choice && !choice.now
  })

const seen: Record<Figure, number> = { bbio: 0, dh: 0, cep: 0 }
/** The change on offer. While another one is on trial, that one has the attention. */
export function exampleChange() {
  const { fig, inputs } = state,
    list = state.trial || state.describing ? [] : open(inputs, fig)
  if (!list.length) return null
  const { key, patch, name } = list[seen[fig] % list.length],
    now = wordsFor(key, inputs)[0],
    then = wordsFor(key, { ...inputs, ...patch })[0]
  return h(
    'section.firstChange',
    { 'aria-label': L('Un exemple de changement', 'An example of a change') },
    h(
      'div',
      h('h3', name),
      h('p', now + ' → ' + then),
      list.length > 1
        ? h(
            'button.link',
            {
              type: 'button',
              'data-key': 'next-example',
              onclick: () => {
                seen[fig]++
                draw()
              }
            },
            L('Un autre exemple', 'Another example')
          )
        : null
    ),
    h(
      'button.primary',
      {
        type: 'button',
        'data-key': 'try-example',
        onclick: () => {
          seen[fig]++
          go({ panel: key })
          attempt(key, patch)
        }
      },
      L('Essayer', 'Try it')
    )
  )
}
