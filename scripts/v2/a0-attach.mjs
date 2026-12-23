import { validateRecord } from './a0-manifest.mjs'
import { disposition, selection } from './a0-selection.mjs'

export const attemptFiles = gate => ({
  summary: 'attempt.json', details: 'details.json',
  ...(gate === 'e1' && { before: 'cloud-run-before.json', after: 'cloud-run-after.json',
    fixtureBefore: 'fixture-before.json', fixtureAfter: 'fixture-after.json' }),
})

// Produce a proposed revision. Only a separate compare-and-swap writes the evidence branch.
export async function attachRun(previous, source, runId, number) {
  validateRecord(previous)
  if (!/^[1-9][0-9]*$/.test(runId) || !Number.isSafeInteger(number) || number < 1) throw new Error('Invalid run')
  const record = structuredClone(previous)
  const { candidate, evidence, verification, timing } = record
  const { run, jobs } = await source.run(runId, number)
  if (run.head_sha !== candidate.sha || String(run.id) !== runId || run.run_attempt !== number ||
      run.status !== 'completed') throw new Error('Run does not match candidate or attempt')
  const migrationJobs = jobs.filter(job => ['migration-staging-gate', 'a0-migration / migration-staging-gate'].includes(job.name))
  if (migrationJobs.length) {
    const check = verification.checks.find(item => item.id === 'migration')
    const job = migrationJobs[0]
    if (migrationJobs.length !== 1 || !check || job.head_sha !== candidate.sha ||
        ![check.workflow, '.github/workflows/deploy-v2-cloud-run.yml'].includes(run.path?.split('@')[0])) throw new Error('Ambiguous migration job')
    const files = await source.artifact(runId, `a0-migration-${runId}-attempt-${number}`,
      { summary: 'summary.json', results: 'results.json' }).catch(() => null)
    const tests = files?.results?.tests ?? []
    const skipped = tests.filter(test => test.outcome === 'skipped').map(test => test.id)
    const clean = files?.summary?.candidateSha === candidate.sha && files.summary.runId === runId &&
      files.summary.attempt === number && files.summary.structural === 'success' &&
      files.summary.playwright === 'success' && files.results.available && files.results.errors === 0 &&
      tests.length > 0 && tests.every(test => test.outcome === 'expected' && test.expectedStatus === 'passed' &&
        test.attempts?.length === 1 && test.attempts[0].retry === 0 && test.attempts[0].status === 'passed')
    evidence.attempts.push({ checkId: check.id, candidateSha: candidate.sha, workflow: check.workflow, runId,
      attempt: number, runUrl: `https://github.com/${source.repo}/actions/runs/${runId}/attempts/${number}`,
      inputsDigest: check.inputsDigest, executed: check.selection.filter(row => row.assertionIds.every(id =>
        tests.some(test => test.id === id && test.project === row.project && test.outcome === 'expected'))),
      startedAt: job.started_at, finishedAt: job.completed_at,
      execution: ['success', 'failure'].includes(job.conclusion) ? 'completed' : job.conclusion === 'cancelled' ? 'cancelled' : 'incomplete',
      result: job.conclusion === 'failure' ? 'failed' : clean && job.conclusion === 'success' ? 'pass' : 'blocked',
      skippedAssertionIds: skipped, detail: `GitHub migration job ${job.id}: ${job.conclusion}; inputs require independent verification` })
    timing.intervals.push({ step: `migration-${runId}-${number}`, kind: 'execution',
      startedAt: job.started_at, finishedAt: job.completed_at })
  }
  for (const [gate, jobName] of [['t1', 'e2e-smoke'], ['e1', 'e1-preprod-gate']]) {
    const matches = jobs.filter(job => job.name === jobName || job.name === jobName + ' / ' + jobName)
    if (!matches.length) continue
    const job = matches[0]
    const check = verification.checks.find(item => item.id === gate || (gate === 'e1' && item.id === 't2'))
    if (matches.length !== 1 || !check || job.head_sha !== candidate.sha) throw new Error('Ambiguous job')
    const files = await source.artifact(runId, 'a0-' + gate + '-' + runId + '-attempt-' + number, attemptFiles(gate))
    const { details, summary, before, after, url } = files ?? {}
    if (summary && (summary.runId !== runId || summary.runAttempt !== number ||
        summary.triggerSha !== candidate.sha || summary.gate !== gate)) throw new Error('Wrong evidence')
    const results = details?.results ?? {}
    const skipped = []
    const executed = {}
    for (const [suite, report] of Object.entries(results)) {
      executed[suite] = { tests: (report.tests ?? []).filter(test => {
        if (test.outcome !== 'skipped') return true
        if (!disposition(gate, suite, test)) skipped.push(test.id ?? String(test.ordinal))
        return false
      }) }
    }
    const completed = ['success', 'failure'].includes(job.conclusion)
    const row = {
      checkId: check.id, candidateSha: candidate.sha, workflow: check.workflow, runId, attempt: number,
      runUrl: 'https://github.com/' + source.repo + '/actions/runs/' + runId + '/attempts/' + number,
      inputsDigest: check.inputsDigest, executed: selection(executed, gate),
      startedAt: job.started_at, finishedAt: job.completed_at,
      execution: completed ? 'completed' : job.conclusion === 'cancelled' ? 'cancelled' : 'incomplete',
      result: job.conclusion === 'failure' ? 'failed' : job.conclusion === 'success' && details && !skipped.length ? 'pass' : 'blocked',
      detail: 'GitHub job ' + job.id + ': ' + job.conclusion + (details ? '' : ' (details unavailable)'),
      skippedAssertionIds: skipped,
    }
    if (before && after && url && before.status === 'matched' && after.status === 'matched') {
      for (const observation of [before, after]) {
        const [, project, , region, , service] = observation.service.name.split('/')
        evidence.stagingObservations.push({
          id: observation.observationId, generationId: observation.generationId,
          deployment: { candidateSha: observation.sha, version: candidate.rcRef.slice('refs/tags/v'.length),
            buildId: observation.fingerprint, imageDigest: observation.revision.digest, project, region, service,
            revision: observation.revision.name, observedAt: observation.completedAt, evidenceUrl: url },
        })
      }
      row.stagingTarget = { beforeObservationId: before.observationId, afterObservationId: after.observationId,
        generationId: after.generationId, continuityEvidenceUrl: url }
    }
    evidence.attempts.push(row)
    timing.intervals.push({ step: gate + '-' + runId + '-' + number, kind: 'execution',
      startedAt: row.startedAt, finishedAt: row.finishedAt })
  }
  if (evidence.attempts.length === previous.evidence.attempts.length) throw new Error('No matching jobs')
  record.recordRevision++
  record.updatedAt = new Date().toISOString()
  validateRecord(record)
  return record
}
