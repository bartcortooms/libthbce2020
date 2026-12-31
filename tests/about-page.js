// The test files that a change of the Atelier or of a document can touch, for a pull request that changes nothing else
// (pages.yml): those that name examples/ or a document outside a comment, or go through a folder, themselves or in a helper that they import.
import { readFileSync, readdirSync } from 'node:fs'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'

const folder = new URL('.', import.meta.url), found = new Map()
export function isAboutPage(name) {
  if (found.has(name)) return found.get(name)
  found.set(name, false)
  const code = readFileSync(new URL(name, folder), 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '')
  const helpers = [...code.matchAll(/(?:from|import)\s*\(?\s*'\.\/([\w.-]+\.js)'/g)].map(match => match[1])
  found.set(name, /examples\/|\.md\b|'examples'|readdirSync/.test(code) || helpers.some(isAboutPage))
  return found.get(name)
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.stdout.write(readdirSync(folder).filter(name => name.endsWith('.test.js') && isAboutPage(name)).map(name => 'tests/' + name).join('\n') + '\n')
