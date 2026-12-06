import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { continuity, observe, publishedImage, resolveRuntimeManifest } from './collect-cloud-run-evidence.mjs'

const sha = 'a'.repeat(40)
const digest = 'sha256:' + 'b'.repeat(64)
const project = 'example-project'
const region = 'europe-west9'
const service = 'hatcast-v2-staging'
const revision = service + '-00001-abc'
const baseUrl = 'https://staging-example.run.app'
const generation = '9007199254740993'
const stable = {
  name: `projects/123/locations/${region}/services/${service}`,
  uid: 'service-uid',
  generation,
  observedGeneration: generation,
  terminalCondition: { state: 'CONDITION_SUCCEEDED' },
  uri: baseUrl,
  trafficStatuses: [{ revision, percent: 100 }],
}
const served = {
  metadata: { name: revision, uid: 'revision-uid', labels: { 'serving.knative.dev/service': service } },
  spec: { containers: [{ env: [{ value: 'sample-secret' }] }] },
  status: { imageDigest: 'some/image@' + digest },
}

async function sample({ first = stable, last = first, ...overrides } = {}) {
  const values = [first, served, last]
  return observe({
    project, region, service, baseUrl, sha, digest,
    get: async () => values.shift(),
    ...overrides,
  })
}

test('the SHA-tag push must identify exactly one manifest for the checked-out SHA', () => {
  const log = `${sha}: digest: ${digest} size: 123\n`
  assert.equal(publishedImage(sha, sha, log).digest, digest)
  assert.equal(publishedImage(sha, sha, log + log), null)
  assert.equal(publishedImage(sha, 'c'.repeat(40), log), null)
  assert.equal(publishedImage(sha, sha, log.replace(sha, 'latest')), null)
})

test('continuity uses service UID and exact decimal generation even with the same revision', async () => {
  const first = await sample()
  assert.equal(first.status, 'matched')
  assert.equal(first.generationId, 'cloud-run:service-uid:' + generation)
  assert(!JSON.stringify(first).includes('sample-secret'))
  assert(!JSON.stringify(first).includes(baseUrl))
  assert.equal(continuity(first.fingerprint, first, await sample()), 'matched')

  const updated = { ...stable, generation: '9007199254740995', observedGeneration: '9007199254740995' }
  assert.equal(continuity(first.fingerprint, first, await sample({ first: updated })), 'changed')
  assert.equal(continuity(first.fingerprint, first, await sample({ first: { ...stable, uid: 'new-uid' } })), 'changed')
  assert.equal(continuity(null, first, first), 'unverified')
})

test('ambiguous and mismatched observations have no continuity fingerprint', async () => {
  const split = [{ revision, percent: 90 }, { revision: service + '-2', percent: 10 }]
  const tagged = [{ revision, percent: 100, tag: 'tag', uri: baseUrl }]
  const cases = [
    [{ last: { ...stable, uid: 'new-uid' } }, 'service-changed-during-observation'],
    [{ digest: 'sha256:' + 'c'.repeat(64) }, 'published-digest-mismatch'],
    [{ digest: '' }, 'candidate-build-evidence-missing'],
    [{ first: { ...stable, reconciling: true } }, 'service-not-reconciled'],
    [{ first: { ...stable, observedGeneration: '1' } }, 'service-not-reconciled'],
    [{ first: { ...stable, trafficStatuses: split } }, 'ambiguous-serving-revision'],
    [{ first: { ...stable, trafficStatuses: tagged } }, 'url-not-attributed'],
    [{ baseUrl: 'https://proxy.example.org' }, 'url-not-attributed'],
  ]
  for (const [options, reason] of cases) {
    const record = await sample(options)
    assert.equal(record.status, 'unverified')
    assert(record.reasons.includes(reason))
    assert.equal(record.fingerprint, undefined)
  }
})

test('resolves an immutable OCI index to exactly one Linux amd64 image manifest', () => {
  const child = { mediaType: 'application/vnd.oci.image.manifest.v1+json',
    digest, platform: { os: 'linux', architecture: 'amd64' } }
  const attestation = { ...child, platform: { os: 'unknown', architecture: 'unknown' } }
  const index = { schemaVersion: 2, mediaType: 'application/vnd.oci.image.index.v1+json',
    manifests: [child, attestation] }
  const pack = object => {
    const bytes = Buffer.from(JSON.stringify(object))
    return [ 'sha256:' + createHash('sha256').update(bytes).digest('hex'), bytes ]
  }
  assert.equal(resolveRuntimeManifest(...pack(index)), digest)
  assert.equal(resolveRuntimeManifest(...pack({ ...index, manifests: [child, child] })), null)
  assert.equal(resolveRuntimeManifest(...pack({ ...index, manifests: [attestation] })), null)
  assert.equal(resolveRuntimeManifest(digest, pack(index)[1]), null)
  const direct = pack({ schemaVersion: 2, mediaType: child.mediaType })
  assert.equal(resolveRuntimeManifest(...direct), direct[0])
})
