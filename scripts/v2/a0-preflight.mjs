import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { reviewMigrationActions } from './a0-migration-actions.mjs'
import { reviewMigration } from './a0-migration.mjs'
import { attachRun, attemptFiles } from './a0-attach.mjs'
import { reviewRecord, validateRecord } from './a0-manifest.mjs'
import { disposition, missingTransfers, selection } from './a0-selection.mjs'
import { confirmedRetries } from './release-recheck.mjs'
import { observe, resolveRuntimeManifest } from './collect-cloud-run-evidence.mjs'
import { executedActions, fixtureObservation, sameFixture } from './a0-proof-inputs.mjs'

const deployWorkflow = '.github/workflows/deploy-v2-cloud-run.yml'
const gates = {
  t1: {
    workflow: '.github/workflows/e2e-smoke.yml', environment: 'ci', job: 'e2e-smoke',
    steps: ['checkout', 'java', 'node', 'dependencies', 'node_specs', 'postgres', 'chromium', 'multiseason', 'playwright'],
    suites: ['multiseason', 'playwright', 'nodeSpecs'],
  },
  e1: {
    workflow: '.github/workflows/e1-preprod-gate.yml', environment: 'staging', job: 'e1-preprod-gate',
    steps: ['configuration', 'checkout', 'node', 'dependencies', 'health', 'pwa', 'malice_ready', 'fixture', 'chromium', 'playwright'],
    suites: ['playwright'],
  },
}
const shaPattern = /^[a-f0-9]{40}$/
const digestPattern = /^sha256:[a-f0-9]{64}$/
const fingerprintPattern = /^[a-f0-9]{64}$/
const runPattern = /^[1-9][0-9]*$/
const date = value => typeof value === 'string' ? Date.parse(value) : NaN
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const nonempty = value => typeof value === 'string' && value.trim().length > 0
const sortedUnique = values => Array.isArray(values) && values.length > 0 &&
  values.every((value, index) => nonempty(value) && (index === 0 || values[index - 1] < value))
const safeAttempt = value => Number.isSafeInteger(value) && value > 0
const identity = (runId, attempt) => runPattern.test(runId) && safeAttempt(attempt)
const artifactName = (gate, runId, attempt) => `a0-${gate}-${runId}-attempt-${attempt}`

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value !== null && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}'
  }
  return JSON.stringify(value)
}

function completeInputs(inputs, check, caller, gate) {
  const { contract, dependencies, toolchain, context } = inputs
  const files = Object.values(dependencies?.files ?? {})
  const requiredTools = ['runnerOs', 'runnerArch', 'runnerImageOs', 'runnerImageVersion', 'node', 'npm', 'playwright', 'chromium',
    ...(check.environment === 'ci' ? ['java', 'gradle'] : [])]
  const selection = contract?.selection
  const selectionKeys = Array.isArray(selection) ? selection.map(row => row.suite + '\0' + row.project) : []
  return files.length > 0 && files.every(hash => digestPattern.test(hash)) &&
    requiredTools.every(name => nonempty(toolchain?.[name])) &&
    Object.keys(toolchain?.actions ?? {}).length > 0 &&
    Object.values(toolchain.actions).every(sha => shaPattern.test(sha)) &&
    (check.environment !== 'ci' ||
      (Object.keys(dependencies?.images ?? {}).length > 0 &&
        Object.values(dependencies.images).every(digest => digestPattern.test(digest)))) &&
    context?.environment === check.environment &&
    sortedUnique(context.fixtureIds) &&
    canonical(context.fixtureIds) === canonical([...(check.fixtureIds ?? [])].sort()) &&
    (check.environment !== 'staging' || nonempty(context.fixtureGeneration)) &&
    sortedUnique(selectionKeys) && selection.every(row => sortedUnique(row.assertionIds)) &&
    canonical(selection) === canonical(check.selection.map(row => ({
      suite: row.suite, project: row.project, assertionIds: [...row.assertionIds].sort(),
    })).sort((a, b) => {
      const first = a.suite + '\0' + a.project
      const second = b.suite + '\0' + b.project
      return first < second ? -1 : first > second ? 1 : 0
    })) &&
    contract.workflows?.[caller] === inputs.candidateSha &&
    contract.workflows?.[gate.workflow] === inputs.candidateSha &&
    Object.values(contract.workflows).every(sha => shaPattern.test(sha)) &&
    Number.isInteger(contract.execution?.retries) && contract.execution.retries >= 0 &&
    Number.isInteger(contract.execution?.workers) && contract.execution.workers > 0 &&
    Array.isArray(contract.execution?.filters)
}

export function inputsDigest(inputs) {
  return 'sha256:' + createHash('sha256').update(canonical(inputs)).digest('hex')
}

// GitHub resolves action versions at job startup. Assemble the final profile only
// after reading the logs for that exact job and the staged fixture observations.
export function resolveInputs(details, actions, fixture, gateId, checkId = gateId) {
  const { inputs, results } = details
  if (inputs.profile || !inputs.workflows || !inputs.toolchain || !results) return inputs
  const reports = Object.values(results).filter(report => report.projects)
  const retries = new Set(reports.flatMap(report => report.projects.map(project => project.retries)))
  const t1 = gateId === 't1'
  const unresolved = (inputs.unresolved ?? []).filter(item =>
    !(item === 'external-action-commit-shas' && actions?.status === 'matched') &&
    !(item === 'staging-fixture-generation' && fixture?.seasonVerified))
  if (t1 && !inputs.toolchain.gradle) unresolved.push('gradle-version')
  if (t1 && !results.reminders?.available) unresolved.push('isolated-reminders')
  if (!t1 && !fixture?.seasonVerified) unresolved.push('season-baseline')
  const { chromium, postgresImageId, postgresRepoDigests, ...tools } = inputs.toolchain
  return {
    profile: 'hatcast-ci-inputs/v1', candidateSha: inputs.checkoutSha, checkId,
    contract: {
      id: 'a0-complete-v1', revision: inputs.checkoutSha, selection: selection(results, gateId),
      workflows: Object.fromEntries(Object.keys(inputs.workflows).map(path => [path, inputs.callerWorkflowSha])),
      execution: {
        filters: reports.map(report => report.projects.map(project => project.name).sort()),
        workers: results.playwright?.workers, retries: retries.size === 1 ? [...retries][0] : null,
        projects: reports.map(report => ({ workers: report.workers, projects: report.projects })),
      },
    },
    dependencies: {
      files: { ...inputs.files, ...inputs.workflows },
      ...(t1 && { images: { postgres: postgresImageId }, postgresRepoDigests: postgresRepoDigests ?? [] }),
    },
    toolchain: { ...tools, chromium: chromium?.length ? canonical(chromium) : null, actions: actions?.shas ?? {} },
    context: { environment: inputs.context.environment, fixtureIds: [...inputs.context.fixtures].sort(),
      ...(!t1 && { fixtureGeneration: fixture?.generation ?? null, season: fixture?.beforeSeason ?? null }) },
    unresolved,
  }
}

function verifiedInputs(check, attempt, inputs, manifest, caller, gate, reasons) {
  if (attempt.inputsDigest !== check.inputsDigest || !digestPattern.test(check.inputsDigest)) {
    reasons.push('manifest-input-digest-mismatch')
  }
  if (inputs?.profile !== 'hatcast-ci-inputs/v1' || inputs.unresolved?.length) {
    reasons.push('resolved-input-record-missing')
    return
  }
  if (inputs.candidateSha !== manifest.candidate.sha || inputs.checkId !== check.id ||
      inputs.contract?.id !== manifest.verification.contractId ||
      inputs.contract?.revision !== manifest.verification.contractRevision ||
      !completeInputs(inputs, check, caller, gate)) {
    reasons.push('input-record-identity-or-shape-mismatch')
    return
  }
  const digest = inputsDigest(inputs)
  if (digest !== check.inputsDigest) reasons.push('observed-input-digest-mismatch')
}

function coverage(check, attempt, gate, results, reasons, gateId, complete) {
  if (complete && gateId === 't1') {
    for (const id of missingTransfers(results)) reasons.push('missing-isolated-proof:' + id)
  }
  const claimed = new Set((attempt.executed ?? []).flatMap(row =>
    (row.assertionIds ?? []).map(id => JSON.stringify([row.suite, row.project, id]))))
  const missing = []
  const suites = complete && gateId === 't1' ? [...gate.suites, 'reminders'] : gate.suites
  for (const suite of suites) {
    const report = results?.[suite]
    const confirmed = suite === 'playwright' && Array.isArray(report?.tests)
      ? confirmedRetries(report, report.recheck, attempt.candidateSha) : []
    if (report?.available !== true || !Array.isArray(report.tests) || report.tests.length === 0) {
      reasons.push(`report-unavailable:${suite}`)
    } else if (suite === 'nodeSpecs') {
      if (report.nestedNotClean > 0 || report.tests.some(test => test.outcome !== 'passed')) reasons.push('node-specs-not-clean')
    } else if (report.globalErrorCount !== 0 || report.tests.some(test =>
      !(complete && disposition(gateId, suite, test)) &&
      !(suite === 'playwright' && test.outcome === 'flaky' &&
        confirmed.includes(JSON.stringify([test.project, test.id]))) && (
        test.expectedStatus !== 'passed' || test.outcome !== 'expected' || test.attempts?.length !== 1 ||
        test.attempts[0].retry !== 0 || test.attempts[0].status !== 'passed'))) {
      reasons.push(`report-not-clean:${suite}`)
    }
  }
  for (const row of check.selection ?? []) {
    const report = suites.includes(row.suite) ? results?.[row.suite] : null
    for (const id of row.assertionIds ?? []) {
      const tests = (report?.tests ?? []).filter(test => row.suite === 'nodeSpecs'
        ? row.project === 'node' && String(test.ordinal) === id
        : test.project === row.project && test.id === id)
      if (report?.available !== true || tests.length !== 1 ||
          !claimed.has(JSON.stringify([row.suite, row.project, id]))) {
        missing.push({ suite: row.suite, project: row.project, assertionId: id })
      }
    }
  }
  if (!check.selection?.length || check.selection.some(row => !row.assertionIds?.length) || missing.length) {
    reasons.push('required-coverage-unverified')
  }
  return missing
}

function observationMatches(record, sha, digest, phase) {
  const service = record?.service
  const revision = record?.revision
  const serving = service?.traffic?.filter(target => target.percent !== 0)
  return record?.evidenceVersion === 1 && record.phase === phase && record.status === 'matched' &&
    record.sha === sha && record.expectedDigest === digest && revision?.digest === digest &&
    record.urlAttributed === true && fingerprintPattern.test(record.fingerprint) &&
    Boolean(service?.name && service.uid && revision.uid && revision.name) &&
    typeof service.generation === 'string' && runPattern.test(service.generation) &&
    service.generation === service.observedGeneration && service.reconciling === false && service.ready === true &&
    serving?.length === 1 && serving[0].percent === 100 && serving[0].revision === revision.name &&
    record.generationId === `cloud-run:${service.uid}:${service.generation}`
}

function sameOccupancy(first, second) {
  return first.fingerprint === second.fingerprint && first.generationId === second.generationId &&
    first.service.name === second.service.name && first.revision.uid === second.revision.uid &&
    first.revision.name === second.revision.name &&
    canonical(first.service.traffic) === canonical(second.service.traffic)
}

async function staging(attempt, manifest, files, job, source, reasons) {
  const { before, after } = files
  const target = attempt.stagingTarget
  const sha = manifest.candidate.sha
  const deploymentAttempt = Number(after?.deploymentAttempt)
  const deploymentName = artifactName('staging-deploy', attempt.runId, deploymentAttempt)
  const observations = [before, after]
  if (!target || observations.some(record => record?.runId !== attempt.runId || record.attempt !== attempt.attempt) ||
      !safeAttempt(deploymentAttempt) || deploymentAttempt > attempt.attempt ||
      observations.some(record => record.deploymentArtifact !== deploymentName ||
        Number(record.deploymentAttempt) !== deploymentAttempt) ||
      !before.observationId || !after.observationId ||
      before.observationId !== target.beforeObservationId || after.observationId !== target.afterObservationId ||
      after.beforeObservationId !== before.observationId) {
    reasons.push('e1-observation-references-unverified')
    return { status: 'unverified' }
  }
  if (!files.url || target.continuityEvidenceUrl !== files.url) {
    reasons.push('manifest-continuity-artifact-link-mismatch')
    return { status: 'unverified' }
  }
  const deployment = await source.artifact(attempt.runId, deploymentName, {
    image: 'image.json', observed: 'cloud-run-deployed.json',
  }).catch(() => null)
  const image = deployment?.image
  const published = image?.image
  const encoded = published?.registryManifestBase64
  // Older direct-digest evidence keeps the original equality check.
  const digest = encoded === undefined && published?.runtimeDigest === undefined ? published?.digest
    : typeof encoded === 'string' && encoded.length <= 88 * 1024
      ? resolveRuntimeManifest(published.digest, Buffer.from(encoded, 'base64')) : null
  const deployed = deployment?.observed
  if (image?.evidenceVersion !== 1 || image.phase !== 'publish' || image.status !== 'matched' ||
      image.runId !== attempt.runId || image.attempt !== deploymentAttempt ||
      image.image?.source !== 'docker-push-sha-tag' || image.image.sha !== sha || !digestPattern.test(digest) ||
      (encoded !== undefined && published.runtimeDigest !== digest) ||
      deployed?.runId !== attempt.runId || deployed.attempt !== deploymentAttempt ||
      !deployed.observationId || observations.some(record => record.deploymentObservationId !== deployed.observationId)) {
    reasons.push('published-build-evidence-unverified')
    return { status: 'unverified' }
  }
  if (![ [deployed, 'deployed'], [before, 'before-e1'], [after, 'after-e1'] ].every(([row, phase]) =>
      observationMatches(row, sha, digest, phase)) ||
      after.continuity !== 'matched' || target.generationId !== deployed.generationId ||
      observations.some(row => !sameOccupancy(deployed, row))) {
    reasons.push('historical-staging-continuity-unverified')
    return { status: 'unverified' }
  }
  const observationTimes = [image.completedAt, deployed.startedAt, deployed.completedAt, before.startedAt,
    before.completedAt, after.startedAt, after.completedAt].map(date)
  if (observationTimes.some((value, index) => !Number.isFinite(value) ||
      (index > 0 && value < observationTimes[index - 1]))) {
    reasons.push('staging-observation-order-invalid')
    return { status: 'unverified' }
  }
  for (const observed of observations) {
    const matches = (manifest.evidence.stagingObservations ?? []).filter(row => row.id === observed.observationId)
    const entry = matches[0]
    const claimed = entry?.deployment
    if (matches.length !== 1 || entry.generationId !== observed.generationId || claimed?.candidateSha !== sha ||
        claimed.imageDigest !== digest || claimed.revision !== observed.revision.name ||
        claimed.evidenceUrl !== files.url ||
        !observed.service.name.endsWith(`/locations/${claimed.region}/services/${claimed.service}`) ||
        date(claimed.observedAt) !== date(observed.completedAt)) {
      reasons.push('manifest-staging-observation-mismatch')
      return { status: 'unverified' }
    }
  }
  const campaignStart = job.steps?.find(step => step.name === 'Staging health check (E1-SAN §0)')
  const campaignEnd = job.steps?.find(step => step.name === 'Independent retry verification' && step.conclusion === 'success')
    ?? job.steps?.find(step => step.name.startsWith('Run E1 Playwright gate'))
  // Actions timestamps have second precision, while the evidence timestamps include milliseconds.
  if (!(date(before.completedAt) < date(campaignStart?.started_at) + 1000 &&
        date(after.startedAt) >= date(campaignEnd?.completed_at))) {
    reasons.push('e1-observations-do-not-bracket-campaign')
    return { status: 'unverified' }
  }
  const targetDeployment = manifest.evidence.stagingObservations.find(row => row.id === after.observationId).deployment
  const fresh = await source.fresh({ sha, digest, target: targetDeployment }).catch(() => null)
  if (!observationMatches(fresh, sha, digest, 'preflight') ||
      !(date(fresh.startedAt) >= date(after.completedAt) && date(fresh.completedAt) >= date(fresh.startedAt))) {
    reasons.push('current-staging-observation-unverified')
    return { status: 'unverified', reasons: fresh?.reasons ?? [] }
  }
  if (!sameOccupancy(after, fresh)) {
    reasons.push('current-staging-occupancy-changed')
    return { status: 'changed', generationId: fresh.generationId, observedAt: fresh.completedAt }
  }
  return { status: 'matched', digest, revision: fresh.revision.name, generationId: fresh.generationId, observedAt: fresh.completedAt }
}

async function observedFixture(files, source, job, attempt, sha) {
  const historical = [files?.fixtureBefore, files?.fixtureAfter]
  const [before, after] = historical
  const playwright = job.steps?.find(step => step.name.startsWith('Run E1 Playwright gate'))
  const recheck = job.steps?.find(step => step.name === 'Independent retry verification' && step.conclusion === 'success')
  if (!before || !after || before.phase !== 'before-e1' || after.phase !== 'after-e1' ||
      historical.some(row => row.runId !== attempt.runId || row.attempt !== attempt.attempt || row.sha !== sha) ||
      !(date(before.startedAt) <= date(before.observedAt) && date(before.observedAt) <= date(playwright?.started_at) + 999 &&
        date(after.startedAt) >= date(recheck?.completed_at ?? playwright?.completed_at) && date(after.startedAt) <= date(after.observedAt))) {
    return { status: 'unverified', reason: 'fixture-observations-unavailable-or-unattributed' }
  }
  if (!sameFixture(historical)) {
    const changed = historical.every(row => row.status === 'matched') && before.generation !== after.generation
    return { status: changed ? 'changed' : 'unverified', reason: changed ? 'fixture-changed-during-e1' : 'fixture-marker-unverified' }
  }
  const fresh = await source.freshFixture?.().catch(() => null)
  if (fresh?.phase !== 'preflight' || fresh.status !== 'matched' || !(date(fresh.startedAt) >= date(after.observedAt) &&
      date(fresh.observedAt) >= date(fresh.startedAt))) {
    return { status: 'unverified', generation: before.generation, reason: fresh?.reason ?? 'current-fixture-generation-unverified' }
  }
  if (!sameFixture([...historical, fresh])) return { status: 'changed', reason: 'current-fixture-generation-changed' }
  const seasonVerified = [before, after, fresh].every(row => digestPattern.test(row.season)) && after.season === fresh.season
  return { status: 'matched', seasonVerified, beforeSeason: before.season, afterSeason: after.season,
    generation: before.generation, observedAt: fresh.observedAt }
}

async function checkAttempt(manifest, check, gateId, attempt, source, historyAmbiguous) {
  const gate = gates[gateId]
  const sha = manifest.candidate.sha
  const { runId, attempt: number } = attempt
  const reasons = []
  const result = { runId, attempt: number, recordedResult: attempt.result, availability: 'unverified', reasons }
  const runUrl = `https://github.com/${source.repo}/actions/runs/${runId}`
  if (!identity(runId, number) || attempt.candidateSha !== sha || attempt.workflow !== check.workflow ||
      ![runUrl, `${runUrl}/attempts/${number}`].includes(attempt.runUrl) ||
      !(date(attempt.startedAt) <= date(attempt.finishedAt))) {
    reasons.push('manifest-attempt-identity-mismatch')
    return { ...result, verdict: 'blocked' }
  }
  if (![gate.workflow, deployWorkflow].includes(check.workflow) || check.environment !== gate.environment) {
    reasons.push('unexpected-check-workflow-or-environment')
  }
  const name = artifactName(gateId, runId, number)
  const [metadata, files] = await Promise.all([
    source.run(runId, number).catch(() => null),
    source.artifact(runId, name, attemptFiles(gateId)).catch(() => null),
  ])
  const { summary, details } = files ?? {}
  result.availability = metadata && summary && details ? 'available' : 'incomplete'
  if (!metadata) reasons.push('actions-attempt-metadata-unavailable')
  if (!summary) reasons.push('attempt-artifact-unavailable')
  if (!details) reasons.push('details-artifact-unavailable')
  const run = metadata?.run
  const jobs = (metadata?.jobs ?? []).filter(job =>
    job.name === gate.job || job.name === `${gate.job} / ${gate.job}`)
  const job = jobs[0]
  const caller = run?.path?.split('@')[0]
  const ref = `${source.repo}/${caller}@`
  const workflowMatches = caller === check.workflow ||
    (caller === deployWorkflow && check.workflow === gate.workflow)
  const reusableMatches = caller === gate.workflow || (caller === deployWorkflow &&
    run.referenced_workflows?.some(workflow =>
      workflow.path?.split('@')[0] === `${source.repo}/${gate.workflow}` && workflow.sha === sha))
  const attributed = String(run?.id) === runId && run.run_attempt === number &&
    run.head_sha === sha && workflowMatches && reusableMatches && run.status === 'completed' &&
    jobs.length === 1 && String(job.run_id) === runId && job.head_sha === sha && job.status === 'completed' &&
    summary?.evidenceVersion === 1 && summary.gate === gateId && summary.runId === runId &&
    summary.runAttempt === number && summary.job === gate.job && summary.triggerSha === sha &&
    summary.workflowSha === sha && summary.workflowRef?.startsWith(ref)
  if (!attributed) reasons.push('actions-attempt-identity-unverified')
  if (attributed) {
    const observed = runPattern.test(job.id) ? await source.actions?.(job.id).catch(() => null) : null
    const required = ['actions/checkout@v4', 'actions/setup-node@v4', 'actions/upload-artifact@v4',
      ...(gateId === 't1' ? ['actions/setup-java@v4'] : []),
      ...(job.steps?.some(step => step.name === 'Authenticate Cloud Run evidence reader' && step.conclusion === 'success')
        ? ['google-github-actions/auth@v2'] : [])]
    const missing = required.filter(action => !observed?.actions[action])
    const matched = observed?.status === 'matched' && !missing.length
    result.executedActions = { jobId: job.id, status: matched ? 'matched' : 'unverified',
      shas: observed?.actions ?? {}, unresolved: [...new Set([...(observed?.unresolved ?? []), ...missing])].sort() }
    if (!matched) reasons.push('executed-action-shas-unverified')
    const profileActions = details?.inputs?.profile === 'hatcast-ci-inputs/v1' && details.inputs.toolchain?.actions
    if (profileActions && canonical(profileActions) !== canonical(observed?.actions)) {
      reasons.push('observed-action-shas-mismatch')
    }
  }
  const checkout = details?.inputs?.checkoutSha ?? details?.inputs?.candidateSha
  if (checkout !== sha) reasons.push('tested-checkout-unverified')
  if (details) {
    const inputs = details.inputs
    if (inputs?.profile !== 'hatcast-ci-inputs/v1' &&
        (inputs?.callerWorkflowRef !== summary?.workflowRef || inputs?.callerWorkflowSha !== summary?.workflowSha)) {
      reasons.push('details-workflow-identity-unverified')
    }
    if (gateId === 't1' && manifest.verification.contractId === 'a0-complete-v1' &&
        summary?.checks?.reminders?.outcome !== 'success') reasons.push('isolated-reminder-run-unverified')
    result.transfers = details.results?.playwright?.tests?.flatMap(test => {
      const destination = disposition(gateId, 'playwright', test)
      return destination ? [{ id: test.id, project: test.project, destination }] : []
    })
    result.missingCoverage = coverage(check, attempt, gate, details.results, reasons, gateId,
      manifest.verification.contractId === 'a0-complete-v1')
    if (details.results?.playwright?.recheck) {
      const report = details.results.playwright
      result.confirmedRetries = confirmedRetries(report, report.recheck, sha)
      if (summary?.checks?.recheck?.outcome !== 'success' || !result.confirmedRetries.length ||
          !job?.steps?.some(step => step.name === 'Independent retry verification' && step.conclusion === 'success')) {
        reasons.push('independent-recheck-unverified')
      }
    }
  }
  if (number > 1 || historyAmbiguous) reasons.push('retry-or-ambiguous-history')
  if (!safeAttempt(metadata?.latestAttempt) || metadata.latestAttempt < number) {
    reasons.push('latest-actions-attempt-unverified')
  } else if (metadata.latestAttempt > number) {
    reasons.push('newer-actions-attempt-exists')
  }
  if (attempt.execution !== 'completed' || attempt.result !== 'pass' || attempt.skippedAssertionIds?.length ||
      job?.conclusion !== 'success' || summary?.jobStatus !== 'success' ||
      ['cancelled', 'timed_out', 'action_required'].includes(run?.conclusion) ||
      gate.steps.some(step => summary?.checks?.[step]?.outcome !== 'success')) reasons.push('execution-not-clean')
  if (gateId === 'e1') {
    result.staging = attributed && files ? await staging(attempt, manifest, files, job, source, reasons) : { status: 'unverified' }
    result.fixture = attributed ? await observedFixture(files, source, job, attempt, sha)
      : { status: 'unverified', reason: 'actions-attempt-identity-unverified' }
    if (result.fixture.status !== 'matched') reasons.push(result.fixture.reason)
    else if (details?.inputs?.profile === 'hatcast-ci-inputs/v1' &&
        details.inputs.context?.fixtureGeneration !== result.fixture.generation) reasons.push('observed-fixture-generation-mismatch')
    // E1 also uses live season data discovered independently of this reserved event.
    if (details?.inputs?.profile === 'hatcast-ci-inputs/v1' &&
        details.inputs.context?.season !== result.fixture.beforeSeason) reasons.push('observed-season-mismatch')
    if (!result.fixture.seasonVerified) reasons.push('e1-live-season-baseline-unverified')
  }
  if (details) {
    const inputs = resolveInputs(details, result.executedActions, result.fixture, gateId, check.id)
    if (inputs.profile && !inputs.unresolved?.length && completeInputs(inputs, check, caller, gate)) {
      result.observedInputsDigest = inputsDigest(inputs)
    }
    verifiedInputs(check, attempt, inputs, manifest, caller, gate, reasons)
  }
  const failed = attributed && job.conclusion === 'failure'
  return { ...result, verdict: failed ? 'failed' : reasons.length ? 'blocked' : 'pass' }
}

export async function preflight(manifest, source) {
  if (manifest.schemaVersion !== 1 || !shaPattern.test(manifest.candidate?.sha) ||
      !Array.isArray(manifest.verification?.checks) || !Array.isArray(manifest.evidence?.attempts)) {
    return { mode: 'observation', verdict: 'blocked', reasons: ['manifest-shape-or-candidate-invalid'] }
  }
  if (manifest.releaseId) validateRecord(manifest)
  const reports = []
  for (const [gateId, gate] of Object.entries(gates)) {
    const checks = manifest.verification.checks.filter(check =>
      check.id === gateId || (gateId === 'e1' && check.id === 't2') || check.workflow === gate.workflow)
    const check = checks[0]
    if (checks.length !== 1) {
      reports.push({ gate: gateId, verdict: 'blocked', reasons: [checks.length ? 'ambiguous-check' : 'check-missing'] })
      continue
    }
    const attempts = manifest.evidence.attempts.filter(attempt => attempt.checkId === check.id)
    const waiverRecorded = (manifest.decisions ?? []).some(decision => decision.kind === 'waiver' &&
      decision.candidateSha === manifest.candidate.sha && decision.scope?.includes(check.id))
    const history = []
    for (const attempt of attempts) {
      try {
        history.push(await checkAttempt(manifest, check, gateId, attempt, source, attempts.length > 1))
      } catch {
        history.push({ runId: attempt.runId, attempt: attempt.attempt, verdict: 'blocked',
          reasons: ['evidence-shape-invalid'] })
      }
    }
    const verdict = history.length === 1 && history[0].verdict === 'pass' ? 'pass'
      : history.some(row => row.verdict === 'failed') ? 'failed' : 'blocked'
    reports.push({ gate: gateId, checkId: check.id, requirement: check.requirement, waiverRecorded,
      recordedDisposition: waiverRecorded ? 'waived' : verdict,
      verdict, reasons: history.length ? [] : ['attempt-missing'], attempts: history })
  }
  const stagingReport = reports.find(row => row.gate === 'e1')?.attempts?.at(-1)?.staging
  for (const check of manifest.verification.checks) {
    if (check.requirement === 'blocking' && !reports.some(row => row.checkId === check.id)) {
      if (check.id === 'migration') {
        const attempts = manifest.evidence.attempts.filter(row => row.checkId === check.id)
        const e1Fixture = reports.find(row => row.gate === 'e1')?.attempts?.at(-1)?.fixture
        if (attempts.length === 1) {
          reports.push({ gate: check.id, checkId: check.id,
            ...await reviewMigrationActions(check, manifest.candidate, stagingReport, attempts[0], source, e1Fixture) })
        } else if (attempts.length > 1) {
          reports.push({ gate: check.id, checkId: check.id, verdict: 'blocked', reasons: ['migration-retry-history-requires-review'] })
        } else {
          const proof = await source.migrationProof?.().catch(() => null)
          reports.push({ gate: check.id, checkId: check.id,
            ...reviewMigration(check, manifest.candidate, stagingReport, proof) })
        }
      } else {
        reports.push({ gate: check.id, checkId: check.id, verdict: 'blocked', reasons: ['separate-proof-required'] })
      }
    }
  }
  const record = manifest.releaseId ? reviewRecord(manifest, stagingReport) : null
  return {
    mode: 'observation', source: source.kind, candidateSha: manifest.candidate.sha,
    verdict: reports.some(report => report.verdict === 'failed') ? 'failed'
      : reports.some(report => report.verdict === 'blocked') ? 'blocked'
        : reports.some(report => report.verdict === 'recorded') ? 'recorded' : 'pass',
    releaseReadiness: reports.some(report => ['failed', 'blocked'].includes(report.verdict)) ||
      (record && record.humanSmoke.status === 'blocked') ? 'blocked'
      : reports.some(report => report.verdict === 'recorded') ? 'operator-review-required'
        : record?.humanSmoke.status === 'waived' ? 'waived' : 'observed',
    checks: reports,
    humanSmoke: record?.humanSmoke ?? { status: 'not-evaluated', recorded: manifest.evidence.humanSmoke?.length ?? 0 },
    record,
    decisionsRecorded: Object.fromEntries(['staging-acceptance', 'production-go'].map(kind =>
      [kind, (manifest.decisions ?? []).some(row => row.kind === kind && row.candidateSha === manifest.candidate.sha)])),
  }
}

function artifactFiles(dir, entries) {
  return Object.fromEntries(Object.entries(entries).map(([field, file]) => {
    try { return [field, json(join(dir, file))] } catch { return [field, null] }
  }))
}

function cliCommand(program, args) {
  return execFileSync(program, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 60000, maxBuffer: 8 * 1024 * 1024 })
}

// The job log endpoint may fail on a runner even when the completed run
// archive is available. Both paths must describe the very same job.
export function readJobActions(repo, jobId, command = cliCommand) {
  if (!runPattern.test(jobId)) throw new Error('Invalid Actions job ID')
  let log
  try {
    log = command('gh', ['api', '--hostname', 'github.com', '--method', 'GET',
      `repos/${repo}/actions/jobs/${jobId}/logs`])
  } catch {
    try {
      const archive = command('gh', ['run', 'view', '--repo', 'github.com/' + repo,
        '--job', String(jobId), '--log'])
      // gh prefixes each timestamped line with the job and step names.
      log = archive.replace(/^[^\t\r\n]+\t[^\t\r\n]+\t(?=\d{4}-\d{2}-\d{2}T)/gm, '')
    } catch {
      throw new Error('Actions job log unavailable from both sources: ' + jobId)
    }
  }
  return executedActions(log)
}

export function liveSource(repo, tmp) {
  const runPath = id => `repos/${repo}/actions/runs/${id}`
  const api = (...args) => JSON.parse(cliCommand('gh', ['api', '--hostname', 'github.com', '--method', 'GET', ...args]))
  return {
    kind: 'live', repo,
    candidateFile: async (sha, path) => execFileSync('git', ['show', sha + ':' + path], { timeout: 60000, maxBuffer: 8 * 1024 * 1024 }),
    async run(id, attempt) {
      const path = `${runPath(id)}/attempts/${attempt}`
      const run = api(path)
      const pages = api('--paginate', '--slurp', path + '/jobs?per_page=100')
      const latestAttempt = api(runPath(id)).run_attempt
      return { run, latestAttempt, jobs: pages.flatMap(page => page.jobs) }
    },
    async actions(jobId) {
      return readJobActions(repo, jobId)
    },
    freshFixture: () => fixtureObservation('preflight'),
    async artifact(id, name, entries) {
      const pages = api('--paginate', '--slurp', `${runPath(id)}/artifacts?name=${name}&per_page=100`)
      const matches = pages.flatMap(page => page.artifacts).filter(artifact => artifact.name === name)
      const artifact = matches[0]
      if (matches.length !== 1 || artifact.expired !== false || !runPattern.test(artifact.id)) return null
      const dir = mkdtempSync(join(tmp, 'artifact-'))
      cliCommand('gh', ['run', 'download', id, '--repo', 'github.com/' + repo, '--name', name, '--dir', dir])
      return { ...artifactFiles(dir, entries), url: `https://github.com/${repo}/actions/runs/${id}/artifacts/${artifact.id}` }
    },
    async fresh({ sha, digest, target }) {
      const startedAt = new Date().toISOString()
      const token = process.env.A0_CLOUD_RUN_TOKEN || cliCommand('gcloud', ['auth', 'print-access-token']).trim()
      const sample = await observe({ ...target, baseUrl: process.env.A0_STAGING_URL, sha, digest,
        get: async url => {
          const response = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: 'error',
            headers: { authorization: `Bearer ${token}` } })
          if (!response.ok) throw new Error('cloud-run-read-unavailable')
          return response.json()
        },
      })
      return { ...sample, evidenceVersion: 1, phase: 'preflight', startedAt, completedAt: new Date().toISOString() }
    },
  }
}

// Produce a reviewable proposal only. The operator approves the selection and
// inputs separately before using --prepare, which verifies the local RC tag.
export async function proposeProfiles(source, runId, number) {
  if (!identity(runId, number)) throw new Error('Invalid run or attempt')
  const { run, jobs } = await source.run(runId, number)
  if (String(run.id) !== runId || run.run_attempt !== number || run.status !== 'completed' ||
      run.path.split('@')[0] !== deployWorkflow) throw new Error('Expected completed staging workflow')
  const profiles = {}
  for (const [id, gate] of Object.entries(gates)) {
    const matches = jobs.filter(job => job.name === gate.job || job.name === gate.job + ' / ' + gate.job)
    const job = matches[0]
    if (matches.length !== 1 || job.head_sha !== run.head_sha) throw new Error('Ambiguous job: ' + id)
    const files = await source.artifact(runId, artifactName(id, runId, number), attemptFiles(id))
    if (files?.summary?.triggerSha !== run.head_sha || files.summary.runAttempt !== number ||
        files.summary.runId !== runId || files.summary.gate !== id ||
        files.details?.inputs?.checkoutSha !== run.head_sha) throw new Error('Missing evidence for ' + id)
    const actions = await source.actions(job.id)
    const fixture = id === 'e1'
      ? await observedFixture(files, source, job, { runId, attempt: number }, run.head_sha)
      : null
    profiles[id] = resolveInputs(files.details, { status: actions.status, shas: actions.actions }, fixture, id)
  }
  return profiles
}

export function prepareRecord(context, profiles) {
  const { candidate, productionBaseline, humanScenarioIds, releaseDecision, candidateReadyAt } = context
  const contractId = 'a0-complete-v1'
  const contractRevision = candidate.sha
  const checks = Object.entries(gates).map(([id, gate]) => {
    const inputs = profiles[id]
    const check = {
      id, requirement: 'blocking', workflow: gate.workflow, environment: gate.environment,
      fixtureIds: inputs.context.fixtureIds, selection: inputs.contract.selection,
      inputsDigest: inputsDigest(inputs), scopeReason: 'Complete ' + id + ' selection approved for this candidate',
    }
    const reasons = []
    verifiedInputs(check, check, inputs, { candidate, verification: { contractId, contractRevision } },
      deployWorkflow, gate, reasons)
    if (reasons.length) throw new Error('Invalid approved profile ' + id + ': ' + reasons.join(', '))
    return check
  })
  if (context.migration === true) {
    if (context.migrationCheck?.id !== 'migration' || context.migrationCheck.requirement !== 'blocking') {
      throw new Error('Separate migration proof required')
    }
    checks.push(context.migrationCheck)
  } else if (context.migration !== false) throw new Error('Declare migration scope')
  const record = {
    schemaVersion: 1, releaseId: 'hatcast-' + candidate.rcRef.slice('refs/tags/v'.length),
    recordRevision: 1, createdAt: candidateReadyAt, updatedAt: candidateReadyAt,
    productionBaseline, candidate, verification: { contractId, contractRevision, path: 'complete', checks, humanScenarioIds },
    evidence: { attempts: [], stagingObservations: [], humanSmoke: [], productionDeployment: null },
    decisions: [releaseDecision], timing: { candidateReadyAt, intervals: [], incidents: [] },
  }
  validateRecord(record)
  return record
}

async function main() {
  const { values } = parseArgs({ options: {
    'propose-profiles': { type: 'string' }, prepare: { type: 'string' }, profiles: { type: 'string' },
    'propose-migration-run': { type: 'string' },
    'attach-run': { type: 'string' }, attempt: { type: 'string' },
    'migration-proof': { type: 'string' },
    manifest: { type: 'string' }, repo: { type: 'string' }, 'evidence-dir': { type: 'string' },
  } })
  if (values.prepare && values.profiles) {
    const record = prepareRecord(json(values.prepare), json(values.profiles))
    const tagSha = cliCommand('git', ['rev-parse', '--verify', record.candidate.rcRef + '^{commit}']).trim()
    if (tagSha !== record.candidate.sha) throw new Error('RC does not match candidate')
    console.log(JSON.stringify(record, null, 2))
    return
  }
  if ((!values.manifest && !values['propose-profiles']) || !/^[\w.-]+\/[\w.-]+$/.test(values.repo ?? '')) {
    throw new Error('Usage: node scripts/v2/a0-preflight.mjs --manifest FILE --repo OWNER/REPO [--evidence-dir DIR]')
  }
  const manifest = values.manifest && json(values.manifest)
  if (manifest) validateRecord(manifest)
  const replay = values['evidence-dir']
  const tmp = replay ? null : mkdtempSync(join(tmpdir(), 'hatcast-a0-'))
  try {
    const source = replay ? {
      kind: 'replay', repo: values.repo,
      candidateFile: async (sha, path) => readFileSync(join(replay, 'candidate-files', sha, path)),
      run: async (id, attempt) => json(join(replay, `run-${id}-attempt-${attempt}.json`)),
      artifact: async (_id, name, entries) => artifactFiles(join(replay, name), { ...entries, url: 'artifact-url.json' }),
      actions: async jobId => executedActions(readFileSync(join(replay, `job-${jobId}.log`), 'utf8')),
      freshFixture: async () => json(join(replay, 'fixture-fresh.json')),
      fresh: async () => json(join(replay, 'fresh.json')),
    } : liveSource(values.repo, tmp)
    if (values['migration-proof']) {
      const dir = values['migration-proof']
      source.migrationProof = async () => ({ metadata: json(join(dir, 'metadata.json')),
        results: readFileSync(join(dir, 'results.json')), before: readFileSync(join(dir, 'before.json')),
        after: readFileSync(join(dir, 'after.json')), structural: readFileSync(join(dir, 'structural.txt')),
        script: readFileSync(join(dir, 'campaign.mjs')) })
    }
    if (values['propose-profiles']) {
      const profiles = await proposeProfiles(source, values['propose-profiles'], Number(values.attempt))
      console.log(JSON.stringify(profiles, null, 2))
      return
    }
    if (values['propose-migration-run']) {
      const proposed = await attachRun(manifest, source, values['propose-migration-run'], Number(values.attempt))
      const report = await preflight(proposed, source)
      const migration = report.checks.find(check => check.checkId === 'migration')
      if (!migration) throw new Error('Migration check missing')
      console.log(JSON.stringify({ migration,
        proposedInputsDigest: migration.inputs ? inputsDigest(migration.inputs) : null }, null, 2))
      return
    }
    if (values['attach-run']) {
      const proposed = await attachRun(manifest, source, values['attach-run'], Number(values.attempt))
      const report = await preflight(proposed, source)
      for (const check of report.checks) {
        for (const attempt of check.attempts ?? []) {
          const row = proposed.evidence.attempts.find(entry => entry.checkId === check.checkId &&
            entry.runId === attempt.runId && entry.attempt === attempt.attempt)
          if (!row || row.runId !== values['attach-run'] || row.attempt !== Number(values.attempt)) continue
          if (attempt.observedInputsDigest) row.inputsDigest = attempt.observedInputsDigest
          else row.detail += ' (observed inputs unavailable, expected digest only)'
          row.result = attempt.verdict
        }
      }
      validateRecord(proposed)
      console.log(JSON.stringify(proposed, null, 2))
      return
    }
    const report = await preflight(manifest, source)
    console.log(JSON.stringify(report, null, 2))
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main()
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid preflight arguments or JSON' : error.message)
    process.exitCode = 2
  }
}
