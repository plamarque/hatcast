import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync } from 'node:fs'

const suite = process.argv[2]
if (!['version', 'release'].includes(suite)) throw new Error('Expected version or release')

const started = new Date()
const result = spawnSync(process.execPath, [
  'node_modules/.bin/nx', 'run', `pilot:${suite}`, '--outputStyle=static',
], { encoding: 'utf8', env: { ...process.env, NX_DAEMON: 'false' } })
if (result.error) throw result.error
process.stdout.write(result.stdout)
process.stderr.write(result.stderr)

const hit = result.stdout.includes('1/1 hit')
const executed = result.stdout.includes('0/1 hit')
const outcome = result.status !== 0 ? 'failed' : hit ? 'hit' : executed ? 'executed' : 'unknown'
const directory = '.local/nx-pilot'
mkdirSync(directory, { recursive: true })
appendFileSync(`${directory}/usage.jsonl`, JSON.stringify({
  started, suite, outcome, milliseconds: Date.now() - started.getTime(),
}) + '\n')
process.exitCode = result.status ?? 1
