import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

async function setup(t) {
  const server = await startTestServer();
  t.after(server.close);
  addUser(server.db, { id: 1, role: 'admin', team: 'sales' });
  addUser(server.db, { id: 2, role: 'manager', team: 'sales' });
  addUser(server.db, { id: 3, role: 'member', team: 'sales' });
  const insert = server.db.prepare(
    "INSERT INTO leads (id, name, email, message, team, owner_id) VALUES (?, ?, 'a@mail.example', 'Hi', ?, ?)",
  );
  insert.run(1, 'Sales lead', 'sales', 2);
  insert.run(2, 'Accounts lead', 'accounts', null);
  return server;
}

test('manager only lists leads from their own team', async (t) => {
  const { request } = await setup(t);
  const res = await request('/api/leads', { userId: 2 });
  assert.deepEqual(res.body.map((l) => l.id), [1]);
});

test('admin still lists leads from every team', async (t) => {
  const { request } = await setup(t);
  const res = await request('/api/leads', { userId: 1 });
  assert.deepEqual(res.body.map((l) => l.id).sort(), [1, 2]);
});

test('a lead outside the user scope cannot be opened by id', async (t) => {
  const { request } = await setup(t);
  assert.equal((await request('/api/leads/2', { userId: 2 })).status, 404);
  assert.equal((await request('/api/leads/1', { userId: 3 })).status, 404);
  assert.equal((await request('/api/leads/1', { userId: 2 })).status, 200);
});

test('a note cannot be added to a lead outside the user scope', async (t) => {
  const { db, request } = await setup(t);
  const res = await request('/api/leads/2/notes', { method: 'POST', userId: 2, body: { text: 'Hello' } });
  assert.equal(res.status, 404);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 0);
});
