import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'

const suites = {
  version: ['npm', 'run', 'test', '-w', '@hatcast/web', '--', '--watch=false',
    '--include=src/app/core/app/app-version.service.spec.ts'],
  release: ['node', '--test', 'scripts/v2/release-light.test.mjs'],
}
const suite = process.argv[2]
if (!Object.hasOwn(suites, suite)) throw new Error('Expected version or release')

const directory = '.local/nx-pilot'
mkdirSync(directory, { recursive: true })
const [command, ...args] = suites[suite]
appendFileSync(`${directory}/launches.log`, `${new Date().toISOString()} ${suite}\n`)
const env = { ...process.env, NO_COLOR: '1' }
delete env.FORCE_COLOR
const result = spawnSync(command, args, { encoding: 'utf8', env })
const report = result.stdout + result.stderr
writeFileSync(`${directory}/${suite}.log`, report)
process.stdout.write(report)
if (result.error) throw result.error
process.exitCode = result.status ?? 1
