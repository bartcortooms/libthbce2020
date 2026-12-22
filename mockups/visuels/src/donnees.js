// The captured houses: figures at once, their 8,760 hours unpacked on first use.
const all = window.DONNEES
export const { defaults, options } = all
export const has = id => id in all.houses
export const summary = id => all.houses[id]
const opened = new Map()

export async function open(id) {
  if (opened.has(id)) return opened.get(id)
  const house = all.houses[id]
  const bytes = Uint8Array.from(atob(house.hours), char => char.charCodeAt(0))
  const raw = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const steps = new Int16Array(raw), s = {}
  all.series.forEach(([name, scale], index) => {
    const values = new Float32Array(8760), whole = new Int16Array(1)
    whole[0] = 0
    for (let hour = 0; hour < 8760; hour++) {
      whole[0] += steps[index * 8760 + hour]
      values[hour] = whole[0] / scale
    }
    s[name] = values
  })
  const result = { ...house, id, s, budget: { lines: house.lines } }
  opened.set(id, result)
  return result
}

/** The option behind a changed house such as "inertia:5". */
export const optionOf = id => {
  const [key, value] = id.split(':')
  return options[key]?.find(option => option.id === value)
}
