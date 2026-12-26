// Bytes made small for the page or for the browser's own storage, and back.
/** Numbers that follow each other look alike in their first bytes: those bytes together make a much smaller file. */
export function shuffle(values: Uint8Array) {
  const count = values.length / 4,
    out = new Uint8Array(values.length)
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) out[k * count + i] = values[4 * i + k]
  return out
}
export function unshuffle(values: Uint8Array) {
  const count = values.length / 4,
    out = new Uint8Array(values.length)
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) out[4 * i + k] = values[k * count + i]
  return out
}
export const gzip = async (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer())
/** What is in a gzip written as base64. */
export const gunzip = (text: string) =>
  gzip(
    Uint8Array.from(atob(text), char => char.charCodeAt(0)),
    new DecompressionStream('gzip')
  )
