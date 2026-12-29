/**
 * The worker as text, so that the page works directly from file://. What it has in common with the page stands in the file
 * once, as a script that the page itself has run: examples/build.js.
 */
export function createWorker() {
  const shared = document.getElementById('studio-shared')!.textContent,
    own = JSON.parse(document.getElementById('studio-worker')!.textContent)
  const url = URL.createObjectURL(new Blob([shared, '\n', own], { type: 'text/javascript' }))
  try {
    return new Worker(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}
