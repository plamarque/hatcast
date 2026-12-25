import { execFileSync, spawnSync } from 'node:child_process'
import { posix as path } from 'node:path'

const web = 'apps/web/src/app/'
const api = 'services/api/src/'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })

// Read immutable Git objects, including on a runner without installed packages.
// Edges point from a dependency to its callers, never to the data it reads.
export function dependencies(candidate) {
  const sources = new Map()
  const callers = new Map()
  const tracked = new Set(git('ls-tree', '-r', '--name-only', candidate, '--', web, api).split('\n'))
  const read = file => {
    if (!sources.has(file)) sources.set(file, git('show', candidate + ':' + file))
    return sources.get(file)
  }
  function search(terms, root) {
    const args = ['grep', '-l', '-F', ...terms.flatMap(term => ['-e', term]), candidate, '--', root]
    const result = spawnSync('git', args, { encoding: 'utf8' })
    if (result.status === 1) return []
    if (result.status !== 0) throw new Error('Dépendances impossibles à vérifier')
    return result.stdout.trim().split('\n').map(line => line.slice(candidate.length + 1))
  }

  function webCallers(file) {
    const stem = file.slice(0, -3)
    const name = path.basename(stem)
    const selector = /selector:\s*['"](app-[\w-]+)['"]/.exec(read(file))?.[1]
    const terms = [name, ...(selector ? ['<' + selector] : [])]
    const found = new Set()
    for (const other of search(terms, web)) {
      if (other === file) continue
      const code = read(other)
      if (selector && code.includes('<' + selector)) {
        const owner = other.replace(/\.html$/, '.ts')
        found.add(owner)
      }
      if (!other.endsWith('.ts')) continue
      for (const match of code.matchAll(/(?:from\s*|import\s*\()(['"])(\.[^'"]+)\1/g)) {
        const dependency = path.normalize(path.join(path.dirname(other), match[2]))
        if (dependency !== stem && dependency !== file) continue
        // Type-only imports do not call the service at runtime. The Angular
        // compilation checks them, and direct tests still cover their contracts.
        const prefix = code.slice(0, match.index).split(/\bimport\s+/).at(-1)
        if (!prefix.startsWith('type ')) found.add(other)
      }
    }
    return [...found]
  }

  function apiCallers(file) {
    const names = [...read(file).matchAll(/^(?:data\s+|sealed\s+|abstract\s+)?(?:class|interface|object)\s+(\w+)/gm)]
      .map(match => match[1])
    if (!names.length) return []
    const found = search(names, api).filter(other => other !== file && other.endsWith('.kt') &&
      names.some(name => new RegExp('\\b' + name + '\\b').test(read(other))))
    const endpoint = /@GetMapping\("([^"]+)"\)/.exec(read(file))?.[1]
    const prefix = /@RequestMapping\("([^"]+)"\)/.exec(read(file))?.[1]
    if (prefix && endpoint) {
      const suffix = endpoint.split('/').at(-1)
      for (const client of search([prefix + '/'], web)) {
        if (client.endsWith('.ts') && read(client).includes('/' + suffix)) found.push(client)
      }
    }
    return found
  }

  return file => {
    if (!tracked.has(file)) return []
    if (!callers.has(file)) {
      const found = file.endsWith('.ts') ? webCallers(file) : file.endsWith('.kt') ? apiCallers(file) : []
      callers.set(file, found.sort())
    }
    return callers.get(file)
  }
}
