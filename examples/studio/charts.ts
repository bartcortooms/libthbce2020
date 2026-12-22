// Scales and paths shared by the pictures.

export const linear = (d0: number, d1: number, r0: number, r1: number) => (value: number) =>
  r0 + (r1 - r0) * (d1 === d0 ? 0 : (value - d0) / (d1 - d0))

export function ticks(low: number, high: number, count = 4) {
  if (!(high > low)) return [low]
  const raw = (high - low) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(k => k * power).find(k => k >= raw)!
  const out: number[] = []
  for (let value = Math.ceil(low / step) * step; value <= high + step * 1e-9; value += step)
    out.push(Math.abs(value) < step * 1e-9 ? 0 : value)
  return out
}

export const linePath = (values: readonly number[], x: (index: number) => number, y: (value: number) => number) =>
  values.map((value, index) => (index ? 'L' : 'M') + x(index).toFixed(1) + ' ' + y(value).toFixed(1)).join('')
