import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const rc = 'v2.99.1-rc.1'
const staging = 'refs/heads/staging-v2'

function fixture(t, light = false) {
  const temp = mkdtempSync(join(tmpdir(), 'hatcast-release-test-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const local = join(temp, 'local')
  const remote = join(temp, 'origin.git')
  const env = {
    ...process.env, PATH: temp + ':' + process.env.PATH, TEST_LOG: temp,
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  }
  function command(cwd, executable, args, success = true) {
    // Only the release script can prompt. Git may close stdin before the write.
    const options = { cwd, env, encoding: 'utf8' }
    if (executable === 'bash') options.input = 'y\n'
    const result = spawnSync(executable, args, options)
    assert.ifError(result.error)
    assert.equal(result.status === 0, success, result.stdout + result.stderr)
    return result.stdout.trim() + '\n' + result.stderr.trim()
  }
  const git = (...args) => command(local, 'git', args).trim()
  const ref = name => command(remote, 'git', ['rev-parse', '--verify', name]).trim()
  const prepare = (args, success = true) => command(local, 'bash', ['scripts/release_version.sh', ...args], success)
  const resume = (tag, success = true) => prepare(['--resume=' + tag, '--approve-tests=' + git('rev-parse', tag + '^{commit}')], success)
  function release(args, success = true) {
    const proposal = prepare(args)
    const tag = /--resume=(v[\d.]+-rc.\d+) --approve-tests=/.exec(proposal)[1]
    return resume(tag, success)
  }
  const write = (file, content, mode = 0o644) => {
    const path = join(local, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content, { mode })
  }
  command(temp, 'git', ['init', '--bare', remote])
  command(temp, 'git', ['init', '-b', 'v2', local])
  git('config', 'user.name', 'Local release test')
  git('config', 'user.email', 'release@example.invalid')
  env.GIT_AUTHOR_NAME = env.GIT_COMMITTER_NAME = 'Local release test'
  env.GIT_AUTHOR_EMAIL = env.GIT_COMMITTER_EMAIL = 'release@example.invalid'
  git('remote', 'add', 'origin', remote)
  for (const file of [
    'scripts/deploy_prod.sh', 'scripts/v2/promote-tag-to-prod.sh',
    '.github/workflows/deploy-v2-cloud-run.yml', '.github/workflows/advent-regression.yml',
    'scripts/release_version.sh', 'scripts/lib/version-changelog.sh', 'scripts/v2/branches.env',
    'scripts/v2/release-graph.mjs', 'scripts/v2/release-impact.mjs', 'scripts/v2/release-light.mjs', 'scripts/v2/release-staging.sh', 'scripts/v2/a0-dispatch-observation.sh',
    'scripts/v2/release-journeys.mjs', 'scripts/v2/release-push.mjs',
    'scripts/v2/release-recheck.mjs', 'scripts/v2/release-selection.mjs', 'scripts/v2/release-usage.mjs',
    'scripts/v2/lib/git-branches.sh', 'scripts/v2/lib/version-txt.sh', 'scripts/v2/lib/release-publication.sh',
  ]) {
    mkdirSync(dirname(join(local, file)), { recursive: true })
    copyFileSync(join(root, file), join(local, file))
  }
  write('scripts/v2/release-journeys.json', '{}')
  write('scripts/run_e2e.sh', '#!/bin/sh\ngit rev-parse HEAD >> "$TEST_LOG/tested"\ntest ! -f "$TEST_LOG/fail"\n', 0o755)
  writeFileSync(join(temp, 'gh'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$TEST_LOG/observed"\ntest ! -f "$TEST_LOG/no-gh" || exit 1\necho https://github.com/owner/repo/actions/runs/123\n', { mode: 0o755 })
  for (const file of ['package.json', 'apps/web/package.json']) write(file, '{"version": "2.99.0"}\n')
  write('apps/web/public/changelog.json', '[]\n')
  write('apps/web/public/version.txt', '2.99.0\nStaging RC build\nGit: 1234567\n')
  writeFileSync(join(temp, 'curl'), '#!/bin/sh\nprintf "2.99.0\\nProduction build - today\\nGit: 1234567\\n"\n', { mode: 0o755 })
  const calendar = 'apps/web/src/app/pages/user-agenda/agenda-month.scss'
  if (light) {
    write(calendar, '.month-title { padding-inline: 4px; }\n')
    write(calendar.replace('.scss', '.ts'), "selector: 'app-agenda-month', styleUrl: './agenda-month.scss'\n")
    write('apps/web/src/app/pages/user-agenda/user-agenda.html', '<app-agenda-month />\n')
    write('apps/web/src/app/pages/user-agenda/user-agenda.ts', "templateUrl: './user-agenda.html'\n")
  }
  git('add', '.')
  git('commit', '-m', 'chore: Prepare fixture')
  git('tag', '-a', 'v2.99.0', '-m', 'Release')
  git('tag', 'v2.99.0-rc.1')
  git('branch', 'staging-v2')
  const base = git('rev-parse', 'HEAD')
  write('scripts/v2/changelog-entries/v2.99.1-cutover.json', JSON.stringify({
    version: '2.99.1', changes: ['Nouveauté'], changes_en: ['New feature'],
  }))
  if (light) {
    write(calendar, '.month-title { padding-inline: 6px; }\n')
    write('.agents/skills/hatcast-v2-release/references/test-selection.md', '# Test selection\n')
  }
  else write('polls.txt', '23.25')
  git('add', '.')
  git('commit', '-m', light ? 'fix: Adjust spacing' : 'feat: Add polls')
  git('push', 'origin', 'v2', 'staging-v2', '--tags')
  writeFileSync(join(remote, 'hooks/post-receive'), '#!/bin/sh\ncat >> "$TEST_LOG/updates"\n', { mode: 0o755 })
  const log = name => readFileSync(join(temp, name), 'utf8').trim().split('\n')
  return { temp, local, remote, git, ref, prepare, resume, release, base, log, command }
}

test('a mandate publishes the exact v2 scope once without a local suite or approval round trip', t => {
  const f = fixture(t)
  const head = f.git('rev-parse', 'HEAD')
  assert.match(f.prepare(['--patch', '--mandate=' + f.base], false), /SHA de v2 a changé/)
  assert.equal(f.ref(staging), f.base)
  const notes = join(f.temp, 'notes.json')
  copyFileSync(join(f.local, 'scripts/v2/changelog-entries/v2.99.1-cutover.json'), notes)
  f.prepare(['--patch', '--mandate=' + head, '--notes=' + notes])
  assert.equal(f.ref(staging), f.ref(rc + '^{commit}'))
  assert.equal(f.git('log', '-1', '--format=%(trailers:key=Hatcast-Mandate,valueonly)', rc), head)
  assert.throws(() => f.log('tested'), /ENOENT/)
  assert.equal(f.log('observed').length, 2)
  const prod = ['scripts/deploy_prod.sh', '--rc-tag=' + rc, '--sha=' + f.ref(staging)]
  f.command(f.local, 'bash', [...prod, '--mandate=' + f.base, '--observer=123'], false)
  assert.match(f.command(f.local, 'bash', [...prod, '--mandate=' + head], false), /Rapport A0 requis/)
  f.command(f.remote, 'git', ['show-ref', '--verify', 'refs/tags/v2.99.1'], false)
})

test('one staging publication, exact local test and automatic A0 dispatch, then idempotent resume', t => {
  const f = fixture(t)
  f.release(['--patch'])
  const sha = f.ref(staging)
  assert.equal(f.ref(rc + '^{commit}'), sha)
  assert.deepEqual(f.log('tested'), [sha])
  assert.deepEqual(f.log('observed'), ['workflow run deploy-v2-cloud-run.yml --ref staging-v2 -f operation=a0-finalize -f a0_runtime_digest=' + sha,
    'workflow run deploy-v2-cloud-run.yml --ref staging-v2 -f operation=a0-review -f a0_runtime_digest=' + sha + ' -f a0_migration_run_id=123'])
  assert.equal(f.git('show', sha + ':polls.txt'), '23.25')
  assert.match(f.git('show', sha + ':apps/web/public/changelog.json'), /Nouveauté/)
  assert.equal(f.git('branch', '--show-current'), 'v2')
  f.git('merge-base', '--is-ancestor', sha, 'origin/v2')
  f.resume(rc)
  assert.equal(f.log('updates').filter(line => line.endsWith(staging)).length, 1)
  assert.equal(f.log('observed').length, 2)
})

test('failed local test prevents publication and resume preserves subsequent v2 commits', t => {
  const f = fixture(t)
  writeFileSync(join(f.temp, 'fail'), '')
  f.release(['--patch'], false)
  const sha = f.git('rev-parse', rc + '^{commit}')
  assert.equal(f.ref(staging), f.base)
  assert.equal(f.git('branch', '--show-current'), 'v2')
  f.git('commit', '--allow-empty', '-m', 'feat: Later change')
  const later = f.git('rev-parse', 'HEAD')
  f.git('push', 'origin', 'v2')
  rmSync(join(f.temp, 'fail'))
  f.resume(rc)
  assert.equal(f.ref(staging), sha)
  assert.deepEqual(f.log('tested'), [sha, sha])
  f.git('merge-base', '--is-ancestor', later, 'origin/v2')
  f.command(f.local, 'git', ['merge-base', '--is-ancestor', later, sha], false)
})

test('a partial branch push resumes with the missing tag only and reports unavailable A0', t => {
  const f = fixture(t)
  writeFileSync(join(f.temp, 'fail'), '')
  f.release(['--patch'], false)
  const sha = f.git('rev-parse', rc + '^{commit}')
  f.git('push', 'origin', sha + ':' + staging)
  writeFileSync(join(f.temp, 'no-gh'), '')
  assert.match(f.resume(rc), /A0 non lancé/)
  assert.equal(f.ref(rc + '^{commit}'), sha)
  assert.equal(f.log('updates').filter(line => line.endsWith(staging)).length, 1)
  assert.equal(f.log('observed').length, 1)
})

test('rejects staging divergence before preparing or dispatching a release', t => {
  const f = fixture(t)
  f.git('checkout', 'staging-v2')
  f.git('commit', '--allow-empty', '-m', 'fix: Staging only')
  f.git('push', 'origin', 'staging-v2')
  f.git('checkout', 'v2')
  assert.match(f.prepare(['--patch'], false), /Réconcilier/)
  f.command(f.local, 'git', ['show-ref', '--verify', 'refs/tags/' + rc], false)
})

test('dry-run from a linked worktree leaves refs, HEAD and working files untouched', t => {
  const f = fixture(t)
  const linked = join(f.temp, 'linked')
  f.git('checkout', '--detach')
  f.git('worktree', 'add', linked, 'v2')
  const before = f.git('show-ref')
  const result = f.command(linked, 'bash', ['scripts/release_version.sh', '--dry-run', '--patch'])
  assert.match(result, /Simulation : v2.99.1-rc.1/)
  assert.equal(f.git('show-ref'), before)
  assert.equal(f.command(linked, 'git', ['branch', '--show-current']).trim(), 'v2')
  assert.equal(f.command(linked, 'git', ['status', '--porcelain']).trim(), '')
  assert.equal(f.ref(staging), f.base)
})

test('production requires the accepted RC and full SHA and tests exactly that checkout', t => {
  const f = fixture(t)
  f.release(['--patch'])
  const sha = f.ref(staging)
  const promote = (args, success) => f.command(f.local, 'bash', [
    'scripts/deploy_prod.sh', '--no-github-release', ...args,
  ], success)
  const args = ['--rc-tag=' + rc, '--sha=' + sha]
  promote([], false)
  promote(['--rc-tag=' + rc, '--sha=' + f.base], false)
  f.git('tag', 'v2.99.2-rc.1', 'HEAD')
  f.git('push', 'origin', 'v2.99.2-rc.1')
  promote(args, true)
  assert.deepEqual(f.log('tested'), [sha, sha])
  assert.equal(f.ref('v2.99.1^{commit}'), sha)
  assert.equal(f.git('branch', '--show-current'), 'v2')
})

test('production refuses an older RC after staging has moved', t => {
  const f = fixture(t)
  f.release(['--patch'])
  const sha = f.ref(staging)
  f.git('push', 'origin', 'HEAD:' + staging)
  const result = f.command(f.local, 'bash', [
    'scripts/deploy_prod.sh', '--rc-tag=' + rc, '--sha=' + sha,
  ], false)
  assert.match(result, /préproduction ou le tag distant/)
  assert.deepEqual(f.log('tested'), [sha])
  f.command(f.remote, 'git', ['show-ref', '--verify', 'refs/tags/v2.99.1'], false)
})

test('tag-only recovery runs local tests before the single staging update', t => {
  const f = fixture(t)
  writeFileSync(join(f.temp, 'fail'), '')
  f.release(['--patch'], false)
  const sha = f.git('rev-parse', rc + '^{commit}')
  f.git('push', 'origin', 'refs/tags/' + rc)
  rmSync(join(f.temp, 'fail'))
  f.resume(rc)
  assert.equal(f.ref(staging), sha)
  assert.deepEqual(f.log('tested'), [sha, sha])
  assert.equal(f.log('observed').length, 2)
  assert.equal(f.log('updates').filter(line => line.endsWith(staging)).length, 1)
})

test('a concurrent staging update prevents publication even if it is an ancestor', t => {
  const f = fixture(t)
  writeFileSync(join(f.temp, 'fail'), '')
  f.release(['--patch'], false)
  const merge = f.git('rev-parse', rc + '^{commit}^')
  f.git('push', 'origin', merge + ':' + staging)
  rmSync(join(f.temp, 'fail'))
  assert.match(f.resume(rc, false), /préproduction a changé/)
  assert.equal(f.ref(staging), merge)
  f.command(f.remote, 'git', ['show-ref', '--verify', 'refs/tags/' + rc], false)
})

test('a rejected tag in the atomic push leaves staging untouched', t => {
  const f = fixture(t)
  writeFileSync(join(f.remote, 'hooks/update'), '#!/bin/sh\ntest "$1" != refs/tags/v2.99.1-rc.1\n', { mode: 0o755 })
  f.release(['--patch'], false)
  assert.equal(f.ref(staging), f.base)
  f.command(f.remote, 'git', ['show-ref', '--verify', 'refs/tags/' + rc], false)
  assert.equal(f.git('branch', '--show-current'), 'v2')
})

test('resuming a failed dev sync publishes only its original merge without a second A0 run', t => {
  const f = fixture(t)
  const hook = join(f.remote, 'hooks/update')
  writeFileSync(hook, '#!/bin/sh\ntest "$1" != refs/heads/v2\n', { mode: 0o755 })
  f.release(['--patch'], false)
  const sync = f.git('rev-parse', 'HEAD')
  assert.notEqual(f.ref('refs/heads/v2'), sync)
  rmSync(hook)
  f.resume(rc)
  assert.equal(f.ref('refs/heads/v2'), sync)
  assert.equal(f.log('observed').length, 2)
  assert.equal(f.log('updates').filter(line => line.endsWith(staging)).length, 1)
})

test('a new patch candidate preserves the unpublished RC and the entire changelog', t => {
  const f = fixture(t)
  f.prepare(['--patch'])
  const original = f.git('rev-parse', rc)
  f.git('commit', '--allow-empty', '-m', 'fix: Correct vote')
  f.git('push', 'origin', 'v2')
  const proposal = f.prepare(['--patch'])
  assert.match(proposal, /--resume=v2\.99\.1-rc\.2 /)
  assert.equal(f.git('rev-parse', rc), original)
  assert.equal(f.ref(staging), f.base)
  const log = f.git('show', 'v2.99.1-rc.2:CHANGELOG.md')
  assert.match(log, /feat: Add polls/)
  assert.match(log, /fix: Correct vote/)
})

test('a later RC replaces duplicate version sections and keeps the full history once', t => {
  const f = fixture(t)
  writeFileSync(join(f.local, 'CHANGELOG_FR.md'), '# Journal des modifications (FR)\n\n')
  f.git('add', 'CHANGELOG_FR.md')
  f.git('commit', '-m', 'docs: Prepare French log')
  f.git('push', 'origin', 'v2')
  f.release(['--patch'])
  f.git('commit', '--allow-empty', '-m', 'fix: Correct vote')
  f.git('commit', '--allow-empty', '-m', 'fix: Correct vote')
  for (const file of ['CHANGELOG.md', 'CHANGELOG_FR.md']) {
    const path = join(f.local, file)
    const current = readFileSync(path, 'utf8')
    writeFileSync(path, current + current.slice(current.indexOf('## ')) + '## [2.99.0] - 2026-01-01\n\nOlder notes\n')
    f.git('add', file)
  }
  f.git('commit', '-m', 'test: Add duplicate sections')
  f.git('push', 'origin', 'v2')
  f.release([])
  for (const file of ['CHANGELOG.md', 'CHANGELOG_FR.md']) {
    const content = f.git('show', 'v2.99.1-rc.2:' + file)
    assert.equal(content.split('## [2.99.1]').length, 2)
    assert.match(content, /## \[2.99.0\] - 2026-01-01\n\nOlder notes/)
  }
  const log = f.git('show', 'v2.99.1-rc.2:CHANGELOG.md')
  assert.match(log, /feat: Add polls/)
  assert.equal(log.split('fix: Correct vote').length, 2)
  assert.doesNotMatch(log, /chore\(v2\): Release staging/)
})

test('calendar preparation stops before publishing and requires the exact test approval', t => {
  const f = fixture(t, true)
  const result = f.prepare(['--patch'])
  const sha = f.git('rev-parse', rc + '^{commit}')
  assert.match(result, /En attente de validation/)
  assert.match(result, /Mon agenda et calendrier/)
  assert.equal(f.ref(staging), f.base)
  assert.equal(f.git('branch', '--show-current'), 'v2')
  const resume = ['--resume=' + rc]
  f.prepare(resume, false)
  f.prepare([...resume, '--approve-tests=' + f.base], false)
  assert.equal(f.ref(staging), f.base)
  f.prepare([...resume, '--approve-tests=' + sha])
  assert.equal(f.ref(staging), sha)
  assert.throws(() => f.log('tested'), /ENOENT/)
  assert.throws(() => f.log('observed'), /ENOENT/)
  const prod = ['scripts/deploy_prod.sh', '--rc-tag=' + rc, '--sha=' + sha, '--no-github-release']
  assert.match(f.command(f.local, 'bash', prod, false), /Accord production explicite/)
  assert.throws(() => f.ref('refs/tags/v2.99.1'))
})

test('unknown changes require a full suite and the same approval before staging', t => {
  const f = fixture(t)
  assert.match(f.prepare(['--patch']), /Suite complète/)
  assert.match(f.prepare(['--resume=' + rc], false), /Validation des tests requise/)
  assert.equal(f.ref(staging), f.base)
})
