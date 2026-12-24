import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, migrate } from '../server/db.js';
import { addUser } from './helpers.js';

const MIGRATIONS = new URL('../server/migrations/', import.meta.url);

// A database that has only had the named migrations applied, like production before a deploy.
function dbAt(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-'));
  t.after(() => rmSync(dir, { recursive: true }));
  for (const file of files) copyFileSync(new URL(file, MIGRATIONS), join(dir, file));
  const db = openDb(':memory:');
  migrate(db, dir);
  return db;
}

test('notes written before the content column keep their text', (t) => {
  const db = dbAt(t, ['001_init.sql', '002_notes.sql']);
  addUser(db, { id: 1, role: 'admin', team: 'sales' });
  db.exec(`INSERT INTO leads (id, name, email, message) VALUES (1, 'A', 'a@mail.example', 'Hi');
           INSERT INTO notes (lead_id, author_id, body) VALUES (1, 1, 'Old note');`);

  migrate(db);

  assert.equal(db.prepare('SELECT content FROM notes').get().content, 'Old note');
});

test('existing duplicate leads are kept and new duplicates are blocked', (t) => {
  const db = dbAt(t, ['001_init.sql', '002_notes.sql', '003_notes_content.sql']);
  const add = (submissionId) =>
    db
      .prepare("INSERT INTO leads (name, email, message, submission_id) VALUES ('A', 'a@mail.example', 'Hi', ?)")
      .run(submissionId);
  for (const submissionId of ['abc', 'abc', 'def', '', '', null]) add(submissionId);

  migrate(db);

  const ids = db.prepare('SELECT submission_id FROM leads ORDER BY id').all().map((l) => l.submission_id);
  assert.deepEqual(ids, ['abc', null, 'def', null, null, null]);
  assert.throws(() => add('abc'), /UNIQUE/);
});
