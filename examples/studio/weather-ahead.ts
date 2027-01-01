// The first change of a house needs the weather of its place, and a worker that has read it. Both are made ready once the
// house is on screen and the page has nothing else to do: for this place and this climate alone.
import { declare, siteOfDeclaration } from './model.ts'
import { state } from './store.ts'
import { readyWeather } from './weather.ts'
import { makeReady } from './worker.ts'
import { whole } from './whole.ts'
import type { Inputs, Site } from './types.ts'

let seen: Inputs | undefined
/** Called at every drawing. A house is looked at once. */
export function soonNeeded() {
  const { inputs, run, busy } = state
  if (!run || busy || inputs === seen || inputs.climate !== 'open') return
  seen = inputs
  // Safari does not say when it has nothing to do.
  const later = globalThis.requestIdleCallback ?? ((act: () => void) => setTimeout(act, 500))
  void whole().then(() =>
    later(() => {
      const site = siteOfDeclaration(declare(inputs)) as Site
      readyWeather((site.climateZone ?? site.zone)!, inputs.future)
      void makeReady(inputs)
    })
  )
}
