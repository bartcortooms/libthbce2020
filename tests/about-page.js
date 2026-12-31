// The test files that a change of the Atelier or of a document can touch, for a pull request that changes nothing else
// (pages.yml): those that name examples/ or a document outside a comment, or go through a folder, themselves or in a
// helper of tests/ that they import. The rest of examples/ is not the Atelier alone: fast/ reads its weather and its
// combined house, also for tests that do not name them. So a change there runs every test, and only examples/studio* does not.
import { readFileSync, readdirSync } from 'node:fs'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'

const folder = new URL('.', import.meta.url), found = new Map()
export function isAboutPage(name) {
  if (found.has(name)) return found.get(name)
  found.set(name, false)
  const code = readFileSync(new URL(name, folder), 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '')
  const helpers = [...code.matchAll(/(?:from|import)\s*\(?\s*'\.\/([\w.-]+\.js)'/g)].map(match => match[1])
  found.set(name, /\bexamples\b|\.md\b|readdirSync/.test(code) || helpers.some(isAboutPage))
  return found.get(name)
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.stdout.write(readdirSync(folder).filter(name => name.endsWith('.test.js') && isAboutPage(name)).map(name => 'tests/' + name).join('\n') + '\n')
