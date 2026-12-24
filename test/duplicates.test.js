import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

const enquiry = { name: 'A', email: 'a@mail.example', message: 'Hi' };
const count = (db, table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test('tapping Send twice creates one lead and one thank-you email', async (t) => {
  const { db, request, close } = await startTestServer();
  t.after(close);
  const send = () => request('/api/leads', { method: 'POST', body: { ...enquiry, submission_id: 'abc' } });

  const together = await Promise.all([send(), send()]);
  const later = await send();

  assert.equal(count(db, 'leads'), 1);
  assert.equal(count(db, 'outbox'), 1);
  assert.deepEqual(together.map((r) => r.status).sort(), [200, 201]);
  assert.equal(later.status, 200);
  assert.equal(later.body.id, together[0].body.id);
});

test('separate enquiries are all kept, even with a blank or missing submission id', async (t) => {
  const { db, request, close } = await startTestServer();
  t.after(close);
  for (const submission_id of ['abc', 'def', '', '', undefined, undefined]) {
    const res = await request('/api/leads', { method: 'POST', body: { ...enquiry, submission_id } });
    assert.equal(res.status, 201);
  }
  assert.equal(count(db, 'leads'), 6);
  assert.equal(count(db, 'outbox'), 6);
});
