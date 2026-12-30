/** The windows of a house at 345, 75, 255, 270 and 165° from the north, in turn. The fourth is on a limit of two wind sectors. The file counts from the south, so 270° is 90 there. */
export function turnWindows (saved, onLimit = 90) {
  saved.building.envelope.windows.filter(({ inclination, aouvMaxFraction }) => inclination >= 60 && aouvMaxFraction > 0)
    .forEach((window, i) => { window.orientation = [165, 255, 75, onLimit, 345][i % 5] })
  return saved
}
