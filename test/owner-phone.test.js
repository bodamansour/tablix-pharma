// The owner's mobile number: required when a pharmacy is made, kept as 01XXXXXXXXX, hidden from the data
// API, read and changed by the owner only, and listed for the app admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrated, fakeR2 } from './helpers/d1-fake.js';
import { RPC } from '../worker/src/rpc.js';
import { select } from '../worker/src/db.js';

const env = () => ({ DB: migrated(), FILES: fakeR2(), PIN_PEPPER: crypto.randomUUID() });
const as = (id, roles = []) => ({ user: { id }, roles: new Map(roles) });

test('a pharmacy needs a valid Egyptian mobile, in any common way of writing it', async () => {
  const e = env(), owner = as('o1');
  await assert.rejects(RPC.create_pharmacy(e, owner, { p_name: 'بدون رقم' }), /owner phone required/);
  await assert.rejects(RPC.create_pharmacy(e, owner, { p_name: 'رقم غلط', p_phone: '12345' }), /invalid mobile number/);
  await assert.rejects(RPC.create_pharmacy(e, owner, { p_name: 'رقم أرضي', p_phone: '0225551234' }), /invalid mobile number/);
  for (const [typed, kept] of [['01012345678', '01012345678'], ['+20 111 234 5678', '01112345678'], ['٠١٢٢٣٤٥٦٧٨٩', '01223456789'], ['0020-155-123-4567', '01551234567']]) {
    const p = await RPC.create_pharmacy(e, owner, { p_name: `ص ${typed}`, p_phone: typed });
    assert.equal((await e.DB.prepare('SELECT owner_phone FROM pharmacies WHERE id = ?').bind(p).first()).owner_phone, kept, typed);
  }
});

test('only the owner reads or changes it; the data API never shows it; the admin list does', async () => {
  const e = env();
  const p = await RPC.create_pharmacy(e, as('o2'), { p_name: 'صيدلية', p_phone: '01012345678' });
  const owner = as('o2', [[p, 'owner']]), device = as('d2', [[p, 'device']]), partner = as('x2', [[p, 'partner']]);
  assert.equal(await RPC.owner_phone(e, owner, { p_pharmacy: p }), '01012345678');
  await assert.rejects(RPC.owner_phone(e, device, { p_pharmacy: p }), /not allowed/);
  await assert.rejects(RPC.set_owner_phone(e, partner, { p_pharmacy: p, p_phone: '01111111111' }), /not allowed/);
  await assert.rejects(RPC.set_owner_phone(e, owner, { p_pharmacy: p, p_phone: 'abc' }), /invalid mobile number/);
  assert.equal(await RPC.set_owner_phone(e, owner, { p_pharmacy: p, p_phone: '٠١٢٠٠٠٠٠٠٠٠' }), '01200000000');
  // The data API: not in «*», and refused when asked for or filtered on.
  const rows = (await select(device, e, { table: 'pharmacies', cols: '*', filters: [] })).rows;
  assert.ok(rows.length && !rows.some((r) => 'owner_phone' in r));
  await assert.rejects(select(device, e, { table: 'pharmacies', cols: 'owner_phone', filters: [] }), /permission denied/);
  await assert.rejects(select(device, e, { table: 'pharmacies', cols: 'id', filters: [['owner_phone', 'eq', '01200000000']] }), /permission denied/);
  // The app admin sees it next to the owner's email.
  await assert.rejects(RPC.admin_pharmacies(e, owner, {}), /not allowed/);
  await e.DB.prepare('INSERT INTO app_admins (user_id) VALUES (?)').bind('admin').run();
  const list = await RPC.admin_pharmacies(e, as('admin'), {});
  assert.equal(list.find((r) => r.pharmacy_id === p).owner_phone, '01200000000');
});

test('the admin opens one pharmacy: contact, subscription, counts and totals, and nothing about customers', async () => {
  const e = env();
  const p = await RPC.create_pharmacy(e, as('o3'), { p_name: 'صيدلية التفاصيل', p_phone: '01098765432' });
  await e.DB.prepare("INSERT INTO users (id, email, pw_hash, created_at) VALUES ('o3', 'owner3@test.local', 'x', ?)").bind(new Date().toISOString()).run();
  const B = (await e.DB.prepare('SELECT id FROM branches WHERE pharmacy_id = ?').bind(p).first()).id;
  const at = new Date().toISOString();
  for (const [n, kind, total] of [['A-1', 'sale', 120], ['A-2', 'sale', 80], ['A-3', 'return', -30]]) {
    await e.DB.prepare("INSERT INTO pos_sales (id, pharmacy_id, branch_id, number, sold_at, created_at, kind, lines, total, paid, discount, payment, credit) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'cash', 0)")
      .bind(crypto.randomUUID(), p, B, n, at, at, kind, '[]', total, total).run();
  }
  await assert.rejects(RPC.admin_pharmacy_detail(e, as('o3', [[p, 'owner']]), { p_pharmacy: p }), /not allowed/);
  await e.DB.prepare('INSERT INTO app_admins (user_id) VALUES (?)').bind('admin').run();
  const d = await RPC.admin_pharmacy_detail(e, as('admin'), { p_pharmacy: p });
  assert.equal(d.pharmacy.owner_phone, '01098765432');
  assert.equal(d.owner_email, 'owner3@test.local');
  assert.deepEqual(d.branches, ['الفرع الرئيسي']);
  assert.equal(d.roles.owner, 1);
  assert.equal(d.subscription.status, 'trial');
  assert.deepEqual([d.sales_30d.receipts, d.sales_30d.sold, d.sales_30d.returned, d.sales_30d.returns], [3, 200, 30, 1]);
  assert.equal(d.sales_all.sold, 200);
  assert.deepEqual(Object.keys(d).sort(), ['branches', 'errors_30d', 'employees', 'items', 'last_backup', 'last_snapshot', 'owner_email', 'owner_last_sign_in', 'pharmacy', 'purchases_30d', 'roles', 'sales_30d', 'sales_all', 'subscription'].sort(), 'only these fields: no customer, patient or item lists');
  await assert.rejects(RPC.admin_pharmacy_detail(e, as('admin'), { p_pharmacy: 'nope' }), /not found/);
});
