import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { describe, expect, it } from 'vitest'

// Every link between the documents leads to a file that exists and, after a #, to a heading or an anchor in it.
// Links to other sites are not opened. What the code says about a document (`docs/fast.md, "A heading"`) is held to the same.

const root = fileURLToPath(new URL('..', import.meta.url))
const here = 'https://github.com/bartcortooms/libthbce2020/blob/main/'
const read = path => readFileSync(join(root, path), 'utf8')

const walk = folder => readdirSync(join(root, folder), { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? (['node_modules', 'target', 'dist'].includes(entry.name) ? [] : walk(`${folder}/${entry.name}`)) : [`${folder}/${entry.name}`])

/** The text without fenced code and comments. Lines keep their place. */
const outsideFences = text => {
  let fence
  return text.replace(/<!--[^]*?-->/g, comment => comment.replace(/[^\n]/g, '')).split('\n').map(line => {
    const mark = line.match(/^\s*(?:>\s*)*(`{3,}|~{3,})(.*)$/)
    if (!fence) {
      if (mark) fence = mark[1]
      return mark ? '' : line
    }
    if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = undefined
    return ''
  }).join('\n')
}

const codeSpan = /(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/g

/** The words of a heading as a reader sees them: code keeps its signs, a link its text, a picture nothing. */
const headingText = source => {
  const code = []
  return source.replace(codeSpan, (all, ticks, inside) => `\u0000${code.push(inside.trim()) - 1}\u0000`)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/(?<![\p{L}\p{N}_])(_+)(.+?)\1(?![\p{L}\p{N}_])/gu, '$2')
    // eslint-disable-next-line no-control-regex
    .replace(/\u0000(\d+)\u0000/g, (all, index) => code[index])
}

/** GitHub's name for a heading: small letters, accents kept, signs dropped, each space a hyphen. */
const slug = text => text.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{Nd}\p{Pc}\- ]/gu, '').replaceAll(' ', '-')

const headingsOf = text => [...outsideFences(text).matchAll(/^ {0,3}#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/gm)].map(([, heading]) => headingText(heading))

/** What the code may quote from a document: a heading, or the bold words that open a paragraph. */
const titlesOf = text => [...headingsOf(text), ...[...outsideFences(text).matchAll(/^\*\*(.+?)\.?\*\*/gm)].map(([, words]) => words)]

/** All that a link into this document may name after its #. A repeated heading gets -1, then -2. */
const anchorsOf = text => {
  const seen = new Map()
  const anchors = new Set()
  for (const name of headingsOf(text).map(slug)) {
    const before = seen.get(name) ?? 0
    seen.set(name, before + 1)
    anchors.add(before ? `${name}-${before}` : name)
  }
  for (const [, name] of outsideFences(text).replace(codeSpan, '').matchAll(/<[a-z][^>]*\s(?:id|name)="([^"]+)"/gi)) anchors.add(name)
  return anchors
}

const linksOf = text => {
  const shown = outsideFences(text).replace(codeSpan, 'code')
  return [
    /\]\(\s*<?((?:[^\s()<>]|\([^\s()]*\))+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g,
    /^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?/gm,
    /<[a-z][^>]*\s(?:href|src)="([^"]+)"/gi
  ].flatMap(pattern => [...shown.matchAll(pattern)].map(([, target]) => target))
}

const known = new Map()
const anchorsIn = path => known.get(path) ?? known.set(path, anchorsOf(read(path))).get(path)

/** What is wrong with a link that stands in the document `from`, or undefined. */
const problem = (from, link) => {
  const inside = link.startsWith(here) ? `/${link.slice(here.length)}` : link
  if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(inside)) return
  const [address, anchor] = inside.split('#').map(decodeURIComponent)
  const full = address === '' ? join(root, from) : address.startsWith('/') ? join(root, address) : resolve(root, dirname(from), address)
  const path = relative(root, full)
  if (path.startsWith('..') || !existsSync(full)) return `${from}: ${link} (no such file)`
  if (anchor === undefined) return
  const found = path.endsWith('.md') ? anchorsIn(path).has(anchor)
    : statSync(full).isFile() && /^L\d+$/.test(anchor) && Number(anchor.slice(1)) <= read(path).split('\n').length
  return found ? undefined : `${from}: ${link} (no such heading)`
}

const problems = (from, text) => linksOf(text).map(link => problem(from, link)).filter(Boolean)

const guides = walk('docs').filter(path => path.endsWith('.md'))
/** A part of a guide stands in a folder. The page that leads to it is the README of the folder, or the page beside it with the same name. */
const isPart = path => dirname(path) !== 'docs' && !path.endsWith('/README.md')
const wayIn = path => guides.find(guide => guide === `${dirname(path)}/README.md`) ?? `${dirname(path)}.md`
const documents = ['README.md', 'README.fr.md', 'AGENTS.md', 'CHANGELOG.md', 'spec/README.md', 'spec/ISSUES.md', 'spec/DOUBTS.md', ...walk('spec/issues'), ...walk('spec/doubts'), 'fast/proof/README.md', 'examples/weather/README.md',
  ...guides, ...walk('usability').filter(path => path.endsWith('.md'))]

describe('links of the documents', () => {
  it('lead to a file and a heading that exist', () => {
    expect(documents.flatMap(path => problems(path, read(path)))).toEqual([])
  })

  it('are there for every guide, once, in the list of documents', () => {
    const rows = [...read('docs/README.md').matchAll(/^\| \[[^\]]+\]\(([^)#]+)\) \|/gm)].map(([, file]) => `docs/${file}`)
    expect(rows.sort()).toEqual(guides.filter(path => path !== 'docs/README.md' && !isPart(path)).sort())
  })

  it('are there for every part of a guide, on the page that leads to it', () => {
    const parts = guides.filter(isPart)
    expect(parts.length).toBeGreaterThan(20)
    expect(parts.filter(path => !linksOf(read(wayIn(path))).some(link => join(dirname(wayIn(path)), link.split('#')[0]) === path))).toEqual([])
  })

  it('are right where the code names a document', () => {
    const files = ['src', 'examples', 'bin', 'fast', 'tools'].flatMap(walk).filter(path => /\.(js|ts|css|html|rs)$/.test(path))
    const wrong = files.flatMap(path => {
      const text = read(path).replace(/\n\s*(?:\/\/+|\*)?[ \t]*/g, ' ')
      return [...text.matchAll(/(?<![\w-])((?:docs|spec|usability)\/[\w./-]+\.md)(#[^\s'"`)\],]+)?(?:, "([^"]+)")?/g)].flatMap(([, file, anchor = '', heading]) => {
        const broken = problem(path, `/${file}${anchor}`)
        if (broken) return [broken]
        return heading && !titlesOf(read(file)).includes(heading.replace(/[.,]$/, '')) ? [`${path}: ${file}, "${heading}" (no such heading)`] : []
      })
    })
    expect(wrong).toEqual([])
  })
})

describe('the check itself', () => {
  it('finds a file and a heading that do not exist', () => {
    const text = ['[good](docs/api.md)', '[file](docs/absent.md)', '[heading](docs/api.md#absent)', '[own](#absent)', '[outside](../elsewhere.md)',
      `[full](${here}docs/absent.md)`, '[![picture](docs/images/absent.png)](https://example.org)', '[ref]: docs/gone.md', '`[code](docs/no-link.md)`',
      '```', '[code](docs/no-link.md)', '```'].join('\n')
    expect(problems('README.md', text)).toEqual([
      'README.md: docs/absent.md (no such file)', 'README.md: docs/api.md#absent (no such heading)', 'README.md: #absent (no such heading)',
      'README.md: ../elsewhere.md (no such file)', `README.md: ${here}docs/absent.md (no such file)`,
      'README.md: docs/images/absent.png (no such file)', 'README.md: docs/gone.md (no such file)'
    ])
  })

  it('names headings as GitHub does', () => {
    const text = ['# L’été : où va la chaleur ?', '## `simulate(model, options)` and `a_b`', '## Cep & Cep,nr', '## Again', '## Again', '## Again ##',
      '## A [link](x.md) in *words*', '```sh', '# a comment', '```', '<a id="by-hand"></a>'].join('\n')
    expect([...anchorsOf(text)]).toEqual(['lété--où-va-la-chaleur-', 'simulatemodel-options-and-a_b', 'cep--cepnr', 'again', 'again-1', 'again-2',
      'a-link-in-words', 'by-hand'])
  })
})
