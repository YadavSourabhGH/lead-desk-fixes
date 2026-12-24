import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

// Counts every statement run, because each one is a network round trip in production.
function countQueries(db) {
  const counter = { count: 0 };
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    const statement = prepare(sql);
    for (const method of ['all', 'get', 'run']) {
      const original = statement[method].bind(statement);
      statement[method] = (...args) => {
        counter.count += 1;
        return original(...args);
      };
    }
    return statement;
  };
  return counter;
}

test('listing leads takes the same number of queries for 2 leads or 50', async (t) => {
  const { db, request, close } = await startTestServer();
  t.after(close);
  addUser(db, { id: 1, role: 'admin', team: 'sales' });
  const insert = db.prepare("INSERT INTO leads (name, email, message, owner_id) VALUES ('A', 'a@mail.example', 'Hi', 1)");
  const queries = countQueries(db);

  for (let i = 0; i < 2; i++) insert.run();
  await request('/api/leads', { userId: 1 });
  const forTwo = queries.count;

  for (let i = 0; i < 48; i++) insert.run();
  queries.count = 0;
  const res = await request('/api/leads', { userId: 1 });

  assert.equal(res.body.length, 50);
  assert.equal(queries.count, forTwo);
});

test('the list still shows the owner name and notes count, newest first', async (t) => {
  const { db, request, close } = await startTestServer();
  t.after(close);
  addUser(db, { id: 1, role: 'admin', team: 'sales' });
  db.exec(`
    INSERT INTO leads (id, name, email, message, owner_id, created_at) VALUES
      (1, 'Old', 'a@mail.example', 'Hi', 1, '2026-03-10T00:00:00.000Z'),
      (2, 'New', 'b@mail.example', 'Hi', NULL, '2026-03-11T00:00:00.000Z');
    INSERT INTO notes (lead_id, author_id, body, content) VALUES (1, 1, 'x', 'x'), (1, 1, 'y', 'y');
  `);

  const res = await request('/api/leads', { userId: 1 });

  assert.deepEqual(
    res.body.map((l) => [l.id, l.name, l.owner_name, l.notes_count]),
    [[2, 'New', null, 0], [1, 'Old', 'User 1', 2]],
  );
});
