// The catalogue and its validation errors are private; callers must not print input.
const portraitPattern = /^portraits\/[A-Za-z0-9_-]+\.png$/;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const integerIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export class CatalogueValidationError extends Error {
  constructor() { super('Invalid private catalogue or selection'); this.name = 'CatalogueValidationError'; }
}

function validateCatalogueInternal(root, selectedDays, documentOnly = false) {
  const fail = () => { throw new CatalogueValidationError(); };
  if (!root || root.schema_version !== 1 || root.year !== 2026 || root.index_base !== 0 ||
      !Array.isArray(root.quizzes) || root.quizzes.length !== 24 ||
      !Array.isArray(selectedDays) || (!documentOnly && selectedDays.length === 0) ||
      selectedDays.some(day => !integerIn(day, 1, 24)) || new Set(selectedDays).size !== selectedDays.length) fail();
  const days = new Set();
  const identities = new Set();
  for (const q of root.quizzes) {
    if (!q || !integerIn(q.day, 1, 24) || days.has(q.day) ||
        !['contribution', 'fictional-placeholder'].includes(q.kind) || !nonempty(q.name) ||
        !((Array.isArray(q.statements) && q.statements.length === 3 && q.statements.every(nonempty) &&
           integerIn(q.false_statement_index, 0, 2) && (q.reveal === null || typeof q.reveal === 'string')) ||
          (q.kind === 'contribution' && q.statements == null && q.false_statement_index == null && q.reveal == null)) || !q.portrait ||
        !((q.portrait.type === 'bucket-object' && typeof q.portrait.object === 'string' && portraitPattern.test(q.portrait.object) && q.portrait.object.slice('portraits/'.length).length <= 255) ||
          (q.portrait.type === 'application-resource' && q.portrait.path === 'advent/lutin-generique-net.png'))) fail();
    if (q.stories !== undefined && (!Array.isArray(q.stories) || q.stories.length !== 3 || !q.stories.every(v => v === null || nonempty(v)) || q.statements == null)) fail();
    days.add(q.day);
    if (q.character_id !== undefined || (q.kind === 'contribution' && q.portrait.type === 'bucket-object')) {
      const identity = q.character_id ?? `legacy:${q.portrait.object}`;
      if (typeof identity !== 'string' || !/^[A-Za-z0-9_:/.-]{1,255}$/.test(identity) || identities.has(identity)) fail();
      identities.add(identity);
    }
  }
  if (root.extra_contributions !== undefined && !Array.isArray(root.extra_contributions)) fail();
  for (const q of root.extra_contributions ?? []) {
    if (!q || typeof q !== 'object' || Array.isArray(q) || 'day' in q || q.kind !== 'contribution' ||
        !nonempty(q.name) || typeof q.character_id !== 'string' ||
        !/^[A-Za-z0-9_:/.-]{1,255}$/.test(q.character_id) || identities.has(q.character_id) ||
        !q.portrait || q.portrait.type !== 'bucket-object' || typeof q.portrait.object !== 'string' ||
        !portraitPattern.test(q.portrait.object) || q.portrait.object.slice('portraits/'.length).length > 255 ||
        !((q.statements === null && q.false_statement_index === null && q.reveal === null && q.stories === undefined) ||
          (Array.isArray(q.statements) && q.statements.length === 3 && q.statements.every(nonempty) &&
           integerIn(q.false_statement_index, 0, 2) && (q.reveal === null || typeof q.reveal === 'string') &&
           (q.stories === undefined || (Array.isArray(q.stories) && q.stories.length === 3 &&
             q.stories.every(v => v === null || nonempty(v))))))) fail();
    if (q.desired_date !== undefined && q.desired_date !== null) {
      if (typeof q.desired_date !== 'string' || !/^2026-\d{2}-\d{2}$/.test(q.desired_date)) fail();
      const date = new Date(`${q.desired_date}T00:00:00.000Z`);
      if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== q.desired_date) fail();
    }
    identities.add(q.character_id);
  }
  if (root.bonus_assignments !== undefined && !Array.isArray(root.bonus_assignments)) fail();
  const bonusDays = new Set();
  const bonusCharacters = new Set();
  const assignedPortraits = new Set(root.quizzes
    .filter(q => q.kind === 'contribution' && q.portrait.type === 'bucket-object')
    .map(q => q.portrait.object));
  for (const assignment of root.bonus_assignments ?? []) {
    if (!assignment || !integerIn(assignment.day, 1, 24) || bonusDays.has(assignment.day) ||
        typeof assignment.character_id !== 'string' || bonusCharacters.has(assignment.character_id)) fail();
    const entry = (root.extra_contributions ?? []).find(q => q.character_id === assignment.character_id);
    if (!entry || assignedPortraits.has(entry.portrait.object)) fail();
    bonusDays.add(assignment.day);
    bonusCharacters.add(assignment.character_id);
    assignedPortraits.add(entry.portrait.object);
  }
  const christmas = root.christmas_contributions;
  if (christmas !== undefined && (!Array.isArray(christmas) || christmas.length > 8)) fail();
  const christmasIds = new Set();
  const matchingIds = new Set();
  const christmasNames = new Set();
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  const christmasPortraits = new Set();
  const christmasTitles = new Set();
  for (const entry of christmas ?? []) {
    if (!entry || !nonempty(entry.character_id) || !/^[A-Za-z0-9_:/.-]{1,255}$/.test(entry.character_id) ||
        christmasIds.has(entry.character_id) || !nonempty(entry.name) || christmasNames.has(entry.name.trim()) ||
        ![entry.anecdote_id, entry.portrait_id].every(id => typeof id === 'string' && uuid.test(id) && !matchingIds.has(id)) ||
        entry.anecdote_id === entry.portrait_id ||
        !entry.portrait || entry.portrait.type !== 'bucket-object' || typeof entry.portrait.object !== 'string' ||
        !portraitPattern.test(entry.portrait.object) || entry.portrait.object.slice('portraits/'.length).length > 255 ||
        christmasPortraits.has(entry.portrait.object) ||
        !(entry.title === null || (nonempty(entry.title) && !christmasTitles.has(entry.title.trim()))) ||
        !(entry.story === undefined || entry.story === null || (nonempty(entry.title) && nonempty(entry.story)))) fail();
    christmasIds.add(entry.character_id);
    christmasNames.add(entry.name.trim());
    matchingIds.add(entry.anecdote_id);
    matchingIds.add(entry.portrait_id);
    christmasPortraits.add(entry.portrait.object);
    if (entry.title !== null) christmasTitles.add(entry.title.trim());
  }
  return selectedDays.map(day => {
    const q = root.quizzes.find(item => item.day === day);
    if (!q || q.kind !== 'contribution' || q.portrait.type !== 'bucket-object') fail();
    return { quiz_day: day, display_name: q.name, portrait_ref: q.portrait.object.slice('portraits/'.length),
      statement_0: q.statements?.[0] ?? null, statement_1: q.statements?.[1] ?? null, statement_2: q.statements?.[2] ?? null,
      false_choice: q.false_statement_index ?? null, explanation: q.reveal ?? null,
      ...(q.stories === undefined ? {} : Object.fromEntries(q.stories.map((v, i) => [`story_${i}`, v]))),
      character_key: q.character_id ?? `legacy:${q.portrait.object}` };
  });
}

export function validateCatalogue(root, selectedDays) { return validateCatalogueInternal(root, selectedDays); }
export function validateCatalogueDocument(root) { validateCatalogueInternal(root, [], true); }

// Explicit assignments reference the private reserve; selecting a day never changes its daily quiz.
export function validateBonusSelection(root, selectedDays) {
  validateCatalogueDocument(root);
  if (!Array.isArray(selectedDays) || !selectedDays.length || new Set(selectedDays).size !== selectedDays.length || selectedDays.some(day => !integerIn(day, 1, 24))) throw new CatalogueValidationError();
  return selectedDays.map(day => {
    const assignment = (root.bonus_assignments ?? []).find(item => item.day === day);
    const q = (root.extra_contributions ?? []).find(item => item.character_id === assignment?.character_id);
    if (!q) throw new CatalogueValidationError();
    return { quiz_day: day, character_key: q.character_id, display_name: q.name,
      portrait_ref: q.portrait.object.slice('portraits/'.length), statement_0: q.statements?.[0] ?? null,
      statement_1: q.statements?.[1] ?? null, statement_2: q.statements?.[2] ?? null,
      false_choice: q.false_statement_index, explanation: q.reveal, story_0: q.stories?.[0] ?? null, story_1: q.stories?.[1] ?? null, story_2: q.stories?.[2] ?? null };
  });
}

export function validateChristmasSelection(root) {
  validateCatalogueDocument(root);
  const entries = root.christmas_contributions ?? [];
  if (entries.length !== 8 || entries.some(entry => entry.title === null)) throw new CatalogueValidationError();
  return entries.map(entry => ({
    anecdote_id: entry.anecdote_id,
    portrait_id: entry.portrait_id,
    portrait_name: entry.name.trim(),
    portrait_ref: entry.portrait.object.slice('portraits/'.length),
    title: entry.title.trim(),
    story: entry.story?.trim() || null,
  }));
}
