// Builds fast/thbce.wasm from fast/engine: `npm run fast`. With --check it writes nothing, and fails when the file in the repository is another.
// It needs the version of Rust in fast/engine/rust-toolchain.toml, because another one makes another file. CARGO_TARGET_DIR may say where to build.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const fast = join(dirname(fileURLToPath(import.meta.url)), '..', 'fast'), engine = join(fast, 'engine')
export const wasmFile = join(fast, 'thbce.wasm'), recordFile = join(fast, 'thbce.json')
const sha256 = data => createHash('sha256').update(data).digest('hex')

/** One hash of all that the file is made from. The programs in src/bin and the tests are not in it. */
export function hashOfSources() {
  const sources = readdirSync(join(engine, 'src'), { withFileTypes: true }).filter(entry => entry.isFile()).map(entry => 'src/' + entry.name)
  return sha256(['Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', ...sources].sort()
    .map(name => `${name} ${sha256(readFileSync(join(engine, name)))}\n`).join(''))
}

/** What fast/thbce.json should say now. */
export const recordOf = wasm => ({ sources: hashOfSources(), wasm: sha256(wasm) })

function build() {
  const [, wanted] = /channel = "(.+)"/.exec(readFileSync(join(engine, 'rust-toolchain.toml'), 'utf8'))
  const found = execFileSync('rustc', ['--version'], { cwd: engine, encoding: 'utf8' }).trim()
  if (found.split(' ')[1] !== wanted) throw new Error(`Rust ${wanted} is needed, and this is ${found}`)
  const target = resolve(process.env.CARGO_TARGET_DIR ?? join(engine, 'target'))
  execFileSync('cargo', ['build', '--locked', '--profile', 'web', '--target', 'wasm32-unknown-unknown', '--lib'],
    { cwd: engine, stdio: 'inherit', env: { ...process.env, CARGO_TARGET_DIR: target } })
  return readFileSync(join(target, 'wasm32-unknown-unknown', 'web', 'thbce.wasm'))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wasm = build(), check = process.argv.includes('--check')
  const same = existsSync(wasmFile) && wasm.equals(readFileSync(wasmFile))
  if (!check) {
    writeFileSync(wasmFile, wasm)
    writeFileSync(recordFile, JSON.stringify(recordOf(wasm), null, 2) + '\n')
  } else if (!same) {
    console.error('fast/thbce.wasm is not what fast/engine gives. Run `npm run fast`.')
    process.exitCode = 1
  }
  if (!check || same) console.log(`fast/thbce.wasm: ${wasm.length} bytes, ${same ? 'as before' : 'new'}`)
}
