// The app owner's page: every pharmacy using Tablix Pharma online, its trial or paid period, and the
// prices. Payments are by transfer (InstaPay / Vodafone Cash) and turned on here by hand.
// Only accounts in the app_admins table can read or change anything here (checked in the database).
import { getSession, renderSignIn } from './session.js';
import { arabicError } from './supabase-store.js';
import { subscriptionState, monthlyPrice, extendPaid } from './subscription.js';
import { FEATURES, readPlans } from './plans.js';
import { normalizeEgPhone } from './report.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (Number.isFinite(+n) ? +n : 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const TODAY = new Date(new Date().setHours(0, 0, 0, 0));
const STATUS = { trial: ['تجربة', 'warn'], active: ['مدفوع', 'ok'], free: ['مجاني', 'ok'], suspended: ['موقوف', 'crit'] };

let SESS = null, ROWS = [], CFG = {}, EDIT = null;


async function load() {
  const [p, c, e] = await Promise.all([
    SESS.client.rpc('admin_pharmacies'),
    SESS.client.from('app_config').select('*').limit(1),
    SESS.client.rpc('admin_errors', { p_limit: 100 }),
  ]);
  if (p.error) {
    $('gate').hidden = false; $('app').hidden = true;
    $('auth').innerHTML = /not allowed/.test(p.error.message)
      ? '<p>الصفحة دي لصاحب برنامج Tablix Pharma بس.</p><a class="btn primary" href="./index.html">ارجع للوحة</a>'
      : `<p class="err">${esc(arabicError(p.error).message)}</p><p class="note">لو لسه ماطبقتش تحديث قاعدة البيانات 013، طبّقه الأول.</p>`;
    return;
  }
  ROWS = p.data; CFG = c.data?.[0] || {};
  $('gate').hidden = true; $('app').hidden = false;
  $('cTrial').value = CFG.trial_days ?? 14; $('cGrace').value = CFG.grace_days ?? 7; $('cPrice').value = CFG.price_month ?? 0;
  $('cBranch').value = CFG.price_branch ?? 0; $('cPhone').value = CFG.support_phone ?? ''; $('cPay').value = CFG.pay_note ?? '';
  renderPlans();
  renderList();
  loadUsage();
  $('errors').innerHTML = (e.data || []).map((x) => `<tr><td class="n">${esc(new Date(x.at).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}</td><td>${esc(x.page)}</td><td class="name" title="${esc(x.stack || '')}">${esc(x.message)}</td><td class="n">${esc(x.version || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">مفيش أخطاء.</td></tr>';
}

// Counts only: who really uses the app (admin_usage). An older server without it: the box stays empty.
async function loadUsage() {
  const r = await SESS.client.rpc('admin_usage');
  if (r.error || !r.data?.totals) { $('usageBox').hidden = true; return; }
  const t = r.data.totals;
  $('usageTiles').innerHTML = `<div class="tile"><span class="k">شغالين آخر 7 أيام</span><span class="v">${fmt(t.active_7d)}</span><span class="s">من ${fmt(t.pharmacies)} صيدلية</span></div>
    <div class="tile"><span class="k">شغالين آخر 30 يوم</span><span class="v">${fmt(t.active_30d)}</span></div>
    <div class="tile"><span class="k">فواتير آخر 30 يوم</span><span class="v">${fmt(t.receipts_30d)}</span></div>
    <div class="tile"><span class="k">حسابات</span><span class="v">${fmt(t.accounts)}</span></div>`;
  const when = (v) => (v ? new Date(v).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) : '—');
  $('usage').innerHTML = r.data.pharmacies.map((x) => `<tr><td><b>${esc(x.name)}</b></td><td class="n">${fmt(x.accounts)}</td><td class="n">${fmt(x.signed_in_30d)}</td><td class="n">${fmt(x.receipts_7d)}</td><td class="n">${fmt(x.receipts_30d)}</td><td class="n">${fmt(x.purchases_30d)}</td><td class="n">${fmt(x.items)}</td><td>${when(x.last_activity)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">مفيش صيدليات.</td></tr>';
}

const stateOf = (r) => subscriptionState(r.status ? r : null, CFG, TODAY);
function renderList() {
  const q = $('q').value.trim().toLowerCase();
  const f = $('fStatus').value;
  const list = ROWS.filter((r) => !q || `${r.name} ${r.owner_email || ''} ${r.owner_phone || ''}`.toLowerCase().includes(q))
    .filter((r) => !f || (f === 'due' ? ['warn', 'expired', 'locked'].includes(stateOf(r).level) && r.status !== 'suspended' : r.status === f));
  const paying = ROWS.filter((r) => r.status === 'active' && stateOf(r).level !== 'locked');
  const monthly = paying.reduce((a, r) => a + monthlyPrice(CFG, r.branches || 1, r.price_month), 0);
  $('tiles').innerHTML = `<div class="tile acc"><span class="k">صيدليات</span><span class="v">${fmt(ROWS.length)}</span></div>
    <div class="tile"><span class="k">في التجربة</span><span class="v">${fmt(ROWS.filter((r) => r.status === 'trial' && stateOf(r).level !== 'locked').length)}</span></div>
    <div class="tile"><span class="k">بيدفعوا</span><span class="v">${fmt(paying.length)}</span><span class="s">حوالي ${fmt(monthly)} ج في الشهر</span></div>
    <div class="tile warn"><span class="k">خلص أو قرب يخلص</span><span class="v">${fmt(ROWS.filter((r) => ['warn', 'expired', 'locked'].includes(stateOf(r).level) && r.status !== 'suspended').length)}</span></div>`;
  $('list').innerHTML = list.map((r) => {
    const st = stateOf(r);
    const [label, cls] = STATUS[r.status] || ['من غير اشتراك', 'warn'];
    const until = r.status === 'trial' ? r.trial_ends : r.status === 'active' ? r.paid_until : null;
    return `<tr><td class="name"><button class="linkbtn name-open" type="button" data-detail="${esc(r.pharmacy_id)}">${esc(r.name)}</button><span class="cat">${fmt(r.branches || 1)} فرع · ${fmt(r.employees)} موظف · من ${esc(new Date(r.created_at).toLocaleDateString('ar-EG'))}</span></td>
      <td data-label="صاحبها">${esc(r.owner_email || '')}${r.owner_phone ? `<span class="cat" dir="ltr"><a href="https://wa.me/${esc(normalizeEgPhone(r.owner_phone) || '')}" target="_blank" rel="noopener">${esc(r.owner_phone)}</a> · واتساب</span>` : '<span class="cat">من غير رقم</span>'}</td>
      <td data-label="الحالة">${r.plan ? `<span class="pill ok">${esc(readPlans(CFG.plans)[r.plan]?.name || r.plan)}</span> ` : ''}<span class="pill ${st.level === 'locked' ? 'crit' : st.level === 'expired' ? 'crit' : cls}">${label}${st.level === 'locked' ? ' · مقفول' : st.level === 'expired' ? ' · خلص' : ''}</span></td>
      <td class="n" data-label="لحد">${until ? esc(until) : '—'}${st.days != null && st.level !== 'locked' ? `<span class="cat">${st.level === 'expired' ? `سماح ${st.days} يوم` : `فاضل ${st.days} يوم`}</span>` : ''}</td>
      <td class="n" data-label="نشاط آخر 30 يوم">${fmt(r.sales_30d)} فاتورة${r.last_sale ? `<span class="cat">آخر بيع ${esc(new Date(r.last_sale).toLocaleDateString('ar-EG'))}</span>` : ''}</td>
      <td class="n" data-label="السعر">${fmt(monthlyPrice(CFG, r.branches || 1, r.price_month))}</td>
      <td><button class="btn" type="button" data-edit="${esc(r.pharmacy_id)}">عدّل</button></td></tr>`;
  }).join('') || '<tr><td colspan="7" class="muted">مفيش صيدليات.</td></tr>';
}

// The plans editor: one block per plan (name, prices, features, limits).
function renderPlans() {
  const P = readPlans(CFG.plans);
  $('plansBox').innerHTML = Object.entries(P).map(([id, p]) => `<fieldset class="card stack" data-plan="${id}"><legend><b>${esc(id)}</b></legend><div class="grid2">
    <label>الاسم<input data-f="name" maxlength="40" value="${esc(p.name)}"></label>
    <label>السعر في الشهر<input data-f="price_month" type="number" min="0" step="1" value="${p.price_month}"></label>
    <label>السعر في السنة<input data-f="price_year" type="number" min="0" step="1" value="${p.price_year}"></label>
    <label>أقصى عدد فروع<input data-f="max_branches" type="number" min="1" step="1" value="${p.max_branches}"></label>
    <label>أقصى عدد حسابات<input data-f="max_users" type="number" min="1" step="1" value="${p.max_users}"></label></div>
    <div>${FEATURES.map(([k, label]) => `<label class="checkline"><input type="checkbox" data-feat="${k}" ${p.features.includes(k) ? 'checked' : ''}> ${esc(label)}</label>`).join('')}</div></fieldset>`).join('');
  $('ePlan').innerHTML = `<option value="">من غير باقة (كل حاجة)</option>${Object.entries(P).map(([id, p]) => `<option value="${id}">${esc(p.name)}</option>`).join('')}`;
}
async function savePlans(e) {
  e.preventDefault();
  const plans = {};
  for (const box of $('plansBox').querySelectorAll('[data-plan]')) {
    const v = (f) => box.querySelector(`[data-f="${f}"]`).value;
    plans[box.dataset.plan] = { name: v('name'), price_month: +v('price_month'), price_year: +v('price_year'), max_branches: +v('max_branches'), max_users: +v('max_users'),
      features: [...box.querySelectorAll('[data-feat]:checked')].map((x) => x.dataset.feat) };
  }
  $('plansMsg').textContent = 'لحظة…';
  const { error } = await SESS.client.rpc('admin_set_plans', { p_plans: plans });
  $('plansMsg').textContent = error ? arabicError(error).message : 'اتحفظ.';
  if (!error) await load();
}

// One pharmacy, opened from its name: how to reach it and how it uses the app (counts and totals only).
const day = (v) => (v ? new Date(v).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const ROLE = { owner: 'صاحب الصيدلية', partner: 'شريك', device: 'جهاز', pharmacist: 'صيدلي', accountant: 'محاسب', stock: 'مسؤول مخزون' };
async function openDetail(id) {
  const row = ROWS.find((r) => r.pharmacy_id === id); if (!row) return;
  $('dName').textContent = row.name;
  $('dBody').innerHTML = '<p class="note">لحظة…</p>';
  $('detailDlg').showModal();
  const { data: d, error } = await SESS.client.rpc('admin_pharmacy_detail', { p_pharmacy: id });
  if (error) { $('dBody').innerHTML = `<p class="err">${esc(arabicError(error).message)}</p>`; return; }
  const wa = normalizeEgPhone(d.pharmacy.owner_phone);
  const st = stateOf(row), [label] = STATUS[row.status] || ['من غير اشتراك'];
  const sub = d.subscription || {};
  const item = (k, v) => `<dt>${k}</dt><dd>${v}</dd>`;
  $('dBody').innerHTML = `
    <div class="row">${wa ? `<a class="btn primary" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">واتساب</a><a class="btn" href="tel:${esc(d.pharmacy.owner_phone)}">اتصال</a>` : '<span class="pill warn">من غير رقم موبايل</span>'}
      ${d.owner_email ? `<a class="btn" href="mailto:${esc(d.owner_email)}">إيميل</a>` : ''}<button class="btn" type="button" data-edit="${esc(id)}">عدّل الاشتراك</button></div>
    <h4>التواصل</h4><dl>${item('صاحبها', esc(d.owner_email || '—'))}${item('الموبايل', d.pharmacy.owner_phone ? `<span dir="ltr">${esc(d.pharmacy.owner_phone)}</span>` : '—')}${item('آخر دخول لصاحبها', day(d.owner_last_sign_in))}${item('اتسجلت', day(d.pharmacy.created_at))}</dl>
    <h4>الاشتراك</h4><dl>${item('الحالة', `${esc(label)}${st.text ? ` · ${esc(st.text)}` : ''}`)}${item('التجربة لحد', esc(sub.trial_ends || '—'))}${item('مدفوع لحد', esc(sub.paid_until || '—'))}${item('السعر في الشهر', `${fmt(monthlyPrice(CFG, d.branches.length || 1, sub.price_month))} ج`)}${sub.note ? item('ملاحظة', esc(sub.note)) : ''}</dl>
    <h4>الصيدلية</h4><dl>${item('الفروع', `${fmt(d.branches.length)}: ${d.branches.map(esc).join('، ')}`)}${item('الحسابات', Object.entries(d.roles).map(([r, n]) => `${esc(ROLE[r] || r)} ${fmt(n)}`).join(' · ') || '—')}${item('الموظفين (بالكود)', fmt(d.employees))}${item('الأصناف', fmt(d.items))}${item('آخر رفع بيانات', d.last_snapshot ? `${day(d.last_snapshot.created_at)} (${fmt(d.last_snapshot.item_count)} صنف)` : '—')}${item('آخر نسخة احتياطية', d.last_backup ? `${day(d.last_backup.created_at)} · ${esc(d.last_backup.status)}` : '—')}</dl>
    <h4>النشاط</h4><dl>${item('فواتير آخر 30 يوم', `${fmt(d.sales_30d.receipts)} (منها ${fmt(d.sales_30d.returns)} مرتجع)`)}${item('مبيعات آخر 30 يوم', `${fmt(d.sales_30d.sold)} ج`)}${item('مرتجعات آخر 30 يوم', `${fmt(d.sales_30d.returned)} ج`)}${item('طلبيات آخر 30 يوم', fmt(d.purchases_30d))}${item('كل الفواتير', `${fmt(d.sales_all.receipts)} · ${fmt(d.sales_all.sold)} ج`)}${item('أول بيع / آخر بيع', `${day(d.sales_all.first_sale)} / ${day(d.sales_all.last_sale)}`)}${item('أخطاء آخر 30 يوم', d.errors_30d.n ? `${fmt(d.errors_30d.n)} (آخرها ${day(d.errors_30d.last)})` : 'مفيش')}</dl>
    <p class="note">أرقام وإجماليات بس: من غير أسماء عملاء أو مرضى أو أصناف أو تفاصيل فواتير.</p>`;
}

function openEdit(id) {
  EDIT = ROWS.find((r) => r.pharmacy_id === id); if (!EDIT) return;
  $('eName').textContent = EDIT.name;
  $('eStatus').value = EDIT.status || 'trial';
  $('eTrial').value = EDIT.trial_ends || ''; $('ePaid').value = EDIT.paid_until || '';
  $('ePlan').value = EDIT.plan || '';
  $('ePrice').value = EDIT.price_month ?? ''; $('eNote').value = EDIT.note || ''; $('eMsg').textContent = '';
  showFields();
  $('editDlg').showModal();
}
function showFields() {
  const s = $('eStatus').value;
  $('eTrialWrap').hidden = s !== 'trial';
  $('ePaidWrap').hidden = s !== 'active'; $('eAdd').hidden = s !== 'active';
}
async function saveEdit(e) {
  e.preventDefault();
  const s = $('eStatus').value;
  if (s === 'active' && !$('ePaid').value) { $('eMsg').textContent = 'اكتب مدفوع لحد إمتى، أو دوس «زوّد».'; return; }
  if (s === 'trial' && !$('eTrial').value) { $('eMsg').textContent = 'اكتب التجربة لحد إمتى.'; return; }
  $('eMsg').textContent = 'لحظة…';
  const { error } = await SESS.client.rpc('admin_set_subscription', {
    p_pharmacy: EDIT.pharmacy_id, p_status: s, p_trial_ends: $('eTrial').value || null, p_paid_until: $('ePaid').value || null,
    p_price: $('ePrice').value === '' ? null : +$('ePrice').value, p_note: $('eNote').value, p_plan: $('ePlan').value || null,
  });
  if (error) { $('eMsg').textContent = arabicError(error).message; return; }
  $('editDlg').close();
  $('msg').textContent = `اتحفظ: ${EDIT.name}.`;
  await load();
}
async function saveConfig(e) {
  e.preventDefault();
  $('cfgMsg').textContent = 'لحظة…';
  const { error } = await SESS.client.rpc('admin_set_config', {
    p_trial_days: +$('cTrial').value, p_grace_days: +$('cGrace').value, p_price_month: +$('cPrice').value, p_price_branch: +$('cBranch').value,
    p_pay_note: $('cPay').value.trim(), p_support_phone: $('cPhone').value.trim(),
  });
  $('cfgMsg').textContent = error ? arabicError(error).message : 'اتحفظ.';
  if (!error) await load();
}

async function boot() {
  try { SESS = await getSession(); } catch (err) { $('auth').innerHTML = `<p class="err">${esc(err.message)}</p>`; return; }
  if (SESS.mode === 'local' || SESS.local) { $('auth').innerHTML = '<p>إدارة الاشتراكات للنسخة الأونلاين بس.</p>'; return; }
  if (SESS.mode === 'signed-out') return renderSignIn($('auth'), boot);
  $('who').textContent = SESS.user?.email || '';
  await load();
}

{
  $('q').addEventListener('input', renderList);
  $('fStatus').addEventListener('change', renderList);
  $('list').addEventListener('click', (e) => { const d = e.target.closest('[data-detail]'); if (d) return openDetail(d.dataset.detail); const b = e.target.closest('[data-edit]'); if (b) openEdit(b.dataset.edit); });
  $('dBody').addEventListener('click', (e) => { const b = e.target.closest('[data-edit]'); if (b) { $('detailDlg').close(); openEdit(b.dataset.edit); } });
  $('dClose').addEventListener('click', () => $('detailDlg').close());
  $('eStatus').addEventListener('change', showFields);
  $('eAdd').addEventListener('click', (e) => { const b = e.target.closest('[data-add]'); if (b) $('ePaid').value = extendPaid($('ePaid').value, +b.dataset.add, TODAY); });
  $('editForm').addEventListener('submit', saveEdit);
  $('eCancel').addEventListener('click', () => $('editDlg').close());
  $('cfgForm').addEventListener('submit', saveConfig);
  $('plansForm').addEventListener('submit', savePlans);
  boot();
}
