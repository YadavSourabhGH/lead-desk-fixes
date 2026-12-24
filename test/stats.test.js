import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { startTestServer } from './helpers.js';

process.env.TZ = 'UTC';

const enquiry = { name: 'A', email: 'a@mail.example', message: 'Hi' };

test('another copy of the API reports the same leads today', async (t) => {
  const first = await startTestServer();
  t.after(first.close);
  await first.request('/api/leads', { method: 'POST', body: enquiry });

  // A second Lambda copy: new process memory, same database.
  const second = await new Promise((resolve) => {
    const s = createApp({ db: first.db }).listen(0, () => resolve(s));
  });
  t.after(() => new Promise((r) => second.close(r)));
  const res = await fetch(`http://127.0.0.1:${second.address().port}/api/stats`);

  assert.deepEqual(await res.json(), { leadsToday: 1 });
});

test('leads today starts at midnight IST', async (t) => {
  const clock = () => new Date('2026-03-11T02:00:00+05:30');
  const { db, request, close } = await startTestServer({ clock });
  t.after(close);
  const insert = db.prepare("INSERT INTO leads (name, email, message, created_at) VALUES ('A', 'a@mail.example', 'Hi', ?)");
  insert.run(new Date('2026-03-10T23:59:00+05:30').toISOString());
  insert.run(new Date('2026-03-11T00:01:00+05:30').toISOString());

  assert.deepEqual((await request('/api/stats')).body, { leadsToday: 1 });
});
