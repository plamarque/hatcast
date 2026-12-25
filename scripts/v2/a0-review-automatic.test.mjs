import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reviewAutomatic } from './a0-review-automatic.mjs'

const sha = 'a'.repeat(40)
const workflow = '.github/workflows/deploy-v2-cloud-run.yml'
function fixture() {
  const checks = ['t1', 'e1', 'migration'].map(checkId => ({ checkId, verdict: 'pass' }))
  const observation = {
    kind: 'automatic-staging-observation', provisional: true, candidateSha: sha, workflow,
    runId: '10', attempt: 1, migrationRunId: '12', migrationAttempt: 1,
    report: { candidateSha: sha, verdict: 'pass', checks, humanSmoke: { status: 'not-evaluated' } },
    manifest: { candidate: { sha }, decisions: [], evidence: { humanSmoke: [],
      attempts: checks.map(({ checkId }) => ({
        checkId, candidateSha: sha, attempt: 1, runId: checkId === 'migration' ? '12' : '10',
      })) } },
  }
  const runs = Object.fromEntries(['10', '11', '12'].map(id => [id, {
    latestAttempt: 1, jobs: [{ name: id === '12' ? 'a0-migration-auto / migration-staging-gate' : 'deploy', conclusion: 'success' }],
    run: { id, head_sha: sha, head_branch: 'staging-v2', path: workflow, status: 'completed',
      conclusion: 'success', run_attempt: 1, event: id === '10' ? 'push' : 'workflow_dispatch' },
  }]))
  const source = {
    run: async id => runs[id],
    artifact: async (id, name) => {
      assert.equal(id, '11')
      assert.equal(name, 'a0-automatic-11-attempt-1')
      return { observation, url: 'https://example.invalid/report' }
    },
  }
  return { observation, runs, source, review: () => reviewAutomatic(source, sha, '11', 1) }
}

test('reads the three completed runs for one candidate and reports automated results only', async () => {
  const f = fixture()
  const summary = await f.review()
  assert.equal(summary.verdict, 'pass')
  assert.equal(summary.stagingRunId, '10')
  assert.equal(summary.observerId, '11')
  assert.equal(summary.decisions, undefined)
})

test('reports the reason for a blocked observer even when the workflow failed', async () => {
  const f = fixture()
  f.runs['11'].run.conclusion = 'failure'
  delete f.observation.report
  f.observation.verdict = 'blocked'
  f.observation.reason = 'coverage differs'
  assert.equal((await f.review()).reason, 'coverage differs')
})

test('rejects missing evidence, mixed candidates, stale attempts and human decisions', async () => {
  for (const change of [
    f => { f.source.artifact = async () => null },
    f => { f.observation.report.verdict = 'blocked'; f.observation.report.candidateSha = 'b'.repeat(40) },
    f => { f.observation.manifest.evidence.attempts[0].candidateSha = 'b'.repeat(40) },
    f => { f.observation.migrationRunId = '11' },
    f => { f.runs['10'].latestAttempt = 2 },
    f => { f.runs['12'].run.status = 'in_progress' },
    f => { f.runs['12'].run.head_sha = 'b'.repeat(40) },
    f => { f.runs['12'].run.conclusion = 'failure' },
    f => { f.runs['11'].run.status = 'in_progress' },
    f => { f.observation.manifest.decisions.push({ kind: 'production-go' }) },
    f => { f.observation.report.checks.pop() },
  ]) {
    const f = fixture()
    change(f)
    await assert.rejects(f.review())
  }
})
