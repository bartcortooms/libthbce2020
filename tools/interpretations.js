/**
 * Writes docs/interpretations/README.md: the pages of that folder, and every AMB number with its subject and its page.
 * Run `npm run interpretations` after adding, moving or renaming an entry or a page. A test compares them.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const docs = fileURLToPath(new URL('../docs/interpretations/', import.meta.url))
export const indexFile = docs + 'README.md'

const plain = text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*?|`/g, '')
/** The anchor that GitHub gives a heading. */
const anchor = heading => plain(heading).trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
/** A row of a table has no title, so its first words stand for it. */
function firstWords(text) {
  const sentence = plain(text).split(/(?<!\bEqs?|\bpp?)[.:;](?=\s|$)| \((?=§|Annexe|equation)/)[0]
  return sentence.length <= 90 ? sentence : sentence.slice(0, 90).replace(/\s+\S*$/, '') + ' …'
}

/** The entries of one page. An entry is the line that opens it: « - **AMB-012 · Title** » or the table row « | AMB-012 | ». */
export function entriesOf(file, text) {
  const found = []
  let page = file, section = ''
  for (const line of text.split('\n')) {
    const heading = /^(#+) (.+)$/.exec(line)
    if (heading?.[1] === '#') page = plain(heading[2])
    else if (heading) section = '#' + anchor(heading[2])
    const entry = /^- \*\*(AMB-\d{3}) · (.+?)\*\*/.exec(line), row = /^\| (AMB-\d{3}) \| (.+) \|$/.exec(line)
    if (entry) found.push({ key: entry[1], subject: plain(entry[2]).replace(/\.$/, ''), file, page, section })
    else if (row) found.push({ key: row[1], subject: firstWords(row[2]), file, page, section })
  }
  return found
}

export const readEntries = () => readdirSync(docs).filter(name => name.endsWith('.md') && name !== 'README.md').sort()
  .flatMap(name => entriesOf(name, readFileSync(docs + name, 'utf8')))

export const writeIndex = entries => `# Interpretations

An AMB number marks a place where the text leaves a choice, or where the library departs from it. This page says where each one is explained. [How to read the annotations](../decisions.md#how-to-read-the-annotations) says more about the numbers.

This page is written by \`npm run interpretations\`. Change the entry, not this page.

## By subject

${[...new Map(entries.map(({ file, page }) => [file, page]))].toSorted(([, a], [, b]) => a.localeCompare(b, 'en')).map(([file, page]) => `- [${page}](${file})`).join('\n')}

## By number

| Number | Subject | Page |
| --- | --- | --- |
${entries.toSorted((a, b) => a.key.localeCompare(b.key)).map(({ key, subject, file, page, section }) =>
    `| ${key} | ${subject.replaceAll('|', '\\|')} | [${page}](${file}${section}) |`).join('\n')}
`

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(indexFile, writeIndex(readEntries()))
