/** The windows of a house at 345, 75, 255, 270 and 165° from the north, in turn. The fourth is on a limit of two wind sectors. The file counts from the south, so 270° is 90 there. */
export function turnWindows (saved, onLimit = 90) {
  saved.building.envelope.windows.filter(({ inclination, aouvMaxFraction }) => inclination >= 60 && aouvMaxFraction > 0)
    .forEach((window, i) => { window.orientation = [165, 255, 75, onLimit, 345][i % 5] })
  return saved
}

/** Two windows of a house in the roof, both turned to the south: one at 45° and one flat, with the direction given or without one. */
export function windowsInRoof (saved, ofFlat = 0) {
  const [slope, flat] = saved.building.envelope.windows.filter(({ aouvMaxFraction }) => aouvMaxFraction > 0)
  Object.assign(slope, { inclination: 45, orientation: 0 })
  Object.assign(flat, { inclination: 0, orientation: ofFlat })
  return saved
}
