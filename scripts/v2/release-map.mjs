import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { discoverCoverage } from './a0-auto-coverage.mjs'
import { scenariosIn, catalog } from './release-journeys.mjs'
import { assess, journeys as impactRules } from './release-impact.mjs'
import { prioritize, journeys as usageDefinitions } from './release-usage.mjs'

const read = file => readFileSync(file, 'utf8')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const base = discoverCoverage()
const rows = scenariosIn(base.t1.playwright)
const stage = scenariosIn(base.e1.playwright)
const key = t => JSON.stringify([t.project,t.file,t.title])
const stageKeys = new Set(stage.map(key))
const specials = Object.entries(base.t1).filter(([k])=>k!=='playwright')
const projects = base.t1.playwright.config.projects.map(p => ({ name:p.name }))
const entries = catalog()
const rules = {}
const add = (id,rule) => (rules[id] ??= []).push(rule)
for (const [page, { label }] of Object.entries(impactRules)) {
  const change = {path:'apps/web/src/app/pages/'+page+'/'+page+'.ts',diff:''}
  const plan = assess([change],()=>[],()=>true,entries)
  for(const id of plan.tests.filter(id=>id!=='E1-SAN-001')) add(id,label)
}
for (const id of assess([{path:'apps/web/e2e/e1/member-troupe-hub.mobile.spec.ts',diff:'countPastStatisticsEvents'}],()=>[],()=>true).tests) {
  if(id!=='E1-SAN-001') add(id,'Frise de troupe · test ou seuil modifié')
}
for (const [id,entry] of Object.entries(entries)) add(id,entry.sources.join(' · '))
const usageRules = {}
for (const [name, [id, label]] of Object.entries(usageDefinitions)) usageRules[id] = { name, label }
for (const [id,entry] of Object.entries(entries)) if(entry.event) usageRules[id]={name:id,label:entry.event}
const common = assess([{path:'apps/web/src/app/pages/user-agenda/user-agenda.ts',diff:''}],()=>[],()=>true)
const smoke = common.tests[0]
const report = process.argv[2] ? JSON.parse(read(process.argv[2])) : null
if (process.env.GITHUB_ACTIONS === 'true' && report && report.candidate !== git('rev-parse', 'HEAD')) {
  throw new Error('Rapport de sélection associé à un autre commit')
}
const plan = report?.selection?.plan
const selected = plan?.identified?.tests ?? plan?.tests ?? []
const pushTests = report?.push?.identified?.tests ?? report?.push?.tests ?? []
const seen = new Map()
for(const test of rows) if(test.id) seen.set(test.id,(seen.get(test.id)||0)+1)
const example = report?.selection?.plan?.usage
const time = example?.measuredAt || null
const execs = rows.map(t=>({...t,
  setup:t.file.endsWith('.setup.ts'),stage:stageKeys.has(key(t)),
  duplicate:seen.get(t.id)>1, impact:rules[t.id]||[], usage:usageRules[t.id]||null,
  smoke:t.id===smoke, selected:selected.includes(t.id), push:pushTests.includes(t.id),
  registered:Object.hasOwn(entries,t.id), duration:report?.selection?.durations?.[t.id] ?? null
}))
const use = Object.entries(usageRules).map(([id,u])=>({...u,id,people:example?.people?.[u.name]??null,
  active:example?prioritize({...common,registered:entries},example,Date.parse(time)).tests.includes(id):null}))
const files = (dir,pattern) => git('ls-files',dir).split('\n').filter(f=>pattern.test(f))
const head=git('rev-parse','--short','HEAD')
const remote=git('rev-parse','--short','origin/v2')
const workflow = file=>read('.github/workflows/'+file+'.yml')
const early = s=>s.includes('  prepare:')&&s.indexOf('id: preview')<s.indexOf('id: playwright')
const data={head,remote,ci:process.env.GITHUB_ACTIONS === 'true',localEarly:early(workflow('e2e-smoke')),remoteEarly:early(git('show','origin/v2:.github/workflows/e2e-smoke.yml')),
  nightly:git('ls-tree','--name-only','origin/main','.github/workflows/hatcast-v2-nightly.yml')!=='',
  generated:new Date().toISOString(),projects,execs,use,
  localOnly:rows.filter(t=>t.id && read('apps/web/e2e/'+t.file).split(t.id+' ')[1]?.split(/\n  test\(/)[0].includes('test.skip(isStagingE2e()')).map(t=>t.id),
  special:specials.map(([k,r])=>({name:k,tests:scenariosIn(r)})),
  report:report?{sha:report.candidate.slice(0,8),time,selected,profile:plan.profile,push:report.push?.profile,pushTests,base:report.base.slice(0,8)}:null,
  unit:{web:files('apps/web/src',/\.spec\.ts$/),api:files('services/api/src/test',/Test\.kt$/),tools:files('scripts/v2',/\.test\.(mjs|sh)$/)},
  rules: Object.keys(rules),catalog:entries,
  unknown:[...new Set([...selected, ...pushTests, ...Object.keys(rules), ...Object.keys(usageRules), smoke])].filter(id=>!seen.has(id)),
  duplicate:[...seen].filter(([,n])=>n>1).map(([id])=>id)
}
const html = read(new URL('release-map.html',import.meta.url))
const output = process.argv[3] || 'hatcast-tests.html'
writeFileSync(output,html.replace('/* CARTOGRAPHIE */',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
console.log(output, head, rows.length, 'exécutions', projects.length, 'projets')
if (data.duplicate.length) console.warn('Identifiants partagés : ' + data.duplicate.join(', '))
if (data.unknown.length) console.warn('Parcours absents : ' + data.unknown.join(', '))
