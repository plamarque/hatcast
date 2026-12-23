import Ajv from 'ajv/dist/2020.js'
import formats from 'ajv-formats'
import { execFileSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const schema = new URL('../../_bmad-output/implementation-artifacts/release-a0-manifest/release-manifest.v1.schema.json', import.meta.url)
const validate = formats(new Ajv({ strict: true })).compile(JSON.parse(readFileSync(schema)))
const time = Date.parse

function requireFact(condition, message) {
  if (!condition) throw new Error(message)
}

export function validateRecord(record) {
  if (!validate(record)) throw new Error('Invalid manifest: ' + JSON.stringify(validate.errors))
  const { candidate, evidence, verification, decisions, timing } = record
  requireFact(time(record.updatedAt) >= time(record.createdAt), 'Invalid chronology')
  requireFact(candidate.rcRef.startsWith('refs/tags/v' + candidate.version + '-rc.'), 'Version mismatch')
  requireFact(time(record.updatedAt) >= time(timing.candidateReadyAt), 'Invalid release timing')
  requireFact(decisions.some(row => row.kind === 'release-go'), 'Release decision missing')
  if (evidence.productionDeployment) {
    requireFact(evidence.productionDeployment.candidateSha === candidate.sha, 'Wrong production candidate')
  }
  const checks = new Map(verification.checks.map(check => [check.id, check]))
  requireFact(checks.size === verification.checks.length, 'Duplicate check')
  const attempts = new Set()
  for (const row of evidence.attempts) {
    const key = JSON.stringify([row.checkId, row.runId, row.attempt])
    requireFact(!attempts.has(key) && checks.get(row.checkId)?.workflow === row.workflow &&
      row.candidateSha === candidate.sha && time(row.finishedAt) >= time(row.startedAt), 'Invalid attempt')
    attempts.add(key)
  }
  for (const rows of [evidence.stagingObservations, evidence.humanSmoke]) {
    requireFact(new Set(rows.map(row => row.id)).size === rows.length, 'Duplicate observation')
  }
  for (const row of evidence.stagingObservations) {
    requireFact(row.deployment.candidateSha === candidate.sha, 'Wrong staging candidate')
  }
  for (const row of decisions) {
    requireFact(row.candidateSha === candidate.sha && row.recordRevision <= record.recordRevision &&
      time(row.decidedAt) <= time(record.updatedAt), 'Invalid decision')
  }
  for (const row of timing.intervals) requireFact(time(row.finishedAt) >= time(row.startedAt), 'Invalid interval')
}

function elapsed(intervals) {
  let end = 0
  let total = 0
  for (const row of [...intervals].sort((a, b) => time(a.startedAt) - time(b.startedAt))) {
    total += Math.max(0, time(row.finishedAt) - Math.max(end, time(row.startedAt)))
    end = Math.max(end, time(row.finishedAt))
  }
  return total
}

export function reviewRecord(record, staging) {
  validateRecord(record)
  const { evidence, timing, verification, candidate, decisions } = record
  const acceptance = decisions.findLast(row => row.kind === 'staging-acceptance')
  const production = decisions.findLast(row => row.kind === 'production-go')
  const waived = []
  const missing = verification.humanScenarioIds.filter(id => {
    const smoke = evidence.humanSmoke.findLast(row => row.scenarioId === id)
    if (!smoke || smoke.candidateSha !== candidate.sha || !acceptance?.scope.includes(smoke.id)) return true
    const target = evidence.stagingObservations.find(row => row.id === smoke.stagingObservationId)
    const validStaging = staging?.status === 'matched' && target?.generationId === staging.generationId &&
      target.deployment.imageDigest === staging.digest && target.deployment.revision === staging.revision &&
      time(smoke.observedAt) <= time(target.deployment.observedAt) &&
      time(target.deployment.observedAt) <= time(acceptance.decidedAt) &&
      time(acceptance.decidedAt) <= time(staging.observedAt)
    if (!validStaging) return true
    if (smoke.result === 'pass' && smoke.persistence !== 'not-verified') return false
    const waiver = decisions.findLast(row => row.kind === 'waiver' &&
      row.candidateSha === candidate.sha && row.scope.includes(id) && row.scope.includes(smoke.id) &&
      time(row.decidedAt) >= time(smoke.observedAt) && time(row.decidedAt) <= time(acceptance.decidedAt) &&
      row.recordRevision <= acceptance.recordRevision)
    if (!waiver) return true
    waived.push({ scenarioId: id, smokeId: smoke.id, recordedResult: smoke.result,
      persistence: smoke.persistence, decision: waiver })
    return false
  })
  return {
    humanSmoke: { missing, waived, status: missing.length || !acceptance ? 'blocked' : waived.length ? 'waived' : 'recorded' },
    stagingAcceptanceRecorded: Boolean(acceptance),
    productionGoRecorded: Boolean(production && acceptance && time(production.decidedAt) >= time(acceptance.decidedAt)),
    elapsedMs: time(record.updatedAt) - time(timing.candidateReadyAt),
    waitMs: elapsed(timing.intervals.filter(row => row.kind === 'wait')),
    executionMs: elapsed(timing.intervals.filter(row => row.kind === 'execution')),
  }
}

function checkUpdate(previous, next) {
  if (!previous) return requireFact(next.recordRevision === 1, 'Expected initial revision')
  requireFact(next.recordRevision === previous.recordRevision + 1 &&
    time(next.updatedAt) >= time(previous.updatedAt), 'Stale record revision')
  for (const key of ['candidate', 'createdAt', 'productionBaseline', 'verification']) {
    requireFact(isDeepStrictEqual(previous[key], next[key]), 'Frozen field: ' + key)
  }
  requireFact(previous.timing.candidateReadyAt === next.timing.candidateReadyAt, 'Candidate timing changed')
  if (previous.evidence.productionDeployment) {
    requireFact(isDeepStrictEqual(previous.evidence.productionDeployment, next.evidence.productionDeployment),
      'Production history changed')
  }
  for (const [before, after] of [[previous.decisions, next.decisions],
    ...['attempts', 'stagingObservations', 'humanSmoke'].map(key => [previous.evidence[key], next.evidence[key]]),
    ...['intervals', 'incidents'].map(key => [previous.timing[key], next.timing[key]])]) {
    requireFact(isDeepStrictEqual(before, after.slice(0, before.length)), 'History is append-only')
  }
  for (const decision of next.decisions.slice(previous.decisions.length)) {
    requireFact(decision.recordRevision === next.recordRevision, 'Decision requires review on current revision')
  }
}

// A private index leaves the operator's checkout and staging area untouched.
export function saveRecord(record, expectedHead, cwd = process.cwd()) {
  validateRecord(record)
  const ref = 'refs/heads/release-evidence'
  const path = 'manifests/' + record.releaseId + '.json'
  const dir = mkdtempSync(join(tmpdir(), 'a0-index-'))
  const git = (args, input) => execFileSync('git', args, { cwd, input, encoding: 'utf8',
    env: { ...process.env, GIT_INDEX_FILE: join(dir, 'index') } }).trim()
  try {
    requireFact(expectedHead === 'new' || /^[a-f0-9]{40}$/.test(expectedHead), 'Expected branch tip or new')
    const initial = expectedHead === 'new'
    const parent = initial ? [] : ['-p', expectedHead]
    git(['read-tree', initial ? '--empty' : expectedHead])
    const exists = git(['ls-files', '--', path])
    checkUpdate(exists ? JSON.parse(git(['show', expectedHead + ':' + path])) : null, record)
    const blob = git(['hash-object', '-w', '--stdin'], JSON.stringify(record, null, 2) + '\n')
    git(['update-index', '--add', '--cacheinfo', '100644', blob, path])
    const commit = git(['commit-tree', git(['write-tree']), ...parent, '-m', 'chore(release): Record candidate evidence'])
    git(['update-ref', ref, commit, initial ? '0'.repeat(40) : expectedHead])
    return commit
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, head] = process.argv.slice(2)
  const record = JSON.parse(readFileSync(file))
  console.log(head ? saveRecord(record, head) : JSON.stringify(reviewRecord(record), null, 2))
}
