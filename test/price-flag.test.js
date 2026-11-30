// A receipt with an item sold below the item list's price is kept (offers, offline receipts) but marked
// for the owner; the price the cashier sends is never the last word unseen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrated, fakeR2 } from './helpers/d1-fake.js';
import { RPC, checkPosSale } from '../worker/src/rpc.js';

test('a line below the item list price is marked; at or above it, or an unknown item, is not', async () => {
  const e = { DB: migrated(), FILES: fakeR2(), PIN_PEPPER: crypto.randomUUID() };
  const p = await RPC.create_pharmacy(e, { user: { id: 'o' }, roles: new Map() }, { p_name: 'ص', p_phone: '01012345678' });
  const ctx = { user: { id: 'o' }, roles: new Map([[p, 'owner']]) };
  const B = (await e.DB.prepare('SELECT id FROM branches WHERE pharmacy_id = ?').bind(p).first()).id;
  for (const [code, price] of [['A', 100], ['S', 60]]) await e.DB.prepare('INSERT INTO catalog_items (id, pharmacy_id, code, name, price, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), p, code, code, price, new Date().toISOString(), new Date().toISOString()).run();
  const sale = (lines) => { const total = lines.reduce((s, l) => s + l.price * l.qty, 0); return { id: crypto.randomUUID(), pharmacy_id: p, branch_id: B, number: 'X-1', kind: 'sale', sold_at: new Date().toISOString(), lines, total, paid: total, discount: 0 }; };
  const flags = async (lines) => (await checkPosSale(ctx, e, sale(lines))).flags;
  assert.ok((await flags([{ code: 'A', name: 'A', price: 80, qty: 1 }])).includes('price_below_catalog'));
  assert.ok(!(await flags([{ code: 'A', name: 'A', price: 100, qty: 2 }])).includes('price_below_catalog'));
  assert.ok(!(await flags([{ code: 'A', name: 'A', price: 120, qty: 1 }])).includes('price_below_catalog'));
  assert.ok(!(await flags([{ code: 'NEW', name: 'جديد', price: 1, qty: 1 }])).includes('price_below_catalog'), 'not in the list: nothing to compare');
  // A strip: 60 a box of 3 strips → 20 a strip is the list price; 15 is below.
  assert.ok(!(await flags([{ code: 'S', name: 'S', price: 20, qty: 1, per: 3, unit: 'strip' }])).includes('price_below_catalog'));
  assert.ok((await flags([{ code: 'S', name: 'S', price: 15, qty: 1, per: 3, unit: 'strip' }])).includes('price_below_catalog'));
});
