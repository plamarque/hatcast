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
