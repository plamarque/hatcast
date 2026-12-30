import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [gate, evidenceDir] = process.argv.slice(2)
const t1 = gate === 't1'
const gates = {
  t1: {
    workflow: '.github/workflows/e2e-smoke.yml',
    reports: ['multiseason', 'playwright', 'reminders'],
  },
  e1: {
    workflow: '.github/workflows/e1-preprod-gate.yml',
    reports: ['playwright'],
  },
}

const { workflow, reports } = gates[gate]
const env = process.env
const tmp = env.RUNNER_TEMP

function command(program, args) {
  try {
    return execFileSync(program, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch {
    return null
  }
}

function fileDigest(path) {
  if (!existsSync(path)) return null
  return 'sha256:' + createHash('sha256').update(readFileSync(path)).digest('hex')
}

function installedVersion(name) {
  const path = join('node_modules', name, 'package.json')
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).version : null
}

const checks = JSON.parse(readFileSync(join(evidenceDir, 'attempt.json'), 'utf8')).checks
const workflowFiles = [workflow]
if (env.GITHUB_WORKFLOW_REF?.includes('/.github/workflows/deploy-v2-cloud-run.yml@')) {
  workflowFiles.push('.github/workflows/deploy-v2-cloud-run.yml')
}
const dependencyFiles = [
  'package.json',
  'package-lock.json',
  'apps/web/package.json',
  'apps/web/playwright.config.ts',
  'scripts/v2/release-recheck.mjs',
  ...(t1 ? [
    'apps/web/playwright.local-multiseason.config.ts',
    'services/api/build.gradle.kts',
    'services/api/settings.gradle.kts',
    'services/api/gradle.properties',
    'services/api/gradlew',
    'services/api/gradle/wrapper/gradle-wrapper.jar',
    'services/api/gradle/wrapper/gradle-wrapper.properties',
  ] : []),
]
const postgresImageId = t1 && env.A0_POSTGRES_CONTAINER_ID
  ? command('docker', ['inspect', '--format', '{{.Image}}', env.A0_POSTGRES_CONTAINER_ID])
  : null
const postgresRepoDigests = postgresImageId
  ? JSON.parse(command('docker', ['image', 'inspect', '--format', '{{json .RepoDigests}}', postgresImageId]) ?? 'null')
  : null

const inputs = {
  checkoutSha: command('git', ['rev-parse', 'HEAD']),
  callerWorkflowRef: env.GITHUB_WORKFLOW_REF ?? null,
  callerWorkflowSha: env.GITHUB_WORKFLOW_SHA ?? null,
  workflows: Object.fromEntries(workflowFiles.map(path => [path, fileDigest(path)])),
  files: Object.fromEntries(dependencyFiles.map(path => [path, fileDigest(path)])),
  toolchain: {
    runnerOs: env.RUNNER_OS ?? null,
    runnerArch: env.RUNNER_ARCH ?? null,
    runnerImageOs: env.ImageOS ?? null,
    runnerImageVersion: env.ImageVersion ?? null,
    node: checks.node.outcome === 'success' ? process.version : null,
    npm: checks.node.outcome === 'success' ? command('npm', ['--version']) : null,
    java: t1 && checks.java.outcome === 'success'
      ? command('java', ['--version'])?.split('\n')[0] ?? null
      : null,
    playwright: installedVersion('playwright'),
    ...(t1 && { gradle: readFileSync('services/api/gradle/wrapper/gradle-wrapper.properties', 'utf8')
      .match(/gradle-([0-9.]+)-(?:bin|all)\.zip/)?.[1] ?? null }),
    postgresImageId,
    postgresRepoDigests,
  },
  context: t1
    ? { environment: 'ci', fixtures: ['local-api', 'postgres-participant'] }
    : { environment: 'staging', fixtures: ['malice', 'reminder-organizer'], fixtureGeneration: null },
  // These entries need independent sources before a complete inputsDigest can be issued.
  unresolved: ['external-action-commit-shas', ...(t1 ? [] : ['staging-fixture-generation'])],
}

function playwrightReport(name) {
  const path = join(tmp, 'a0-ci-raw', name + '.json')
  if (!existsSync(path)) {
    return { available: false, reason: checks[name]?.state === 'not-started'
      ? checks[name].reason
      : 'report-not-produced' }
  }
  let raw
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return { available: false, reason: 'report-unreadable' }
  }
  const tests = []
  function collect(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        tests.push({
          id: spec.id,
          file: spec.file,
          line: spec.line,
          column: spec.column,
          project: test.projectName,
          expectedStatus: test.expectedStatus,
          outcome: test.status,
          attempts: test.results.map(result => ({
            retry: result.retry,
            status: result.status,
            durationMs: result.duration,
          })),
        })
      }
    }
    for (const child of suite.suites ?? []) collect(child)
  }
  for (const suite of raw.suites ?? []) collect(suite)
  return {
    available: true,
    workers: raw.config?.workers ?? null,
    projects: (raw.config?.projects ?? []).map(project => ({
      name: project.name,
      retries: project.retries,
      repeatEach: project.repeatEach,
    })),
    globalErrorCount: raw.errors?.length ?? 0,
    tests,
  }
}

function chromiumInputs() {
  const path = 'node_modules/playwright-core/browsers.json'
  if (checks.chromium.outcome !== 'success' || !existsSync(path)) return []
  const { browsers } = JSON.parse(readFileSync(path, 'utf8'))
  return browsers
    .filter(browser => ['chromium', 'chromium-headless-shell'].includes(browser.name))
    .map(({ name, revision, browserVersion }) => ({ name, revision, browserVersion }))
}

function nodeSpecReport() {
  const path = join(tmp, 'a0-ci-raw', 'node-specs.tap')
  if (!existsSync(path)) return { available: false, reason: checks.node_specs.reason ?? 'report-not-produced' }
  // Top-level TAP ordinals are unique. Preserve nested cleanliness separately
  // because TAP scopes restart ordinal numbering inside each suite.
  const tap = readFileSync(path, 'utf8')
  const outcome = match => / # SKIP\b/i.test(match[0]) ? 'skipped' : / # TODO\b/i.test(match[0]) ? 'todo'
    : match[1] === 'ok' ? 'passed' : 'failed'
  const tests = Array.from(tap.matchAll(/^(ok|not ok) (\d+)(?: - [^\r\n]*)?$/gm), match => ({
    ordinal: Number(match[2]),
    outcome: outcome(match),
  }))
  const nestedNotClean = Array.from(tap.matchAll(/^[ \t]+(ok|not ok) (\d+)(?: - [^\r\n]*)?$/gm))
    .filter(match => outcome(match) !== 'passed').length
  return { available: tests.length > 0, tests, nestedNotClean }
}

const results = Object.fromEntries(reports.map(name => [name, playwrightReport(name)]))
const recheckPath = join(tmp, 'a0-ci-raw', 'recheck.json')
if (existsSync(recheckPath)) results.playwright.recheck = JSON.parse(readFileSync(recheckPath, 'utf8'))
if (t1) results.nodeSpecs = nodeSpecReport()
inputs.toolchain.chromium = chromiumInputs()

// The raw reporter can include staging URLs, assertion errors, stdout and attachments.
// Only the projected fields above leave the runner in the A0 artifact.
writeFileSync(join(evidenceDir, 'details.json'), JSON.stringify({ inputs, results }, null, 2) + '\n')
