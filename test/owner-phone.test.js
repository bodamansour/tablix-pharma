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
