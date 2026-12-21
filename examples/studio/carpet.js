// The year as a carpet: 365 columns of days, 24 rows of hours, one cell per simulated hour.
// Painted at native resolution and scaled without smoothing, so every cell stays a crisp hour.
export function paintCarpet(canvas, series, colour) {
  canvas.width = 365
  canvas.height = 24
  const context = canvas.getContext('2d')
  const image = context.createImageData(365, 24)
  for (let day = 0; day < 365; day++) {
    for (let hour = 0; hour < 24; hour++) {
      const [r, g, b] = colour(series[day * 24 + hour], day * 24 + hour)
      const at = 4 * (hour * 365 + day)
      image.data[at] = r
      image.data[at + 1] = g
      image.data[at + 2] = b
      image.data[at + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
}

/** UTC hour index under a pointer event on a carpet canvas. */
export function hourAt(canvas, event) {
  const box = canvas.getBoundingClientRect()
  const day = Math.min(364, Math.max(0, Math.floor(365 * (event.clientX - box.left) / box.width)))
  const hour = Math.min(23, Math.max(0, Math.floor(24 * (event.clientY - box.top) / box.height)))
  return day * 24 + hour
}

export function extent(series) {
  let low = Infinity, high = -Infinity
  for (const value of series) {
    if (value < low) low = value
    if (value > high) high = value
  }
  return [low, high]
}
