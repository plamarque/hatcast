import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { reviewMigration } from './a0-migration.mjs'

const digest = value => 'sha256:' + createHash('sha256').update(value).digest('hex')
const bytes = value => Buffer.from(JSON.stringify(value))

function fixture() {
  const sha = 'a'.repeat(40)
  const image = 'sha256:' + 'b'.repeat(64)
  const check = { id: 'migration', inputsDigest: image, fixtureIds: ['malice'], selection: [
    { suite: 'migration', project: 'member', assertionIds: ['one', 'two'] },
  ] }
  const sample = phase => ({ phase, status: 'matched', sha, urlAttributed: true, expectedDigest: image,
    service: { name: 'projects/p/locations/r/services/s', uid: 'uid', generation: '7', observedGeneration: '7', reconciling: false, ready: true,
      traffic: [{ percent: 100, revision: 'r' }] },
    generationId: 'cloud-run:uid:7', revision: { name: 'r', uid: 'revision-uid', digest: image }, fingerprint: 'f'.repeat(64), runId: '42', attempt: 1,
    completedAt: '2026-01-01T10:00:00Z', startedAt: '2026-01-01T10:20:00Z' })
  const proof = { results: bytes({ sha, paths: [{ id: 'case-1', result: 'pass' }, { id: 'case-2', result: 'pass' }] }),
    before: bytes(sample('before-t3')), after: bytes(sample('after-t3')),
    structural: Buffer.from('E1 migration assert: PASSED'), script: Buffer.from('campaign') }
  const metadata = { version: 1, checkId: 'migration', candidateSha: sha, inputsDigest: image, fixtureIds: ['malice'],
    operator: 'operator', review: 'review', source: 'local campaign', windowStart: '2026-01-01T10:05:00Z',
    windowEnd: '2026-01-01T10:10:00Z', mapping: [
      { suite: 'migration', project: 'member', assertionId: 'one', caseId: 'case-1' },
      { suite: 'migration', project: 'member', assertionId: 'two', caseId: 'case-2' },
    ], digests: Object.fromEntries(Object.entries(proof).map(([name, value]) => [name, digest(value)])) }
  proof.metadata = metadata
  const staging = { status: 'matched', generationId: 'cloud-run:uid:7', digest: image, revision: 'r',
    observedAt: '2026-01-01T10:30:00Z' }
  return { check, candidate: { sha }, staging, proof }
}

test('requires complete candidate-bound separate evidence and retains its origin', () => {
  const { check, candidate, staging, proof } = fixture()
  const run = () => reviewMigration(check, candidate, staging, proof)
  assert.equal(run().verdict, 'recorded')
  assert.equal(run().source, 'operator-attributed')
  proof.results = Buffer.from('{}')
  assert.equal(run().verdict, 'blocked')
})

test('refuses missing cases, altered candidates and changed staging', () => {
  const { check, candidate, staging, proof } = fixture()
  proof.metadata.mapping.pop()
  assert(reviewMigration(check, candidate, staging, proof).reasons.includes('migration-coverage-unverified'))
  proof.metadata.mapping.push({ suite: 'migration', project: 'member', assertionId: 'two', caseId: 'case-2' })
  candidate.sha = 'c'.repeat(40)
  assert(reviewMigration(check, candidate, staging, proof).reasons.includes('migration-attribution-invalid'))
  candidate.sha = proof.metadata.candidateSha
  staging.generationId = 'changed'
  assert(reviewMigration(check, candidate, staging, proof).reasons.includes('migration-staging-unverified'))
})
