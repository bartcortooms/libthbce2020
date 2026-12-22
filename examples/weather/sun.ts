// Sun height and azimuth from south, in degrees, at the middle of the hour that ends at a UTC stamp:
// Cooper's declination and the Duffie–Beckman equation of time. The weather years store neither
// column; the page computes them with this function.
const rad = Math.PI / 180

export function sun(latitude: number, longitude: number, hourUtc: number): [height: number, azimuth: number] {
  const day = Math.floor(hourUtc / 24) + 1,
    hour = hourUtc - (day - 1) * 24
  const declination = 23.45 * rad * Math.sin((2 * Math.PI * (284 + day)) / 365)
  const b = (2 * Math.PI * (day - 81)) / 364
  const equation = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
  const angle = (hour + (equation + 4 * longitude) / 60 - 12) * 15 * rad,
    phi = latitude * rad
  const height = Math.asin(
    Math.max(
      -1,
      Math.min(1, Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(angle))
    )
  )
  const azimuth = Math.atan2(Math.sin(angle), Math.cos(angle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi))
  return [Math.max(0, height / rad), azimuth / rad]
}

const header = ',Gamma (),Psi ()'
/** Add the two sun columns to a year stored without them. Row h is the hour ending at h UTC. */
export function withSun(csv: string, latitude: number, longitude: number) {
  return csv
    .split('\n')
    .map((line, row) => {
      if (row === 0) return line + header
      if (!line) return line
      const [height, azimuth] = sun(latitude, longitude, row - 1 - 0.5)
      return line + ',' + height.toFixed(2) + ',' + azimuth.toFixed(2)
    })
    .join('\n')
}
