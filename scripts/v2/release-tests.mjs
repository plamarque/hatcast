import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

export function runSelected(webTests, apiTests, run = execFileSync) {
  if (!webTests.every(file => /^src\/app\/[\w./-]+\.spec\.ts$/.test(file) && !file.includes('..')) ||
      !apiTests.every(name => /^com\.hatcast\.api\.[\w.]+Test$/.test(name))) {
    throw new Error('Sélection de tests invalide')
  }
  if (webTests.length) {
    run('npm', ['test', '--', '--watch=false', ...webTests.map(file => '--include=' + file)],
      { cwd: 'apps/web', stdio: 'inherit' })
  }
  if (apiTests.length) {
    run('./gradlew', ['test', '--no-daemon', ...apiTests.flatMap(name => ['--tests', name])],
      { cwd: 'services/api', stdio: 'inherit' })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const list = name => process.env[name]?.split(',').filter(Boolean) ?? []
  runSelected(list('HATCAST_WEB_TESTS'), list('HATCAST_API_TESTS'))
}
