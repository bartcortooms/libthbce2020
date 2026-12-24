/** Annexe III §5.10.3.5.1, Eqs. 207–208: horizontal below 30° from the horizontal, vertical from 60°, linear between (β1 = 30°, β2 = 60°). */
export function inclinedBayU(vertical: number, horizontal: number, beta: number): number {
  if (beta >= 60) return vertical
  if (beta < 30) return horizontal
  return horizontal + (vertical - horizontal) * (beta - 30) / 30
}
