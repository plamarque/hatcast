import { createHash } from 'node:crypto'

const canonical = value => Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']'
  : value !== null && typeof value === 'object' ? '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}'
    : JSON.stringify(value)
const digest = value => 'sha256:' + createHash('sha256').update(value).digest('hex')
const timestamp = value => typeof value === 'string' ? Date.parse(value) : NaN
const workflow = '.github/workflows/migration-staging-gate.yml'
const callerWorkflow = '.github/workflows/deploy-v2-cloud-run.yml'
const requiredFiles = [workflow, callerWorkflow, 'package-lock.json', 'apps/web/playwright.config.ts',
  'apps/web/e2e/migration/migration-consultation.mobile.spec.ts',
  'apps/web/e2e/migration/migration-consultation.desktop.spec.ts',
  'apps/web/e2e/helpers/migration-malice.ui.ts',
  'scripts/v2/e1-staging-migration-assert.mjs', 'scripts/v2/fixtures/malice-migration-golden.json',
  'scripts/v2/a0-migration-collector.mjs', 'scripts/v2/collect-cloud-run-evidence.mjs']

export async function reviewMigrationActions(check, candidate, staging, attempt, source, e1Fixture) {
  const reasons = []
  const block = reason => ({ verdict: 'blocked', reasons: [reason] })
  if (!attempt) return block('migration-attempt-missing')
  if (!/^[1-9][0-9]*$/.test(attempt.runId) || !Number.isSafeInteger(attempt.attempt) || attempt.attempt < 1 ||
      attempt.candidateSha !== candidate.sha || attempt.checkId !== check.id || attempt.workflow !== workflow ||
      attempt.execution !== 'completed' || !['pass', 'failed'].includes(attempt.result) ||
      (attempt.result === 'pass' && attempt.skippedAssertionIds?.length) ||
      attempt.inputsDigest !== check.inputsDigest) return block('migration-manifest-attempt-invalid')
  if (attempt.attempt > 1) return block('migration-retry-history-requires-review')
  const name = `a0-migration-${attempt.runId}-attempt-${attempt.attempt}`
  const [metadata, files] = await Promise.all([
    source.run(attempt.runId, attempt.attempt).catch(() => null),
    source.artifact(attempt.runId, name, { summary: 'summary.json', results: 'results.json',
      before: 'before.json', after: 'after.json' }).catch(() => null),
  ])
  const run = metadata?.run
  const matches = (metadata?.jobs ?? []).filter(job => ['migration-staging-gate', 'a0-migration / migration-staging-gate',
    'a0-migration-auto / migration-staging-gate'].includes(job.name))
  const job = matches[0]
  const { summary, results, before, after } = files ?? {}
  const caller = run?.path?.split('@')[0]
  const ref = `${source.repo}/${caller}@`
  const workflowMatches = caller === workflow || (caller === callerWorkflow &&
    run.referenced_workflows?.some(row => row.path?.split('@')[0] === `${source.repo}/${workflow}` && row.sha === candidate.sha))
  if (!metadata || matches.length !== 1 || String(run.id) !== attempt.runId ||
      run.run_attempt !== attempt.attempt || metadata.latestAttempt !== attempt.attempt ||
      run.head_sha !== candidate.sha || !workflowMatches ||
      !(run.status === 'completed' || source.ownActiveRun?.(run) === true) ||
      String(job.run_id) !== attempt.runId || job.head_sha !== candidate.sha || job.status !== 'completed') {
    return block('migration-actions-identity-unverified')
  }
  if (attempt.result === 'failed' && job.conclusion === 'failure') {
    return { verdict: 'failed', reasons: ['migration-actions-failed'], runId: attempt.runId,
      attempt: attempt.attempt, artifact: files?.url ?? null, source: 'github-actions' }
  }
  if (!summary || !results || !before || !after ||
      !(run.conclusion === 'success' || source.ownActiveRun?.(run) === true ||
        (run.status === 'completed' && source.combinedFailure?.(metadata))) || job.conclusion !== 'success' ||
      summary.evidenceVersion !== 1 || summary.gate !== 'migration' || summary.runId !== attempt.runId ||
      summary.attempt !== attempt.attempt || summary.candidateSha !== candidate.sha ||
      summary.workflowSha !== candidate.sha || !summary.workflowRef?.startsWith(ref) ||
      summary.structural !== 'success' || summary.playwright !== 'success' || summary.jobStatus !== 'success') {
    return block('migration-actions-identity-unverified')
  }
  if (attempt.runUrl !== `https://github.com/${source.repo}/actions/runs/${attempt.runId}` &&
      attempt.runUrl !== `https://github.com/${source.repo}/actions/runs/${attempt.runId}/attempts/${attempt.attempt}`) {
    reasons.push('migration-run-url-mismatch')
  }
  const actions = await source.actions(String(job.id)).catch(() => null)
  const expectedActions = ['actions/checkout@v4', 'actions/setup-node@v4', 'actions/upload-artifact@v4', 'google-github-actions/auth@v2']
  if (actions?.status !== 'matched' || expectedActions.some(action => !/^[a-f0-9]{40}$/.test(actions.actions?.[action] ?? ''))) {
    reasons.push('migration-action-versions-unverified')
  }
  for (const path of requiredFiles) {
    const content = await source.candidateFile?.(candidate.sha, path).catch(() => null)
    if (!content || digest(content) !== summary.files?.[path]) reasons.push('migration-candidate-file-mismatch:' + path)
  }
  const structuralStep = job.steps?.find(step => step.name === 'Migration counts assert (E1 §6)')
  const playwrightStep = job.steps?.find(step => step.name === 'Run migration Playwright gate (MIG-E2E golden Malice)')
  if (staging?.status !== 'matched' || e1Fixture?.seasonVerified !== true ||
      [before, after].some((row, i) => row.phase !== ['before-t3', 'after-t3'][i] ||
        row.runId !== attempt.runId || row.attempt !== attempt.attempt || row.sha !== candidate.sha ||
        row.status !== 'matched' || row.urlAttributed !== true || row.expectedDigest !== staging.digest ||
        row.revision?.digest !== staging.digest || row.revision?.name !== staging.revision ||
        row.generationId !== staging.generationId || row.service?.ready !== true || row.service?.reconciling !== false ||
        row.service?.generation !== row.service?.observedGeneration || row.service?.traffic?.length !== 1 ||
        row.service?.traffic[0].percent !== 100 || row.service?.traffic[0].revision !== staging.revision) ||
      before.fingerprint !== after.fingerprint || before.service?.uid !== after.service?.uid ||
      before.revision?.uid !== after.revision?.uid || !/^[a-f0-9]{64}$/.test(before.fingerprint ?? '') ||
      !(timestamp(job.started_at) <= timestamp(before.startedAt) && timestamp(before.completedAt) <= timestamp(after.startedAt) &&
        timestamp(after.completedAt) <= timestamp(job.completed_at) + 999 &&
        structuralStep?.conclusion === 'success' && playwrightStep?.conclusion === 'success' &&
        timestamp(before.completedAt) <= timestamp(structuralStep.started_at) + 999 &&
        timestamp(structuralStep.completed_at) <= timestamp(playwrightStep.started_at) &&
        timestamp(playwrightStep.completed_at) <= timestamp(after.startedAt) &&
        timestamp(after.completedAt) <= timestamp(staging.observedAt))) reasons.push('migration-staging-continuity-unverified')
  if (!summary.toolchain?.node || !summary.toolchain?.npm || !summary.toolchain?.chromium?.length || !summary.toolchain?.runnerOs || !summary.toolchain?.runnerArch ||
      !summary.toolchain?.imageVersion || !summary.toolchain?.playwright || typeof summary.strictParity !== 'boolean') {
    reasons.push('migration-toolchain-unverified')
  }
  if (summary.fixture?.troupe !== 'la-malice' || !summary.fixture?.season ||
      !check.fixtureIds?.includes('malice')) reasons.push('migration-fixture-unverified')
  const inputs = { profile: 'hatcast-migration-inputs/v1', candidateSha: candidate.sha,
    files: summary.files, actions: actions?.actions ?? {}, fixture: summary.fixture,
    selection: check.selection, toolchain: summary.toolchain, strictParity: summary.strictParity }
  if (digest(canonical(inputs)) !== check.inputsDigest) reasons.push('migration-input-digest-mismatch')
  if (!results.available || results.errors !== 0 || !results.tests?.length || results.tests.some(test =>
    test.outcome !== 'expected' || test.expectedStatus !== 'passed' || test.attempts?.length !== 1 ||
    test.attempts[0].retry !== 0 || test.attempts[0].status !== 'passed')) reasons.push('migration-results-not-clean')
  if (!check.selection?.length || check.selection.some(row => row.suite !== 'migration' || !row.assertionIds?.length)) reasons.push('migration-selection-invalid')
  for (const row of check.selection ?? []) {
    for (const id of row.assertionIds) {
      if (results.tests?.filter(test => test.id === id && test.project === row.project && test.outcome === 'expected').length !== 1) {
        reasons.push('migration-coverage-missing:' + row.project + '/' + id)
      }
    }
  }
  return { verdict: reasons.length ? 'blocked' : 'pass', reasons, runId: attempt.runId,
    attempt: attempt.attempt, artifact: files.url, source: 'github-actions', actions: actions?.actions, inputs }
}
