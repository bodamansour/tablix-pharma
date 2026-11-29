import { test } from 'node:test';
import assert from 'node:assert/strict';

// No IndexedDB in Node: offline.js falls back to localStorage, given here in memory.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
};
const { enqueue, flush, stuck, kvGet } = await import('../src/offline.js');

const clientAnswering = (error) => {
  const sent = [];
  return { sent, from: (table) => ({ upsert: async (row) => { sent.push({ table, row }); return { data: null, error }; } }) };
};

test('a rate-limited queue waits: the receipts stay queued, none is set aside as refused', async () => {
  mem.clear();
  await enqueue('insert', { table: 'pos_sales', row: { id: 's1', number: 'R-1' } });
  await enqueue('insert', { table: 'pos_sales', row: { id: 's2', number: 'R-2' } });
  const refused = [];
  const client = clientAnswering({ message: 'Too many requests. Please try again later.', code: 'over_request_rate_limit' });
  await flush(client, (e) => refused.push(e));
  assert.equal(client.sent.length, 1, 'stops at the first rate-limited answer');
  assert.equal((await kvGet('outbox', [])).length, 2, 'both receipts still wait in the queue');
  assert.deepEqual(await stuck(), []);
  assert.deepEqual(refused, []);
});

test('a plain 429 without the code also waits', async () => {
  mem.clear();
  await enqueue('insert', { table: 'pos_sales', row: { id: 's3', number: 'R-3' } });
  await flush(clientAnswering({ message: 'server error 429', code: '429' }));
  assert.equal((await kvGet('outbox', [])).length, 1);
  assert.deepEqual(await stuck(), []);
});

test('a real refusal is still set aside with its reason', async () => {
  mem.clear();
  await enqueue('insert', { table: 'pos_sales', row: { id: 's4', number: 'R-4' } });
  await flush(clientAnswering({ message: 'receipt number already used', code: '23505' }));
  assert.equal((await kvGet('outbox', [])).length, 0);
  assert.equal((await stuck()).length, 1);
});
