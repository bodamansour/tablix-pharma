// Attendance store backed by Supabase — same interface as createLocalStore().
const MESSAGES = {
  'wrong pin': 'الكود غلط.',
  'PIN already used': 'الكود ده مستخدم لموظف تاني. اختار كود تاني.',
  'PIN must be 4-6 digits': 'الكود لازم يبقى من 4 لـ 6 أرقام.',
  'name required': 'اكتب اسم الموظف.',
  'owner phone required': 'اكتب رقم موبايلك (واتساب) عشان نقدر نتواصل معاك.',
  'invalid mobile number': 'رقم الموبايل مش صحيح. اكتبه 11 رقم يبدأ بـ 01، زي 01012345678.',
  'not allowed': 'الحساب ده ملوش صلاحية للخطوة دي.',
  'invalid code': 'كود الدعوة غلط أو اتستخدم أو انتهى.',
  'too many attempts': 'جربت أكواد غلط كتير. استنى ساعة وجرب تاني، أو اطلب كود جديد من صاحب الصيدلية.',
  'return more than sold': 'المرتجع أكتر من اللي اتباع في الفاتورة (أو اترجع منها قبل كده).',
  'receipt not found': 'فاتورة البيع اللي المرتجع منها مش موجودة.',
  // The server's checks on a cashier receipt (src/sale-rules.js).
  'PIN secret missing': 'السيرفر محتاج إعداد (كود الكاشير). كلّم الدعم.',
  'needs a manager approval': 'المرتجع من غير فاتورة محتاج موافقة مدير.',
  'may not approve returns': 'الموظف ده مش مسموح له يوافق على المرتجع. صاحب الصيدلية يقدر يسمح له من «الحضور والانصراف».',
  'approver must be another employee': 'الموافقة لازم تبقى من موظف تاني غير الكاشير.',
  'cashier must sign in with their PIN again': 'الكاشير لازم يدخل برقمه السري تاني على الجهاز ده.',
  'cashier must sign in with their PIN': 'الكاشير لازم يدخل برقمه السري الأول.',
  'approval not for this': 'الموافقة دي مش لنفس المرتجع. اطلب موافقة جديدة.',
  'already approved differently': 'المرتجع ده اتوافق عليه قبل كده ببيانات مختلفة.',
  'insufficient stock': 'الرصيد على السيرفر مش كفاية للصنف ده (البيع بعد ما الرصيد يخلص ممنوع في الفرع ده). ظبط الرصيد أو سجّل الطلبية اللي وصلت الأول.',
  'backup key missing': 'النسخ على السيرفر مش متفعّلة لسه (محتاجة إعداد).',
  'too many backups this hour': 'عملت نسخ كتير الساعة دي. استنى شوية.',
  'receipt number already used': 'رقم الفاتورة ده اتسجل قبل كده لفاتورة تانية.',
  'sale total does not match its lines': 'إجمالي الفاتورة مش مطابق للأصناف والخصم.',
  'return price more than sold': 'سعر الصنف في المرتجع أكبر من سعره في فاتورة البيع.',
  'refund more than paid': 'المبلغ المرتجع أكبر من اللي العميل دفعه في الأصناف دي.',
  'return item not on the receipt': 'الصنف ده مش في فاتورة البيع.',
  'return credit to another customer': 'مرتجع الآجل لازم يرجع على حساب نفس العميل اللي اشترى.',
  'a return without a receipt needs a reason': 'المرتجع من غير فاتورة محتاج سبب.',
  'sale time in the future': 'وقت الفاتورة بعد الوقت الحالي: ظبط ساعة الجهاز.',
  'credit needs a customer': 'الآجل محتاج عميل.',
  'paid less than the amount due': 'المدفوع أقل من المطلوب.',
  'paid does not match the amount due': 'المدفوع مش مطابق للمطلوب.',
  'discount more than': 'الخصم أكبر من قيمة الأصناف.',
  'bad sale': 'بيانات الفاتورة ناقصة أو غلط.',
  'sale paid missing': 'بيانات الفاتورة ناقصة أو غلط.',
  'sale total missing': 'بيانات الفاتورة ناقصة أو غلط.',
  'must not be negative': 'إجمالي الفاتورة مينفعش يبقى بالسالب.',
  'must not be positive': 'المرتجع لازم يبقى بالسالب.',
  'credit more than the total': 'الآجل أكبر من إجمالي الفاتورة.',
  'fully on the account': 'فاتورة الآجل لازم تبقى كلها على حساب العميل.',
  'not signed in': 'لازم تسجّل دخول الأول.',
  'unknown branch': 'الفرع ده مش موجود في الصيدلية.',
  'row-level security': 'الحساب ده ملوش صلاحية للخطوة دي.',
  'snapshot too large': 'الملف كبير أوي. ارفع فترة أقصر من المبيعات.',
  'shows signs of tampering': 'مش هينفع: السجل فيه علامات تلاعب (سطر اتغير، أو آخره اتمسح، أو نسخة R2 مش مطابقة). الأدلة متسابة زي ما هي والختم واقف لحد ما تتراجع. كلّم صاحب البرنامج.',
  'audit anchor recovery required': 'ختم السجل واقف لحد ما المالك يرجّع نسخة R2.',
  'already in sync': 'الختم سليم ومتزامن؛ مفيش حاجة تترجّع.',
  'complete the audit verification': 'افحص السجل كله الأول (زرار «اتأكد»)، وبعدها جرّب تاني.',
};
export function arabicError(err) {
  const m = String(err?.message ?? err ?? '');
  for (const [k, v] of Object.entries(MESSAGES)) if (m.includes(k)) return new Error(v);
  if (/fetch|network/i.test(m)) return new Error('مفيش اتصال بالنت. جرّب تاني.');
  return new Error('حصلت مشكلة. جرّب تاني، ولو اتكررت قولّنا.');
}
const must = ({ data, error }) => { if (error) throw arabicError(error); return data; };

export function createSupabaseStore(client, pharmacyId) {
  const rec = (r) => ({ ...r, check_in: new Date(r.check_in), check_out: r.check_out ? new Date(r.check_out) : null });
  return {
    kind: 'supabase',
    async listEmployees() {
      return must(await client.from('employees')
        .select('id, name, shift_start, shift_end, work_days, grace_minutes, active, can_approve_returns, created_at')
        .eq('pharmacy_id', pharmacyId).order('created_at'))
        .map((e) => ({ ...e, shift_start: e.shift_start.slice(0, 5), shift_end: e.shift_end.slice(0, 5) }));
    },
    async addEmployee({ name, pin, shift_start = '09:00', shift_end = '17:00', work_days = [6, 0, 1, 2, 3, 4], grace_minutes = 15 }) {
      return must(await client.rpc('add_employee', {
        p_pharmacy: pharmacyId, p_name: name, p_pin: String(pin), p_shift_start: shift_start, p_shift_end: shift_end,
        p_work_days: work_days, p_grace: grace_minutes,
      }));
    },
    async updateEmployee(id, { pin, ...rest }) {
      if (pin !== undefined) must(await client.rpc('set_employee_pin', { p_employee: id, p_pin: String(pin) }));
      if (Object.keys(rest).length) must(await client.from('employees').update(rest).eq('id', id));
    },
    async clock(pin) {
      const [r] = must(await client.rpc('clock', { p_pharmacy: pharmacyId, p_pin: String(pin) }));
      return { name: r.employee_name, action: r.action, at: new Date(r.at) };
    },
    async records(from, to) {
      return must(await client.from('attendance').select('id, employee_id, check_in, check_out')
        .eq('pharmacy_id', pharmacyId).gte('check_in', from.toISOString()).lt('check_in', to.toISOString())
        .order('check_in')).map(rec);
    },
    async fixCheckout(recordId, date) {
      must(await client.from('attendance').update({ check_out: date.toISOString() }).eq('id', recordId));
    },
    async createInvite(role) { return must(await client.rpc('create_invite', { p_pharmacy: pharmacyId, p_role: role })); },
    async seedExample() { return false; },
  };
}
