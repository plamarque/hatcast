import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const shaPattern = /^[a-f0-9]{40}$/
const digestPattern = /^sha256:[a-f0-9]{64}$/
const generationPattern = /^[1-9][0-9]*$/

export function publishedImage(checkoutSha, triggerSha, pushLog) {
  const matches = [...pushLog.matchAll(/^([a-f0-9]{40}): digest: (sha256:[a-f0-9]{64}) size: [0-9]+\r?$/gm)]
  if (!shaPattern.test(checkoutSha) || checkoutSha !== triggerSha ||
      matches.length !== 1 || matches[0][1] !== checkoutSha) return null
  return { sha: checkoutSha, digest: matches[0][2], source: 'docker-push-sha-tag' }
}

const imageManifestTypes = [
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
]
const imageIndexTypes = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
]
const maxManifestBytes = 64 * 1024

export function resolveRuntimeManifest(publishedDigest, bytes) {
  if (!bytes?.length || bytes.length > maxManifestBytes ||
      'sha256:' + createHash('sha256').update(bytes).digest('hex') !== publishedDigest) return null

  try {
    const manifest = JSON.parse(bytes.toString('utf8'))
    if (manifest.schemaVersion !== 2) return null
    if (imageManifestTypes.includes(manifest.mediaType)) return publishedDigest
    if (!imageIndexTypes.includes(manifest.mediaType) || !Array.isArray(manifest.manifests)) return null
    const runtime = manifest.manifests.filter(entry =>
      entry.platform?.os === 'linux' && entry.platform?.architecture === 'amd64')
    if (runtime.length !== 1 || !imageManifestTypes.includes(runtime[0].mediaType) ||
        !digestPattern.test(runtime[0].digest)) return null
    return runtime[0].digest
  } catch {
    return null
  }
}

async function readPublishedManifest(imageTag, publishedDigest, token) {
  const match = /^([a-z0-9-]+-docker\.pkg\.dev)\/([a-z0-9/._-]+):[a-f0-9]{40}$/.exec(imageTag)
  if (!match || !token) throw new Error('Artifact Registry evidence configuration unavailable')
  const response = await fetch(`https://${match[1]}/v2/${match[2]}/manifests/${publishedDigest}`, {
    headers: {
      authorization: 'Basic ' + Buffer.from('oauth2accesstoken:' + token).toString('base64'),
      accept: [...imageIndexTypes, ...imageManifestTypes].join(', '),
    },
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok || !response.body) throw new Error('Published manifest unavailable')
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > maxManifestBytes) throw new Error('Published manifest exceeds evidence size limit')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size)
}

function directServiceUrl(value) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && url.hostname.endsWith('.run.app') &&
        url.href === url.origin + '/') return url.origin
  } catch {
    // Invalid URLs cannot be attributed to the service.
  }
  return null
}

function serviceState(service) {
  return {
    name: service.name ?? null,
    uid: service.uid ?? null,
    generation: service.generation ?? null,
    observedGeneration: service.observedGeneration ?? null,
    // The protobuf JSON response may omit a false boolean.
    reconciling: service.reconciling ?? false,
    ready: service.terminalCondition?.state === 'CONDITION_SUCCEEDED',
    traffic: (service.trafficStatuses ?? []).map(({ revision, percent, tag }) => ({
      revision: revision ?? null, percent: percent ?? 0, tag: tag ?? null,
    })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  }
}

export async function observe({ project, region, service, baseUrl, sha, digest, get }) {
  const result = { sha, expectedDigest: digest, status: 'unverified', reasons: [] }
  const name = `projects/${project}/locations/${region}/services/${service}`
  if (![project, region, service].every(value => typeof value === 'string' && /^[a-z0-9-]+$/.test(value))) {
    return { ...result, reasons: ['missing-service-configuration'] }
  }
  const serviceUrl = `https://run.googleapis.com/v2/${name}`
  const first = await get(serviceUrl)
  result.service = serviceState(first)
  const state = result.service
  if (state.uid && generationPattern.test(state.generation)) {
    result.generationId = `cloud-run:${state.uid}:${state.generation}`
  }
  // The API can return the canonical project number for a request using a project ID.
  const canonicalName = /^projects\/[^/]+\/(locations\/.+)$/.exec(state.name)
  if (canonicalName?.[1] !== `locations/${region}/services/${service}` || !result.generationId || typeof state.generation !== 'string' ||
      state.generation !== state.observedGeneration || state.reconciling !== false || !state.ready) {
    result.reasons.push('service-not-reconciled')
  }
  const origin = directServiceUrl(baseUrl)
  result.urlAttributed = Boolean(origin && !first.defaultUriDisabled &&
    [first.uri, ...(first.urls ?? [])].some(value => directServiceUrl(value) === origin) &&
    !(first.trafficStatuses ?? []).some(target => target.tag && directServiceUrl(target.uri) === origin))
  if (!result.urlAttributed) result.reasons.push('url-not-attributed')

  const serving = state.traffic.filter(target => target.percent !== 0)
  const revision = serving[0]?.revision
  if (serving.length !== 1 || serving[0].percent !== 100 || !/^[a-z0-9-]+$/.test(revision ?? '') ||
      !revision.startsWith(service + '-')) {
    result.reasons.push('ambiguous-serving-revision')
    return result
  }

  // The Knative v1 revision status exposes the resolved digest for tag-based deploys.
  const revisionUrl = `https://${region}-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/${project}/revisions/${revision}`
  const served = await get(revisionUrl).catch(() => null)
  if (!served) {
    result.reasons.push('revision-read-unavailable')
    return result
  }
  const resolvedDigest = served.status?.imageDigest?.split('@').at(-1)
  result.revision = { name: revision, uid: served.metadata?.uid ?? null,
    digest: digestPattern.test(resolvedDigest) ? resolvedDigest : null }
  if (served.metadata?.name !== revision || served.metadata?.labels?.['serving.knative.dev/service'] !== service ||
      !result.revision.uid || served.spec?.containers?.length !== 1 || !result.revision.digest) {
    result.reasons.push('revision-identity-unverified')
  }
  if (!shaPattern.test(sha) || !digestPattern.test(digest)) {
    result.reasons.push('candidate-build-evidence-missing')
  } else if (digest !== result.revision.digest) {
    result.reasons.push('published-digest-mismatch')
  }
  const last = await get(serviceUrl).catch(() => null)
  if (!last) result.reasons.push('service-confirmation-unavailable')
  else if (JSON.stringify(state) !== JSON.stringify(serviceState(last)) ||
      first.uri !== last.uri || first.defaultUriDisabled !== last.defaultUriDisabled ||
      JSON.stringify(first.urls) !== JSON.stringify(last.urls)) {
    result.reasons.push('service-changed-during-observation')
  }
  if (!result.reasons.length) {
    result.status = 'matched'
    result.fingerprint = createHash('sha256')
      .update(JSON.stringify([sha, state, result.revision, origin])).digest('hex')
  }
  return result
}

export function continuity(baseline, before, after) {
  if (!baseline || !before?.fingerprint || !after?.fingerprint) return 'unverified'
  return baseline === before.fingerprint && baseline === after.fingerprint ? 'matched' : 'changed'
}

class ObservationError extends Error {}

async function main() {
  const [phase, output] = process.argv.slice(2)
  const env = process.env
  mkdirSync(dirname(output), { recursive: true })
  const record = {
    evidenceVersion: 1, phase, runId: env.GITHUB_RUN_ID, attempt: Number(env.GITHUB_RUN_ATTEMPT),
    startedAt: new Date().toISOString(),
    ...(phase === 'publish' ? {} : { observationId: `cloud-run-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}-${phase}` }),
  }
  let outputs = ''
  if (phase === 'publish') {
    try {
      const checkout = execFileSync('git', ['rev-parse', 'HEAD'], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      if (env.A0_PUBLISHED_DIGEST) {
        record.image = checkout === env.GITHUB_SHA && shaPattern.test(checkout) && digestPattern.test(env.A0_PUBLISHED_DIGEST)
          ? { sha: checkout, digest: env.A0_PUBLISHED_DIGEST, source: 'docker-push-sha-tag' } : null
      } else {
        record.image = env.A0_SHA_PUSH_SUCCEEDED === 'true'
          ? publishedImage(checkout, env.GITHUB_SHA, readFileSync(join(env.RUNNER_TEMP, 'a0-docker-push.log'), 'utf8')) : null
      }
    } catch {
      record.image = null
    }
    record.status = 'unverified'
    if (record.image) {
      try {
        const bytes = await readPublishedManifest(env.IMAGE_TAG, record.image.digest, env.A0_CLOUD_RUN_TOKEN)
        const runtimeDigest = resolveRuntimeManifest(record.image.digest, bytes)
        if (!runtimeDigest) throw new Error('Runtime manifest is ambiguous or invalid')
        record.image.runtimeDigest = runtimeDigest
        // Preserve the exact bytes for an independent digest check in the preflight.
        record.image.registryManifestBase64 = bytes.toString('base64')
        record.status = 'matched'
        outputs = `runtime_digest=${runtimeDigest}\nattempt=${record.attempt}\n`
      } catch {
        record.reasons = ['registry-runtime-manifest-unverified']
      }
    } else {
      record.reasons = [env.A0_SHA_PUSH_SUCCEEDED === 'true' ? 'push-digest-unavailable' : 'sha-tag-push-unconfirmed']
    }
  } else {
    record.sha = shaPattern.test(env.GITHUB_SHA) ? env.GITHUB_SHA : null
    record.expectedDigest = digestPattern.test(env.A0_RUNTIME_DIGEST) ? env.A0_RUNTIME_DIGEST : null
    const token = env.A0_CLOUD_RUN_TOKEN
    try {
      if (!token) throw new ObservationError('cloud-run-token-unavailable')
      Object.assign(record, await observe({
        project: env.A0_PROJECT, region: env.A0_REGION, service: env.A0_SERVICE,
        baseUrl: env.BASE_URL, sha: record.sha, digest: record.expectedDigest,
        get: async url => {
          const response = await fetch(url, {
            headers: { authorization: `Bearer ${token}` },
            redirect: 'error', signal: AbortSignal.timeout(10000),
          })
          if (response.status === 401 || response.status === 403) {
            throw new ObservationError('cloud-run-read-denied')
          }
          if (!response.ok) throw new ObservationError('cloud-run-read-unavailable')
          return response.json()
        },
      }))
    } catch (error) {
      const reason = error instanceof ObservationError ? error.message
        : error.name === 'TimeoutError' ? 'cloud-run-read-timeout' : 'cloud-run-read-unavailable'
      Object.assign(record, { status: 'unverified', reasons: [reason] })
    }
    if (phase === 'deployed' && record.fingerprint) outputs = `fingerprint=${record.fingerprint}\n`
    if (phase === 'before-e1' || phase === 'after-e1') {
      record.deploymentAttempt = /^[1-9][0-9]*$/.test(env.A0_DEPLOYMENT_ATTEMPT)
        ? env.A0_DEPLOYMENT_ATTEMPT : null
      record.deploymentArtifact = record.deploymentAttempt
        ? `a0-staging-deploy-${record.runId}-attempt-${record.deploymentAttempt}` : null
      record.deploymentObservationId = record.deploymentAttempt
        ? `cloud-run-${record.runId}-${record.deploymentAttempt}-deployed` : null
    }
    if (phase === 'after-e1') {
      const beforePath = join(dirname(output), 'cloud-run-before.json')
      let before
      try {
        before = JSON.parse(readFileSync(beforePath, 'utf8'))
      } catch {
        // A missing before observation leaves continuity unverified.
      }
      if (before?.runId !== record.runId || before?.attempt !== record.attempt ||
          before?.phase !== 'before-e1' || !(before?.completedAt <= record.startedAt)) before = undefined
      record.beforeObservationId = before?.observationId ?? null
      const baseline = record.deploymentArtifact ? env.A0_DEPLOYED_FINGERPRINT : null
      record.continuity = continuity(baseline, before, record)
      if (!baseline) record.continuityReason = 'deployment-baseline-missing'
      else if (!before?.fingerprint) record.continuityReason = 'before-observation-unverified'
      else if (!record.fingerprint) record.continuityReason = 'after-observation-unverified'
      else if (record.continuity === 'changed') record.continuityReason = 'occupancy-fingerprint-changed'
    }
  }
  record.completedAt = new Date().toISOString()
  writeFileSync(output, JSON.stringify(record, null, 2) + '\n')
  if (outputs) appendFileSync(env.GITHUB_OUTPUT, outputs)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
