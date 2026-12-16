#!/usr/bin/env node
// Inspect a private Advent backup without printing its contents or extracting files.
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {validateCatalogueDocument, validateChristmasSelection} from './advent-catalogue-validation.mjs';
import {validatePng} from './advent-catalogue-png.mjs';

const fail = () => { throw new Error('Invalid private Advent backup'); };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function decode(item) {
  if (!item || typeof item.base64 !== 'string' || !/^[0-9a-f]{64}$/.test(item.sha256 ?? '')) fail();
  const bytes = Buffer.from(item.base64, 'base64');
  if (bytes.toString('base64') !== item.base64 || sha256(bytes) !== item.sha256) fail();
  return bytes;
}

async function main() {
  if (process.argv.length !== 3 && !(process.argv.length === 5 && process.argv[3] === '--extract')) fail();
  const archive = await readFile(process.argv[2]);
  const backup = JSON.parse(gunzipSync(archive));
  if (backup.format !== 1 || !Array.isArray(backup.portraits) || !/^\d+$/.test(backup.catalogue?.generation ?? '')) fail();
  const catalogue = JSON.parse(decode(backup.catalogue));
  validateCatalogueDocument(catalogue);
  const christmas = validateChristmasSelection(catalogue);
  const expected = new Set([...catalogue.quizzes, ...(catalogue.extra_contributions ?? []), ...(catalogue.christmas_contributions ?? [])]
    .filter(entry => entry.portrait?.type === 'bucket-object').map(entry => entry.portrait.object));
  const seen = new Set();
  for (const portrait of backup.portraits) {
    if (!expected.has(portrait.name) || seen.has(portrait.name) || !/^\d+$/.test(portrait.generation ?? '')) fail();
    validatePng(decode(portrait));
    seen.add(portrait.name);
  }
  if (seen.size !== expected.size) fail();
  if (process.argv.length === 5) {
    const destination = process.argv[4];
    await mkdir(destination, {mode: 0o700});
    await mkdir(join(destination, 'portraits'), {mode: 0o700});
    await writeFile(join(destination, 'avent-2026.json'), decode(backup.catalogue), {mode: 0o600, flag: 'wx'});
    for (const portrait of backup.portraits) {
      await writeFile(join(destination, portrait.name), decode(portrait), {mode: 0o600, flag: 'wx'});
    }
    console.log('Fichiers extraits dans un nouveau dossier privé.');
  }
  console.log(`Archive SHA-256 ${sha256(archive)} ; génération ${backup.catalogue.generation} ; ${seen.size} portraits ; ${christmas.length} titres de Noël ; ${christmas.filter(entry => entry.story).length} récits.`);
}
main().catch(() => { console.error('Sauvegarde privée invalide ou inaccessible.'); process.exitCode = 1; });
