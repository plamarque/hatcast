import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const calendar = 'apps/web/src/app/pages/user-agenda/agenda-month.scss'
const workflow = 'deploy-v2-cloud-run.yml'
const background = 'release-light-background.yml'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const gh = (...args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }))

// The first pilot also installs the release tooling. Show this delta separately
// for explicit review, and reject any other changes to the application.
const tooling = new Set([
  '.github/workflows/' + workflow, '.github/workflows/' + background,
  '.github/workflows/e1-preprod-gate.yml', 'apps/web/e2e/e1/sanity.mobile.spec.ts',
  'scripts/release_version.sh', 'scripts/deploy_prod.sh',
  'scripts/v2/release-staging.sh', 'scripts/v2/lib/release-publication.sh',
  'scripts/v2/promote-tag-to-prod.sh', 'scripts/v2/release-light.mjs',
  'scripts/v2/release-light.test.mjs', 'scripts/v2/release-a1.test.mjs',
  'scripts/v2/a0-observation-workflow.test.mjs', 'scripts/v2/a0-review-automatic.mjs',
  'scripts/v2/a0-review-automatic.test.mjs', 'ARCH.md', 'PLAN.md',
  '_bmad-output/implementation-artifacts/release-a0-manifest/README.md',
  'docs/v2/technical/DEPLOYMENT_WORKFLOW.md', '.agents/skills/hatcast-v2-release/SKILL.md',
])

export function verifyScope(base, candidate, version) {
  execFileSync('git', ['merge-base', '--is-ancestor', base, candidate])
  const paths = git('diff', '--no-renames', '--name-only', base, candidate).split('\n')
  const metadata = new Set(['CHANGELOG.md', 'CHANGELOG_FR.md', 'apps/web/public/changelog.json',
    'apps/web/public/version.txt', 'scripts/v2/changelog-entries/v' + version + '-cutover.json'])
  for (const path of paths) {
    if (path === calendar || metadata.has(path) || tooling.has(path)) continue
    if (['package.json', 'apps/web/package.json'].includes(path)) {
      const before = JSON.parse(git('show', base + ':' + path))
      const after = JSON.parse(git('show', candidate + ':' + path))
      if (after.version === version && JSON.stringify({ ...before, version }) === JSON.stringify(after)) continue
    }
    throw new Error('Parcours complet requis pour ' + path)
  }
  if (!paths.includes(calendar)) throw new Error('Aucune retouche du calendrier à vérifier')
  const diff = git('diff', '--no-ext-diff', '--unified=0', base, candidate, '--', calendar)
  const changes = diff.split('\n').filter(line => /^[+-]/.test(line) && !/^(?:--- a|\+\+\+ b)\//.test(line))
  const style = /^(?:padding-inline|gap|border-radius|font-size): (?:\d+(?:\.\d+)?|\.\d+)(?:px|rem);$/
  const layout = line => line.slice(1).replace(/(?:padding-inline|gap|border-radius|font-size): [^;]+;/g,
    value => style.test(value) ? value.split(':')[0] : value)
  const removed = changes.filter(line => line.startsWith('-'))
  const added = changes.filter(line => line.startsWith('+'))
  if (!removed.length || removed.length !== added.length ||
      removed.some((line, i) => layout(line) !== layout(added[i]))) {
    throw new Error('Seules les valeurs de style locales du calendrier sont admises')
  }
  return { paths, diff }
}

function verifyProduction() {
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
  const full = runs.filter(run => match(run) && run.path === '.github/workflows/' + background)
  if (staging.length !== 1 || staging[0].conclusion !== 'success' || staging[0].status !== 'completed' ||
      staging[0].run_attempt !== 1 || !['deploy', 'e1-preprod-gate / e1-preprod-gate'].every(name =>
        jobs.some(job => job.name === name && job.conclusion === 'success'))) {
    throw new Error('Déploiement et recette ciblée du candidat à vérifier')
  }
  if (full.length !== 1 || full[0].run_attempt !== 1 ||
      !['queued', 'in_progress', 'completed'].includes(full[0].status) ||
      (full[0].status === 'completed' && full[0].conclusion !== 'success')) {
    throw new Error('Suite complète absente ou en échec. Examiner le résultat avant promotion.')
  }
  return { staging: staging[0].html_url, readyAt: jobs.find(job => job.name === 'e1-preprod-gate / e1-preprod-gate').completed_at,
    background: full[0].html_url, status: full[0].status, completedAt: full[0].status === 'completed' ? full[0].updated_at : null }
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
    throw new Error('Test calendrier manquant ou en échec')
  }
  return stats.flaky > 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [operation, candidate, version] = process.argv.slice(2)
  if (operation === 'evidence') {
    const [before, after] = ['before', 'after'].map(phase =>
      JSON.parse(readFileSync(process.env.RUNNER_TEMP + '/a0-ci-evidence/cloud-run-' + phase + '.json')))
    const report = JSON.parse(readFileSync(process.env.RUNNER_TEMP + '/a0-ci-raw/playwright.json'))
    if (checkEvidence(before, after, process.env.GITHUB_SHA, report.stats)) {
      console.log('::warning::Le contrôle ciblé a réussi après une relance. Vérifier les tentatives.')
    }
  } else {
    if (!['scope', 'review'].includes(operation)) throw new Error('Opération inconnue')
    if (!/^[a-f0-9]{40}$/.test(candidate) || !/^\d+\.\d+\.\d+$/.test(version)) {
      throw new Error('SHA complet et version requis')
    }
    const base = verifyProduction()
    const { paths, diff } = verifyScope(base, candidate, version)
    console.log('Production : ' + base + '\nCandidat : ' + candidate + '\n' + diff)
    console.log('Autres fichiers à examiner :\n' + paths.filter(path => path !== calendar).join('\n'))
    console.log('Tests proposés : compilation, santé, PWA, connexion membre, agenda mobile, calendrier et changement de mois.')
    console.log('Suite complète en parallèle. Recette visuelle et accord production distincts.')
    if (operation === 'review') review(candidate)
  }
}
