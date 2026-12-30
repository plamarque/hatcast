import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { catalog, catalogPath, validateCatalog } from './release-journeys.mjs'
import { selection } from './release-selection.mjs'
import { dependencies } from './release-graph.mjs'
import { assess } from './release-impact.mjs'
import { confirmedRetries, scenarios } from './release-recheck.mjs'

const workflow = 'deploy-v2-cloud-run.yml'
const background = 'release-light-background.yml'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const gh = (...args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }))

// Release tooling changes have their own checks. Unknown application changes
// still force a complete suite.
const tooling = new Set([
  '.github/workflows/' + workflow, '.github/workflows/' + background, '.github/workflows/e2e-smoke.yml',
  '.github/workflows/e1-preprod-gate.yml', 'apps/web/e2e/e1/sanity.mobile.spec.ts',
  'scripts/v2/release-push.mjs', 'scripts/v2/release-push.test.mjs',
  'scripts/v2/release-map.mjs', 'scripts/v2/release-map.html',
  'scripts/v2/release-journeys.mjs', 'scripts/v2/release-journeys.test.mjs',
  'scripts/v2/story-checks.py', 'scripts/v2/story-coverage.mjs',
  'scripts/v2/release-selection.mjs', 'scripts/v2/release-usage.mjs',
  'scripts/v2/release-preview.mjs', 'scripts/v2/release-preview.test.mjs',
  'scripts/v2/release-recheck.mjs', 'scripts/v2/release-recheck.test.mjs',
  'scripts/v2/collect-ci-evidence.mjs', 'scripts/v2/a0-preflight.mjs',
  'scripts/v2/collect-cloud-run-evidence.mjs',
  'scripts/release_version.sh', 'scripts/deploy_prod.sh',
  'scripts/v2/release-staging.sh', 'scripts/v2/lib/release-publication.sh',
  'scripts/v2/promote-tag-to-prod.sh', 'scripts/v2/release-light.mjs',
  'scripts/v2/release-graph.mjs', 'scripts/v2/release-tests.mjs', 'scripts/v2/release-impact.mjs', 'scripts/v2/release-light.test.mjs', 'scripts/v2/release-a1.test.mjs',
  'scripts/v2/a0-observation-workflow.test.mjs', 'scripts/v2/a0-review-automatic.mjs',
  'scripts/v2/a0-review-automatic.test.mjs', 'ARCH.md', 'PLAN.md', 'AGENTS.md',
  '_bmad-output/implementation-artifacts/release-a0-manifest/README.md',
  'docs/v2/technical/DEPLOYMENT_WORKFLOW.md',
])

export function adventLabelOnly(path, diff) {
  const id = {
    'apps/web/e2e/advent-member.spec.ts': 'E1-ADV-001',
    'apps/web/e2e/advent-answer.spec.ts': 'E1-ADV-002',
  }[path]
  if (!id) return false
  const lines = diff.split('\n').filter(line => /^[+-]/.test(line) && !/^(?:--- |\+\+\+ )/.test(line))
  if (lines.length !== 2 || !lines[0].startsWith("-test('")) return false
  return lines[1] === lines[0].replace("-test('", "+test('" + id + ' — ')
}

export function verifyScope(base, candidate, version, { push = false } = {}) {
  execFileSync('git', ['merge-base', '--is-ancestor', base, candidate])
  const paths = git('diff', '--no-renames', '--name-only', base, candidate).split('\n').filter(Boolean)
  const metadata = new Set(['CHANGELOG.md', 'CHANGELOG_FR.md', 'apps/web/public/changelog.json',
    'apps/web/public/version.txt', 'scripts/v2/changelog-entries/v' + version + '-cutover.json'])
  const changes = []
  const releaseChecks = []
  for (const path of paths) {
    if (tooling.has(path) && /^(?:scripts\/|\.github\/)/.test(path)) releaseChecks.push(path)
    if (/^\.agents\/skills\/hatcast-v2-release\/(?:references\/)?[\w-]+\.md$/.test(path)) continue
    if (path === catalogPath) {
      releaseChecks.push(path)
      continue
    }
    if (path === '_bmad/custom/story-branch-workflow.md') continue
    if (metadata.has(path) || tooling.has(path) || /^(?:_bmad-output\/|docs\/|(?:SPEC|DOMAIN|ISSUES)\.md$)/.test(path)) continue
    if (['package.json', 'apps/web/package.json'].includes(path)) {
      const before = JSON.parse(git('show', base + ':' + path))
      const after = JSON.parse(git('show', candidate + ':' + path))
      if (after.version === version && JSON.stringify({ ...before, version }) === JSON.stringify(after)) continue
    }
    const diff = git('diff', '--no-ext-diff', '--unified=0', base, candidate, '--', path)
    if (!adventLabelOnly(path, diff)) changes.push({ path, diff })
  }
  const files = new Set(git('ls-tree', '-r', '--name-only', candidate).split('\n'))
  const exists = file => files.has(file)
  const entries = exists(catalogPath) ? validateCatalog(catalog(candidate), exists) : {}
  if (push && !changes.length) {
    return { profile: 'tooling', paths, releaseChecks, tests: [], webTests: [], apiTests: [],
      reasons: ['Aucun changement applicatif dans ce push'] }
  }
  const plan = assess(changes, dependencies(candidate), exists, entries)
  if (releaseChecks.length) plan.reasons.push('Contrôles du mécanisme de release ← ' + releaseChecks.join(', '))
  return { paths, releaseChecks, registered: entries, ...plan }
}

export function verifyProduction() {
  const [version, channel, build] = execFileSync('curl', ['-fsS', '--max-time', '15',
    'https://hatcast.app/version.txt'], { encoding: 'utf8' }).split(/\r?\n/)
  if (!/^\d+\.\d+\.\d+$/.test(version) || !channel.startsWith('Production build') ||
      !/^Git: [a-f0-9]{7,40}$/.test(build)) throw new Error('Version de production non vérifiable')
  const tag = 'refs/tags/v' + version
  const sha = git('rev-parse', '--verify', tag + '^{commit}')
  const remote = git('ls-remote', 'origin', tag + '^{}')
  const source = git('show', sha + ':apps/web/public/version.txt').split('\n')[2]
  if (remote !== sha + '\t' + tag + '^{}' || source !== build) {
    throw new Error('La production servie diffère du tag distant')
  }
  return sha
}

export function reviewRuns(candidate, runs, jobs) {
  const match = run => run.head_sha === candidate && run.head_branch === 'staging-v2' && run.event === 'push'
  const staging = runs.filter(run => match(run) && run.path === '.github/workflows/' + workflow)
  const advent = runs.filter(run => match(run) && run.path === '.github/workflows/' + background)
  if (staging.length !== 1 || staging[0].conclusion !== 'success' || staging[0].status !== 'completed' ||
      staging[0].run_attempt !== 1 || !['selected-tests', 'deploy', 'e1-preprod-gate / e1-preprod-gate'].every(name =>
        jobs.some(job => job.name === name && job.conclusion === 'success'))) {
    throw new Error('Déploiement et recette ciblée du candidat à vérifier')
  }
  if (advent.length !== 1 || advent[0].run_attempt !== 1 ||
      !['queued', 'in_progress', 'completed'].includes(advent[0].status) ||
      (advent[0].status === 'completed' && advent[0].conclusion !== 'success')) {
    throw new Error('Contrôle Avent indépendant absent ou en échec. Examiner le résultat avant promotion.')
  }
  return { staging: staging[0].html_url, readyAt: jobs.find(job => job.name === 'e1-preprod-gate / e1-preprod-gate').completed_at,
    background: advent[0].html_url, status: advent[0].status, completedAt: advent[0].status === 'completed' ? advent[0].updated_at : null }
}

export function reusableAdvent(candidate, runs, jobs) {
  const [run] = runs
  const required = ['api-and-web', 'browser', 'postgres', 'member-shell']
  return runs.length === 1 && run.head_sha === candidate && run.head_branch === 'staging-v2' &&
    run.path === '.github/workflows/' + workflow && run.event === 'push' && run.status === 'completed' &&
    run.conclusion === 'success' && run.run_attempt === 1 &&
    required.every(name => {
      const matches = jobs.filter(job => job.name === 'advent-regression / ' + name)
      return matches.length === 1 && matches[0].head_sha === candidate &&
        matches[0].run_id === run.id && matches[0].status === 'completed' && matches[0].conclusion === 'success'
    })
}

function reuseAdvent(candidate) {
  const runs = gh('api', 'repos/{owner}/{repo}/actions/workflows/' + workflow +
    '/runs?head_sha=' + candidate + '&event=push&branch=staging-v2&per_page=100').workflow_runs
  if (runs.length !== 1) return false
  const jobs = gh('api', 'repos/{owner}/{repo}/actions/runs/' + runs[0].id + '/jobs?per_page=100').jobs
  if (!reusableAdvent(candidate, runs, jobs)) return false
  console.log('Campagne Avent déjà vérifiée : ' + runs[0].html_url)
  return true
}

function review(candidate) {
  const runs = gh('api', 'repos/{owner}/{repo}/actions/runs?head_sha=' + candidate + '&per_page=100').workflow_runs
  const staging = runs.find(run => run.path === '.github/workflows/' + workflow && run.event === 'push' &&
    run.head_branch === 'staging-v2' && run.head_sha === candidate)
  if (!staging) throw new Error('Préproduction introuvable')
  const jobs = gh('api', 'repos/{owner}/{repo}/actions/runs/' + staging.id + '/jobs').jobs
  console.log(JSON.stringify(reviewRuns(candidate, runs, jobs), null, 2))
}

export function checkEvidence(before, after, sha, stats) {
  if (before.sha !== sha || after.sha !== sha || before.status !== 'matched' ||
      after.status !== 'matched' || after.continuity !== 'matched') {
    throw new Error('Révision de préproduction non confirmée pour le candidat')
  }
  if (stats.unexpected !== 0 || stats.skipped !== 0 || !Number.isInteger(stats.expected) ||
      !Number.isInteger(stats.flaky) || stats.expected + stats.flaky < 1) {
    throw new Error('Test ciblé manquant ou en échec')
  }
  return stats.flaky > 0
}

export function verifySelection(suites, tests) {
  const executed = []
  function visit(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        if (['expected', 'flaky'].includes(test.status)) executed.push(spec.title)
      }
    }
    for (const nested of suite.suites ?? []) visit(nested)
  }
  for (const suite of suites) visit(suite)
  const matches = id => executed.filter(title => title.startsWith(id + ' ') || title.startsWith(id + '–'))
  if (!tests.length || tests.some(id => matches(id).length !== 1)) {
    throw new Error('Résultats absents ou ambigus pour les tests approuvés')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [operation, candidate, version] = process.argv.slice(2)
  if (operation === 'evidence') {
    const [before, after] = ['before', 'after'].map(phase =>
      JSON.parse(readFileSync(process.env.RUNNER_TEMP + '/a0-ci-evidence/cloud-run-' + phase + '.json')))
    const report = JSON.parse(readFileSync(process.env.RUNNER_TEMP + '/a0-ci-raw/playwright.json'))
    verifySelection(report.suites, process.env.HATCAST_TARGETED_TESTS.split('|'))
    if (checkEvidence(before, after, process.env.GITHUB_SHA, report.stats)) {
      if (process.env.HATCAST_MANDATE === 'true') {
        const proof = JSON.parse(readFileSync(process.env.RUNNER_TEMP + '/a0-ci-raw/recheck.json'))
        const confirmed = confirmedRetries({ tests: scenarios(report) }, proof, process.env.GITHUB_SHA)
        if (confirmed.length !== report.stats.flaky) {
          throw new Error('Vérification indépendante incomplète')
        }
        console.log('Relances vérifiées : ' + confirmed.length)
      } else {
        console.log('::warning::Le contrôle ciblé a réussi après une relance. Vérifier les tentatives.')
      }
    }
  } else if (operation === 'advent-proof') {
    if (!/^[a-f0-9]{40}$/.test(candidate) || !reuseAdvent(candidate)) process.exitCode = 1
  } else {
    if (!['simulate', 'select', 'scope', 'review', 'ci'].includes(operation)) throw new Error('Opération inconnue')
    if (!/^[a-f0-9]{40}$/.test(candidate) || !/^\d+\.\d+\.\d+$/.test(version)) {
      throw new Error('SHA complet et version requis')
    }
    const base = verifyProduction()
    const trailer = key => git('log', '-1', '--format=%(trailers:key=' + key + ',valueonly)', candidate)
    const plan = operation === 'ci' && process.env.GITHUB_REF === 'refs/heads/staging-v2'
      ? selection(base, candidate, version, trailer('Hatcast-Integration'), verifyScope)
      : verifyScope(base, candidate, version)
    if (operation === 'simulate') {
      console.log(JSON.stringify({ base, candidate, ...plan }, null, 2))
    } else if (operation === 'select') {
      console.log(plan.profile + ' ' + base)
    } else {
      if (trailer('Hatcast-Base') !== base || trailer('Hatcast-Tests') !== plan.profile) {
        throw new Error('Le périmètre a changé. Préparer un nouveau candidat.')
      }
      console.log('Production : ' + base + '\nCandidat : ' + candidate)
      console.log('Fichiers à examiner :\n' + plan.paths.join('\n'))
      console.log('Justification des tests :\n' + plan.reasons.join('\n'))
      console.log('Tests proposés : ' + plan.description)
      if (plan.tests.length) console.log('Scénarios : ' + plan.tests.join(', '))
      if (operation === 'ci' && process.env.GITHUB_REF === 'refs/heads/staging-v2') {
        writeFileSync(process.env.RUNNER_TEMP + '/release-selection.json', JSON.stringify({ base, candidate, ...plan }, null, 2))
        console.log('Sélection : ' + plan.source)
      }
      if (operation === 'ci' && plan.profile === 'targeted') {
        appendFileSync(process.env.GITHUB_OUTPUT, 'release-checks=' + Boolean(plan.releaseChecks.length) + '\n')
        appendFileSync(process.env.GITHUB_OUTPUT, 'tests=' + plan.tests.join('|') + '\n')
        appendFileSync(process.env.GITHUB_OUTPUT, 'web-tests=' + plan.webTests.join(',') + '\n')
        appendFileSync(process.env.GITHUB_OUTPUT, 'api-tests=' + plan.apiTests.join(',') + '\n')
      }
      if (operation === 'review') review(candidate)
    }
  }
}
