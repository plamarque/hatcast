import { createHash } from 'node:crypto'

const parseTime = value => typeof value === 'string' ? Date.parse(value) : NaN
const sha256 = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex')

// A separately executed campaign is an operator-attributed observation. It is
// retained as such and never presented as a GitHub Actions workflow result.
export function reviewMigration(check, candidate, staging, proof) {
  const reasons = []
  if (!proof) return { verdict: 'blocked', reasons: ['separate-proof-required'] }
  const { metadata, results, before, after, structural, script } = proof
  if (!metadata || !results || !before || !after || !structural || !script) {
    return { verdict: 'blocked', reasons: ['migration-proof-incomplete'] }
  }
  const files = { results, before, after, structural, script }
  for (const [name, bytes] of Object.entries(files)) {
    if (!Buffer.isBuffer(bytes) || metadata.digests?.[name] !== sha256(bytes)) reasons.push('migration-file-mismatch:' + name)
  }
  let result, first, last
  try {
    result = JSON.parse(results)
    first = JSON.parse(before)
    last = JSON.parse(after)
  } catch {
    return { verdict: 'blocked', reasons: [...reasons, 'migration-json-invalid'] }
  }
  if (metadata.version !== 1 || metadata.checkId !== check.id || metadata.candidateSha !== candidate.sha ||
      result.sha !== candidate.sha || metadata.inputsDigest !== check.inputsDigest ||
      metadata.fixtureIds?.join('\0') !== check.fixtureIds.join('\0') ||
      !metadata.operator || !metadata.review || !metadata.source) reasons.push('migration-attribution-invalid')
  const observationValid = (row, phase) => row.phase === phase && row.status === 'matched' &&
    row.sha === candidate.sha && row.urlAttributed === true && row.service?.ready === true &&
    row.service.reconciling === false && row.service.generation === row.service.observedGeneration &&
    row.service.traffic?.length === 1 && row.service.traffic[0].percent === 100 &&
    row.service.traffic[0].revision === row.revision?.name && row.revision?.digest === row.expectedDigest &&
    row.generationId === `cloud-run:${row.service.uid}:${row.service.generation}`
  if (staging?.status !== 'matched' || !observationValid(first, 'before-t3') ||
      !observationValid(last, 'after-t3') || first.fingerprint !== last.fingerprint ||
      first.generationId !== last.generationId || first.service?.name !== last.service?.name ||
      first.revision?.uid !== last.revision?.uid || first.runId !== last.runId || first.attempt !== last.attempt ||
      first.generationId !== `cloud-run:${first.service?.uid}:${first.service?.generation}` ||
      !/^[a-f0-9]{64}$/.test(first.fingerprint ?? '') || last.generationId !== staging.generationId ||
      last.revision.digest !== staging.digest || last.revision.name !== staging.revision ||
      !(parseTime(first.completedAt) <= parseTime(metadata.windowStart) &&
        parseTime(metadata.windowStart) <= parseTime(metadata.windowEnd) &&
        parseTime(metadata.windowEnd) <= parseTime(last.startedAt) &&
        parseTime(last.completedAt) <= parseTime(staging.observedAt))) reasons.push('migration-staging-unverified')
  const expected = check.selection.flatMap(row => row.assertionIds.map(id => JSON.stringify([row.suite, row.project, id])))
  const mappings = metadata.mapping ?? []
  const covered = mappings.map(row => JSON.stringify([row.suite, row.project, row.assertionId]))
  if (new Set(expected).size !== expected.length || new Set(covered).size !== covered.length || new Set(mappings.map(row => row.caseId)).size !== mappings.length ||
      expected.length !== covered.length || expected.some(id => !covered.includes(id)) ||
      mappings.some(row => result.paths?.filter(path => path.id === row.caseId && path.result === 'pass').length !== 1)) {
    reasons.push('migration-coverage-unverified')
  }
  if (result.paths?.some(row => row.result !== 'pass') || !structural.toString('utf8').includes('E1 migration assert: PASSED')) {
    reasons.push('migration-result-not-clean')
  }
  return { verdict: reasons.length ? 'blocked' : 'recorded', reasons, source: 'operator-attributed',
    operator: metadata.operator, review: metadata.review, sourceReference: metadata.source,
    files: metadata.digests, cases: mappings, limitations: 'Operator-attributed separate campaign. The execution interval and structural output are recorded observations, not independently authenticated CI evidence.' }
}
