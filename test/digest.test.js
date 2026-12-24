import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digestWindow } from '../server/lib/digest.js';
import { startTestServer } from './helpers.js';

// Lambda runs in UTC whatever the region, so the tests must not depend on the laptop's clock.
process.env.TZ = 'UTC';

const NINE_AM_IST = new Date('2026-03-11T09:00:00+05:30');

test('digest window is midnight to midnight IST on a UTC server', () => {
  const { ymd, start, end } = digestWindow(NINE_AM_IST);
  assert.equal(ymd, '2026-03-10');
  assert.equal(start.toISOString(), '2026-03-09T18:30:00.000Z');
  assert.equal(end.toISOString(), '2026-03-10T18:29:59.999Z');
});

test('digest includes leads from the whole IST day and no others', async (t) => {
  const { db, request, close } = await startTestServer({ clock: () => NINE_AM_IST });
  t.after(close);
  const insert = db.prepare("INSERT INTO leads (name, email, message, created_at) VALUES (?, 'a@mail.example', 'Hi', ?)");
  const add = (name, ist) => insert.run(name, new Date(`${ist}+05:30`).toISOString());
  add('day before', '2026-03-09T23:59:00');
  add('after midnight', '2026-03-10T00:30:00');
  add('before midnight', '2026-03-10T23:45:00');
  add('today', '2026-03-11T00:10:00');

  const res = await request('/api/internal/digest', { method: 'POST' });

  assert.deepEqual(res.body.leads.map((l) => l.name), ['after midnight', 'before midnight']);
});
