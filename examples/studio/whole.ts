// The page is one file, and it starts before all of it has come: what draws the house of the opening stands first. The
// calculation and the weather stand after it, because no picture of the opening needs them.
const loading = () => typeof document !== 'undefined' && document.readyState === 'loading'

/** Whether the whole file has come. A part that is still coming can be found, but its text is cut off. */
export const isWhole = () => !loading()

/** When the whole file has come: at once, except on a slow line. */
export const whole = () =>
  loading()
    ? new Promise<void>(resolve => document.addEventListener('DOMContentLoaded', () => resolve(), { once: true }))
    : Promise.resolve()
