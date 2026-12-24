// A1 design rehearsal. All writes and pushes target disposable local repositories.
// This exercises Git and the existing metadata helpers, not a release controller or Actions.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const changelogHelper = fileURLToPath(new URL('../../../scripts/lib/version-changelog.sh', import.meta.url));
const versionHelper = fileURLToPath(new URL('../../../scripts/v2/lib/version-txt.sh', import.meta.url));
const stagingRef = 'refs/heads/staging-v2';
const devRef = 'refs/heads/v2';
const rcRef = 'refs/tags/v2.99.1-rc.1';

function run(cwd, executable, args, expectedSuccess = true) {
  const result = spawnSync(executable, args, { cwd, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status === 0, expectedSuccess, `${executable} ${args.join(' ')}\n${result.stderr}`);
  return result.stdout.trim();
}

function git(cwd, ...args) {
  return run(cwd, 'git', args);
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'hatcast-a1-local-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const remote = join(root, 'remote.git');
  const local = join(root, 'candidate');
  git(root, 'init', '--bare', remote);
  git(root, 'init', local);
  git(local, 'config', 'user.name', 'A1 local rehearsal');
  git(local, 'config', 'user.email', 'a1@example.invalid');
  git(local, 'config', 'commit.gpgsign', 'false');
  git(local, 'config', 'tag.gpgsign', 'false');
  git(local, 'remote', 'add', 'origin', remote);

  const write = (name, value) => writeFileSync(join(local, name), value);
  mkdirSync(join(local, 'apps/web/public'), { recursive: true });
  mkdirSync(join(local, 'scripts/v2/changelog-entries'), { recursive: true });
  for (const file of ['package.json', 'apps/web/package.json']) {
    write(file, '{\n  "version": "2.99.0"\n}\n');
  }
  write('apps/web/public/changelog.json', '[]\n');
  write('apps/web/public/version.txt', '2.99.0\n');
  git(local, 'add', '.');
  git(local, 'commit', '-m', 'chore: Initialize fixture');
  git(local, 'tag', 'v2.99.0');
  git(local, 'tag', 'v2.99.0-rc.1');
  const base = git(local, 'rev-parse', 'HEAD');
  git(local, 'checkout', '-b', 'v2');
  write('feature.txt', 'new behavior\n');
  git(local, 'add', '.');
  git(local, 'commit', '-m', 'feat: Add fixture feature');
  const dev = git(local, 'rev-parse', 'HEAD');
  git(local, 'checkout', '-b', 'staging-v2', base);
  write('staging-history.txt', 'previous staging history\n');
  git(local, 'add', '.');
  git(local, 'commit', '-m', 'chore: Preserve staging history');
  const staging = git(local, 'rev-parse', 'HEAD');
  git(local, 'push', 'origin', devRef, stagingRef);

  // Count ref transitions in this local remote. It does not emulate GitHub Actions.
  const log = join(remote, 'ref-updates.log');
  const hook = join(remote, 'hooks/post-receive');
  writeFileSync(hook, '#!/bin/sh\ncat >> ref-updates.log\n');
  chmodSync(hook, 0o755);

  git(local, 'checkout', '--detach', staging);
  git(local, 'merge', '--no-ff', dev, '-m', 'chore: Merge frozen integration');
  const merged = git(local, 'rev-parse', 'HEAD');
  write('scripts/v2/changelog-entries/v2.99.1-cutover.json', JSON.stringify({
    version: '2.99.1', date: '__BUILD_DATE__', changes: ['Nouveauté fictive'],
    changes_en: ['Fictional feature'],
  }));
  run(local, 'bash', ['-euo', 'pipefail', '-c', `
    source "$1"
    source "$2"
    read -r version rc tag <<< "$(hatcast_resolve_staging_rc_release patch '' 2.99.0 2.99.0)"
    test "$tag" = v2.99.1-rc.1
    for package in package.json apps/web/package.json; do
      hatcast_set_package_json_version "$package" 2.99.0 "$version"
    done
    write_version_txt "$version" 2026-12-22 "$(git rev-parse --short HEAD)" 2026-12-22T09:00:00+0000 staging
    range="$(hatcast_staging_changelog_range "$version" "$rc")"
    hatcast_generate_changelog_md "$version" 2026-12-22 "$range"
    hatcast_mirror_changelog_fr "$version" 2026-12-22
    hatcast_generate_changelog_json_for_release "$version" 2026-12-22 "$range"
  `, 'fixture', changelogHelper, versionHelper]);
  git(local, 'add', '.');
  git(local, 'commit', '-m', 'chore: Prepare fictional release');
  const candidate = git(local, 'rev-parse', 'HEAD');
  git(local, 'tag', '-a', rcRef.slice('refs/tags/'.length), candidate, '-m', 'Fictional RC');

  const publish = (expectedSuccess = true) => {
    // Proposed compare-and-swap is safe only when the expected staging is an ancestor.
    git(local, 'merge-base', '--is-ancestor', staging, candidate);
    run(local, 'git', ['push', '--atomic', `--force-with-lease=${stagingRef}:${staging}`, 'origin',
      `${candidate}:${stagingRef}`, `${rcRef}:${rcRef}`], expectedSuccess);
  };
  const remoteValue = (ref) => git(remote, 'rev-parse', ref);
  const updates = (ref) => readFileSync(log, 'utf8').trim().split('\n').filter(line => line.endsWith(` ${ref}`));
  return { local, remote, base, dev, staging, merged, candidate, publish, remoteValue, updates };
}

test('freeze merge and real metadata helpers before the single staging ref update', t => {
  const f = fixture(t);
  assert.equal(f.remoteValue(stagingRef), f.staging);
  git(f.local, 'merge-base', '--is-ancestor', f.dev, f.candidate);
  assert.equal(git(f.local, 'rev-parse', 'HEAD^'), f.merged);
  for (const file of ['package.json', 'apps/web/package.json']) {
    assert.equal(JSON.parse(git(f.local, 'show', `${f.candidate}:${file}`)).version, '2.99.1');
  }
  const version = git(f.local, 'show', `${f.candidate}:apps/web/public/version.txt`).split('\n');
  assert.equal(version[0], '2.99.1');
  assert.equal(version[1], 'Staging RC build - 2026-12-22');
  assert.equal(version[2], `Git: ${git(f.local, 'rev-parse', '--short', f.merged)}`);
  assert.match(git(f.local, 'show', `${f.candidate}:CHANGELOG.md`), /Add fixture feature/);
  const notes = JSON.parse(git(f.local, 'show', `${f.candidate}:apps/web/public/changelog.json`));
  assert.deepEqual(notes[0].changes, ['Nouveauté fictive']);
  assert.deepEqual(JSON.parse(git(f.local, 'show', `${f.candidate}:scripts/v2/changelog-entries/v2.99.1-cutover.json`)).changes_en,
    ['Fictional feature']);
  f.publish();
  assert.equal(f.remoteValue(stagingRef), f.candidate);
  assert.equal(f.remoteValue(`${rcRef}^{commit}`), f.candidate);
  assert.equal(f.remoteValue(rcRef), git(f.local, 'rev-parse', rcRef));
  assert.equal(f.updates(stagingRef).length, 1);
  assert.equal(f.updates(rcRef).length, 1);
  // Retrying after a lost response leaves the two remote refs unchanged.
  f.publish();
  assert.equal(f.updates(stagingRef).length, 1);
  assert.equal(f.updates(rcRef).length, 1);
});

test('atomic publication rejects a pre-existing divergent RC without moving staging', t => {
  const f = fixture(t);
  git(f.remote, 'update-ref', rcRef, f.base);
  f.publish(false);
  assert.equal(f.remoteValue(stagingRef), f.staging);
  assert.equal(f.remoteValue(`${rcRef}^{commit}`), f.base);
});

test('a different annotated tag object on the same commit is not overwritten', t => {
  const f = fixture(t);
  git(f.local, 'tag', '-a', 'other-annotation', f.candidate, '-m', 'Different annotation');
  git(f.local, 'push', 'origin', `refs/tags/other-annotation:${rcRef}`);
  const otherTag = f.remoteValue(rcRef);
  assert.notEqual(otherTag, git(f.local, 'rev-parse', rcRef));
  assert.equal(f.remoteValue(`${rcRef}^{commit}`), f.candidate);
  f.publish(false);
  assert.equal(f.remoteValue(stagingRef), f.staging);
  assert.equal(f.remoteValue(rcRef), otherTag);
});

test('changed staging tip rejects the prepared candidate, even when it could fast-forward', t => {
  const f = fixture(t);
  git(f.local, 'push', 'origin', `${f.merged}:${stagingRef}`);
  f.publish(false);
  assert.equal(f.remoteValue(stagingRef), f.merged);
  run(f.remote, 'git', ['show-ref', '--verify', rcRef], false);
});

test('branch-only partial state can be completed with the same tag and no second staging transition', t => {
  const f = fixture(t);
  git(f.local, 'push', 'origin', `${f.candidate}:${stagingRef}`);
  assert.equal(f.remoteValue(stagingRef), f.candidate);
  run(f.remote, 'git', ['show-ref', '--verify', rcRef], false);
  git(f.local, 'push', 'origin', `${rcRef}:${rcRef}`);
  assert.equal(f.remoteValue(`${rcRef}^{commit}`), f.candidate);
  assert.equal(f.updates(stagingRef).length, 1);
});

test('tag-only partial state can publish the frozen commit once if staging is still unchanged', t => {
  const f = fixture(t);
  git(f.local, 'push', 'origin', `${rcRef}:${rcRef}`);
  assert.equal(f.remoteValue(stagingRef), f.staging);
  assert.equal(f.remoteValue(`${rcRef}^{commit}`), f.candidate);
  f.publish();
  assert.equal(f.updates(stagingRef).length, 1);
  assert.equal(f.updates(rcRef).length, 1);
});

test('syncing exactly the published candidate preserves a later integration', t => {
  const f = fixture(t);
  f.publish();
  git(f.local, 'checkout', 'v2');
  writeFileSync(join(f.local, 'later-feature.txt'), 'belongs to next release\n');
  git(f.local, 'add', '.');
  git(f.local, 'commit', '-m', 'feat: Add later integration');
  const later = git(f.local, 'rev-parse', 'HEAD');
  git(f.local, 'merge', '--no-ff', f.candidate, '-m', 'chore: Sync fictional release');
  git(f.local, 'push', 'origin', devRef);
  git(f.remote, 'merge-base', '--is-ancestor', later, devRef);
  git(f.remote, 'merge-base', '--is-ancestor', f.candidate, devRef);
  assert.equal(f.remoteValue(stagingRef), f.candidate);
  run(f.remote, 'git', ['cat-file', '-e', `${f.candidate}:later-feature.txt`], false);
  assert.equal(f.updates(stagingRef).length, 1);
});

test('current technical changelog anchor can omit commits since served production', t => {
  const f = fixture(t);
  git(f.local, 'tag', 'v2.99.0-rc.2', f.staging);
  const range = run(f.local, 'bash', ['-euo', 'pipefail', '-c',
    'source "$1"; hatcast_staging_changelog_range 2.99.1 1', 'fixture', changelogHelper]);
  assert.equal(range, 'v2.99.0-rc.2..HEAD');
  assert.match(git(f.local, 'log', '--format=%s', `${f.base}..${f.candidate}`), /Preserve staging history/);
  assert.doesNotMatch(git(f.local, 'log', '--format=%s', range), /Preserve staging history/);
});

test('copying a linked worktree gitfile does not isolate its Git refs', t => {
  const f = fixture(t);
  const linked = join(f.local, '..', 'linked');
  const copied = join(f.local, '..', 'copied');
  git(f.local, 'worktree', 'add', '--detach', linked, f.candidate);
  mkdirSync(copied);
  writeFileSync(join(copied, '.git'), readFileSync(join(linked, '.git')));
  assert.equal(git(copied, 'rev-parse', '--git-common-dir'), git(linked, 'rev-parse', '--git-common-dir'));
  git(copied, 'branch', 'fixture-leaked-branch', f.candidate);
  assert.equal(git(f.local, 'rev-parse', 'fixture-leaked-branch'), f.candidate);
});
