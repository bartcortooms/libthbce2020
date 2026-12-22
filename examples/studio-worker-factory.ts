/** The bundle is included as inert text so both examples work directly from file://. */
export function createWorker() {
  const script = JSON.parse(document.getElementById('studio-worker')!.textContent)
  const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }))
  try {
    return new Worker(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}
