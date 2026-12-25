import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'

const workflow = parse(readFileSync(new URL('../../.github/workflows/deploy-v2-cloud-run.yml', import.meta.url), 'utf8'))

test('A0 runs separately from deployment and warns on uncertainty and fails on a confirmed error', () => {
  const jobs = workflow.jobs
  assert.match(workflow.concurrency.group, /inputs.operation/)
  assert.match(jobs['a0-await-staging'].if, /a0-finalize/)
  assert.deepEqual(jobs['a0-migration-auto'].needs, ['a0-await-staging'])
  assert.deepEqual(jobs['a0-observe-auto'].needs, ['a0-await-staging'])
  assert.match(jobs['a0-observe-auto'].if, /a0-review/)
  assert.match(jobs['a0-migration-auto'].if, /a0-finalize/)
  assert(!jobs.deploy.needs.includes('a0-observe-auto'))
  const steps = jobs['a0-observe-auto'].steps
  assert.match(steps[0].run, /A0_MIGRATION_RUN_ID/)
  assert.match(steps[0].run, /completed/)
  assert(steps.some(step => step.name === 'Publish A0 observation' && step.if === 'always()'))
  assert(steps.some(step => step.name === 'Signal missing or unsuccessful A0 evidence' && step.if === 'always()'))
  assert.match(steps.at(-1).run, /::warning::/)
  assert.match(steps.at(-1).run, /verdict === 'failed'/)
  assert.match(steps.at(-1).run, /candidateSha !== process.env.A0_CANDIDATE_SHA/)
  assert.match(jobs['a0-await-staging'].steps[0].run, /status.*completed/)
  assert.match(jobs['a0-await-staging'].steps[0].run, /conclusion.*success/)
})
