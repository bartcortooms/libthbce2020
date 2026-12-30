/**
 * Writes the tables of docs/official-results.md and docs/comfort-comparison.md that follow from the register in
 * src/method/simulation/official-differences.ts. Run `npm run differences` after changing it. A test compares them.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { officialDifferences, profileWords } from '../dist/index.js'

const docs = fileURLToPath(new URL('../docs/', import.meta.url))
const all = Object.entries(officialDifferences), names = { bbio: 'Bbio', dh: 'DH', cep: 'Cep' }
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map(cells => `| ${cells.join(' | ')} |`).join('\n')
const sure = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' }
const taken = ({ closest, words }) => closest.length ? closest.map(key => names[key]).join(', ') : Object.keys(words).length ? 'No' : 'Not yet'

const blocks = {
  /** What official results seem to follow. */
  differences: () => table(['Subject', 'The text, and this library', 'What official results suggest', 'How sure', 'Effect on our example house', 'In `closest`'],
    all.filter(([, { confidence }]) => confidence !== 'UNTESTED').map(([, rule]) =>
      [`${rule.subject}. ${rule.source.replace('Annexe III ', '')}`, rule.published, rule.changes, `${sure[rule.confidence]}. ${rule.evidence}`, rule.effect, taken(rule)])),
  words: () => table(['Calculation', 'Word', 'Rules', 'In `closest`'], Object.keys(names).flatMap(key => profileWords(key).map(word => {
    const rules = all.filter(([, { words }]) => words[key] === word)
    return [names[key], `\`${word}\``, rules.map(([id]) => `\`${id}\``).join(', '), rules[0][1].closest.includes(key) ? 'Yes' : 'No']
  }))),
  rules: () => table(['Rule', 'What it changes', 'What the published method says', 'Applies to'],
    all.filter(([, { words }]) => Object.keys(words).length).map(([id, rule]) => [`\`${id}\``, rule.changes, `${rule.published} ${rule.source.replace('Annexe III ', '')}`, rule.appliesTo]))
}
/** The text of a document with its tables as the register has them. */
export function withTables(text) {
  return text.replace(/(<!-- (\w+): written by tools\/differences\.js -->\n)[^]*?(\n<!-- end -->)/g, (_, start, name, end) => start + blocks[name]() + end)
}
export const documents = ['official-results.md', 'comfort-comparison.md'].map(name => docs + name)
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const file of documents) writeFileSync(file, withTables(readFileSync(file, 'utf8')))
