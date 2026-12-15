import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { validateCatalogue, validateCatalogueDocument, validateChristmasSelection, CatalogueValidationError } from './advent-catalogue-validation.mjs';
const fixture = () => ({schema_version:1, year:2026, index_base:0, quizzes:Array.from({length:24}, (_,i) => ({
  day:i+1, kind:'contribution', name:'Synthetic', portrait:{type:'bucket-object',object:`portraits/synthetic-${i}.png`},
  statements:['One','Two','Three'], false_statement_index:2, reveal:null
}))});
test('selects only explicitly chosen validated quizzes in order', () => {
  const rows = validateCatalogue(fixture(), [3,1]);
  assert.deepEqual(rows.map(r => r.quiz_day), [3,1]);
  assert.equal(rows[0].portrait_ref, 'synthetic-2.png');
});
test('rejects malformed catalogue and non-contributions without disclosing content', () => {
  const cases = [q => q.quizzes[1].day=1, q => q.quizzes[0].false_statement_index=3,
    q => q.quizzes[0].kind='fictional-placeholder', q => q.quizzes[0].portrait.object='portraits/../secret.png',
    q => q.quizzes[0].statements[0]='', q => q.quizzes[0].reveal=undefined,
    q => q.quizzes[0].portrait.object=`portraits/${'a'.repeat(252)}.png`, q => q.schema_version=2];
  for (const mutate of cases) {
    const q = fixture(); mutate(q);
    assert.throws(() => validateCatalogue(q, [1]), e => e instanceof CatalogueValidationError && !e.message.includes('Synthetic'));
  }
  assert.throws(() => validateCatalogue(fixture(), [1,1]), CatalogueValidationError);
});

test('rejects a selected generic portrait and preserves optional explanations', () => {
  const q = fixture(); q.quizzes[0].portrait={type:'application-resource',path:'advent/lutin-generique-net.png'};
  assert.throws(() => validateCatalogue(q, [1]), CatalogueValidationError);
  q.quizzes[1].reveal='Synthetic explanation';
  assert.equal(validateCatalogue(q, [2])[0].explanation, 'Synthetic explanation');
});
test('accepts a reserved character without quiz and rejects incomplete and duplicate identities', () => {
  const q=fixture();q.quizzes[0].character_id='fiction-1';q.quizzes[0].statements=null;q.quizzes[0].false_statement_index=null;q.quizzes[0].reveal=null;
  const row=validateCatalogue(q,[1])[0];assert.equal(row.character_key,'fiction-1');assert.equal(row.statement_0,null);
  q.quizzes[0].false_statement_index=1;assert.throws(()=>validateCatalogue(q,[1]),CatalogueValidationError);
  q.quizzes[0].false_statement_index=null;q.quizzes[1].character_id='fiction-1';assert.throws(()=>validateCatalogue(q,[1]),CatalogueValidationError);
});

test('validates ordered multiline stories without normalizing them', () => {
  const q = fixture();
  q.quizzes[1].stories = ['Premier\n\nÉté', null, 'Troisième'];
  const row = validateCatalogue(q, [2])[0];
  assert.equal(row.story_0, 'Premier\n\nÉté');
  assert.equal(row.story_1, null);
  assert.equal(row.story_2, 'Troisième');
  q.quizzes[1].stories = ['one', 'two'];
  assert.throws(() => validateCatalogue(q, [2]));
  q.quizzes[1].stories = ['one', '', null];
  assert.throws(() => validateCatalogue(q, [2]));
});

test('accepts three explicit null stories and rejects stories on a reservation', () => {
  const q=fixture(); q.quizzes[0].stories=[null,null,null];
  const row=validateCatalogue(q,[1])[0];
  assert.deepEqual([row.story_0,row.story_1,row.story_2],[null,null,null]);
  q.quizzes[0].statements=null; q.quizzes[0].false_statement_index=null; q.quizzes[0].reveal=null;
  assert.throws(()=>validateCatalogue(q,[1]),CatalogueValidationError);
});

const extra = () => ({kind:'contribution', character_id:'extra:one', name:'Example', portrait:{type:'bucket-object', object:'portraits/extra.png'}, statements:['A','B','C'], false_statement_index:1, reveal:'Reveal', stories:['Été\n\nSecond paragraph',null,'Third'], desired_date:'2026-12-26'});
test('preserves extras without projecting them and accepts historical catalogues', () => {
  const q=fixture(); const original=validateCatalogue(q,[1,24]); validateCatalogueDocument(q);
  q.extra_contributions=[extra(),{...extra(),character_id:'extra:two',desired_date:null}];
  const saved=JSON.stringify(q); validateCatalogueDocument(q);
  assert.equal(JSON.stringify(q),saved); assert.deepEqual(validateCatalogue(q,[1,24]),original);
  assert.throws(()=>validateCatalogue(q,[26]),CatalogueValidationError);
  assert.throws(()=>validateCatalogue(q,[]),CatalogueValidationError);
});
test('rejects malformed extras and duplicate identities without disclosing values', () => {
  const cases=[x=>x.name='',x=>x.name='   ',x=>x.character_id='legacy:portraits/synthetic-0.png',x=>x.desired_date='2026-02-30',x=>x.desired_date='2027-12-26',x=>x.day=26,x=>x.stories=['one'],x=>x.portrait.object='portraits/../x.png',x=>x.statements[1]='',x=>x.false_statement_index=3];
  for(const mutate of cases) { const q=fixture(); const x=extra(); mutate(x); q.extra_contributions=[x]; assert.throws(()=>validateCatalogueDocument(q), e=>e instanceof CatalogueValidationError && !e.message.includes('Example')); }
  const q=fixture(); q.extra_contributions=[extra(),extra()]; assert.throws(()=>validateCatalogueDocument(q),CatalogueValidationError);
  q.extra_contributions={}; assert.throws(()=>validateCatalogueDocument(q),CatalogueValidationError);
});

test('rejects an extra identity already used by an application resource contribution', () => {
 const q=fixture();q.quizzes[0].portrait={type:'application-resource',path:'advent/lutin-generique-net.png'};q.quizzes[0].character_id='extra:one';q.extra_contributions=[extra()];assert.throws(()=>validateCatalogueDocument(q),CatalogueValidationError);
});

function christmasFixture(count = 8) {
  const catalogue = fixture();
  catalogue.christmas_contributions = Array.from({length: count}, (_, index) => ({
    character_id: `elf-${index}`,
    name: `Synthetic elf ${index}`,
    anecdote_id: randomUUID(),
    portrait_id: randomUUID(),
    portrait: { type: 'bucket-object', object: `portraits/finale-${index}.png` },
    title: `Synthetic title ${index}`,
    story: 'Fictional story for the private catalogue only.',
  }));
  return catalogue;
}

test('projects eight Christmas contributions with their optional stories', () => {
  const catalogue = christmasFixture();
  const first = catalogue.christmas_contributions[0];
  const rows = validateChristmasSelection(catalogue);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows[0], {
    anecdote_id: first.anecdote_id,
    portrait_id: first.portrait_id,
    portrait_name: first.name,
    portrait_ref: 'finale-0.png',
    title: first.title,
    story: first.story,
  });
  assert.equal(validateCatalogue(catalogue, [1]).length, 1);
});

test('limits the Christmas catalogue to eight contributions', () => {
  assert.throws(() => validateCatalogueDocument(christmasFixture(9)), CatalogueValidationError);
});

test('accepts seven catalogue entries but requires eight to play', () => {
  const catalogue = christmasFixture(7);
  validateCatalogueDocument(catalogue);
  assert.throws(() => validateChristmasSelection(catalogue), CatalogueValidationError);
});

test('accepts a work in progress without making it selectable', () => {
  const catalogue = christmasFixture();
  catalogue.christmas_contributions[0].title = null;
  catalogue.christmas_contributions[0].story = null;
  validateCatalogueDocument(catalogue);
  assert.throws(() => validateChristmasSelection(catalogue), CatalogueValidationError);
});

test('rejects ambiguous Christmas match keys, titles, and portrait references', () => {
  for (const field of ['character_id', 'anecdote_id', 'portrait_id', 'portrait', 'title', 'name']) {
    const catalogue = christmasFixture();
    const [first, second] = catalogue.christmas_contributions;
    second[field] = first[field];
    assert.throws(() => validateCatalogueDocument(catalogue), CatalogueValidationError);
  }
  const catalogue = christmasFixture();
  const [first, second] = catalogue.christmas_contributions;
  second.portrait_id = first.anecdote_id;
  assert.throws(() => validateCatalogueDocument(catalogue), CatalogueValidationError);
});

test('prepares available Christmas stories without assuming all eight are complete', async () => {
  const { planChristmasStories } = await import('./advent-christmas-stories-plan.mjs');
  const catalogue = christmasFixture();
  catalogue.christmas_contributions[6].title = null;
  catalogue.christmas_contributions[6].story = null;
  catalogue.christmas_contributions[7].title = null;
  catalogue.christmas_contributions[7].story = null;
  const rows = catalogue.christmas_contributions.slice(0, 6).map(entry => ({
    anecdote_id: entry.anecdote_id, portrait_id: entry.portrait_id, title: entry.title,
    portrait_name: entry.name, portrait_ref: entry.portrait.object.slice('portraits/'.length), story: null,
  }));
  assert.equal(planChristmasStories(catalogue, rows).updates.length, 6);
  assert.equal(planChristmasStories(catalogue, rows.slice(0, 5)).missing, 1);
  rows[0].story = catalogue.christmas_contributions[0].story;
  assert.equal(planChristmasStories(catalogue, rows).unchanged, 1);
  rows[1].portrait_id = randomUUID();
  assert.throws(() => planChristmasStories(catalogue, rows), /identity mismatch/);
  rows[1].portrait_id = catalogue.christmas_contributions[1].portrait_id;
  rows[1].story = 'Different story';
  assert.throws(() => planChristmasStories(catalogue, rows), /story differs/);
});
