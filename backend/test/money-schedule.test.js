const { describe, it, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-chars!!';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-chars!';
process.env.BCRYPT_SALT_ROUNDS = '4';

const fake = require('./helpers/fakeSupabase').install();
const tuition = require('../src/services/tuition.service');
const payroll = require('../src/services/teacherPayroll.service');
const finances = require('../src/services/finances.service');
const dashboard = require('../src/services/dashboard.service');
const schedules = require('../src/services/schedules.service');
const classes = require('../src/services/classes.service');
const requests = require('../src/services/enrollmentRequests.service');
const students = require('../src/services/students.service');
const auth = require('../src/services/auth.service');

const many = (n, row) => Array.from({ length: n }, (_, i) => ({ id: `r${String(i).padStart(5, '0')}`, ...row }));
const invoice = (over) => ({
  id: 'i1', student_id: 's1', class_id: 'c1', total: 100, subtotal: 100, discount: 0, paid_amount: 0, balance: 100,
  status: 'unpaid', period_start: '2026-05-01', period_end: '2026-05-31', ...over,
});
const at = (iso) => mock.timers.enable({ apis: ['Date'], now: new Date(iso) });

beforeEach(() => fake.reset({}));
afterEach(() => mock.timers.reset());

describe('học phí', () => {
  it('cộng đủ khi có hơn 1000 hóa đơn, 1000 lượt thu', async () => {
    fake.reset({
      tuition_invoices: many(1200, { student_id: 's1', class_id: 'c1', total: 10, paid_amount: 4, balance: 6, status: 'partial' }),
      tuition_payments: many(1200, { amount: 4, paid_at: '2026-05-10T03:00:00.000Z' }),
      classes: [{ id: 'c1', name: 'A' }],
      class_students: many(1200, { class_id: 'c1' }).map((r) => ({ ...r, student_id: r.id })),
    });
    assert.equal((await tuition.getReceivablesReport({})).summary.total_outstanding, 7200);
    assert.equal((await tuition.getStudentsReceivables({})).summary.total_outstanding, 7200);
    assert.equal((await tuition.getRevenueReport({})).total, 4800);
    assert.equal((await tuition.getClassesSummary({}))[0].enrolled_count, 1200);
  });

  it('tính ngày thu theo giờ Việt Nam', async () => {
    // 23:30 ngày 31/05 và 00:30 ngày 01/06 giờ Việt Nam
    fake.reset({ tuition_payments: [
      { id: 'p1', amount: 1, paid_at: '2026-05-31T16:30:00.000Z' },
      { id: 'p2', amount: 10, paid_at: '2026-05-31T17:30:00.000Z' },
    ] });
    assert.equal((await tuition.getRevenueReport({ start_date: '2026-06-01', end_date: '2026-06-30' })).total, 10);
    assert.deepEqual((await tuition.getRevenueReport({})).by_month.map((m) => m.month), ['2026-05', '2026-06']);
  });

  it('không tính hóa đơn đã hủy vào nợ của học sinh', async () => {
    fake.reset({ tuition_invoices: [invoice(), invoice({ id: 'i2', status: 'cancelled', total: 900 })] });
    const ledger = await tuition.getStudentLedger('s1');
    assert.equal(ledger.summary.total_outstanding, 100);
    assert.equal(ledger.invoices.length, 2);
  });

  const generate = (cls, invoices, month) => {
    fake.reset({
      classes: [{ id: 'c1', name: 'A', fee_amount: 100, start_date: '2026-01-01', ...cls }],
      class_students: [{ id: 'e1', class_id: 'c1', student_id: 's1', enrollment_date: '2026-01-01' }],
      tuition_invoices: invoices,
    });
    return tuition.generateInvoicesForClass('c1', month, 'admin');
  };

  it('trọn gói chỉ thu một lần, dù bấm sinh ở tháng khác', async () => {
    assert.equal((await generate({ fee_policy: 'per_class' }, [invoice()], '2026-06')).created_count, 0);
  });

  it('theo tháng: bỏ qua tháng đã nằm trong hóa đơn nhiều tháng và lớp đã kết thúc', async () => {
    const long = invoice({ period_end: '2026-07-31' });
    assert.equal((await generate({ fee_policy: 'monthly' }, [long], '2026-06')).created_count, 0);
    assert.equal((await generate({ fee_policy: 'monthly' }, [long], '2026-08')).created_count, 1);
    assert.equal((await generate({ fee_policy: 'monthly', end_date: '2026-07-31' }, [], '2026-08')).created_count, 0);
  });

  it('hai người cùng thu một hóa đơn không thu dư', async () => {
    fake.reset({ tuition_invoices: [invoice()] });
    await Promise.allSettled([1, 2].map(() => tuition.recordPayment('i1', { amount: 100 }, 'admin')));
    const sum = (name) => fake.table(name).reduce((n, r) => n + r.amount, 0);
    assert.ok(sum('tuition_payments') <= 100);
    assert.equal(sum('finances'), sum('tuition_payments'));
  });

  it('thu một lần vẫn ghi đủ hóa đơn và sổ', async () => {
    fake.reset({ tuition_invoices: [invoice()] });
    await tuition.recordPayment('i1', { amount: 100, paid_at: '2026-05-31T17:30:00.000Z' }, 'admin');
    assert.equal(fake.table('tuition_payments').length, 1);
    assert.equal(fake.table('finances')[0].payment_date, '2026-06-01');
  });

  it('chặn giảm giá quá học phí, sửa tổng tiền thì trạng thái đổi theo', async () => {
    fake.reset({ tuition_invoices: [invoice({ paid_amount: 60, balance: 40, status: 'partial' })] });
    await assert.rejects(tuition.updateInvoice('i1', { discount: 150 }), { statusCode: 400 });
    await tuition.updateInvoice('i1', { discount: 40 });
    assert.equal(fake.table('tuition_invoices')[0].status, 'paid');
    await tuition.updateInvoice('i1', { discount: 0 });
    assert.equal(fake.table('tuition_invoices')[0].status, 'partial');
  });
});

describe('thu chi và lương', () => {
  it('cộng đủ hơn 1000 giao dịch, bỏ giao dịch đã hủy', async () => {
    at('2026-05-31T18:00:00.000Z'); // 01:00 ngày 01/06 giờ Việt Nam
    fake.reset({ finances: [
      ...many(1200, { type: 'income', amount: 2, payment_date: '2026-06-01', status: 'completed' }),
      { id: 'x', type: 'income', amount: 999, payment_date: '2026-06-01', status: 'cancelled' },
    ] });
    assert.equal((await finances.getSummary()).total_income, 2400);
    assert.equal((await finances.getAllForExport({})).length, 1201);
    const stats = await dashboard.getStats();
    assert.equal(stats.monthly_income, 2400);
    assert.equal(stats.revenueChart[5].income, 2400);
  });

  const pay = { id: 'p1', class_id: 'c1', teacher_id: 't1', session_id: 'b1', status: 'pending', amount: 50 };

  it('bấm trả lương hai lần chỉ chi một lần', async () => {
    fake.reset({ teacher_pay_entries: [pay] });
    const done = await Promise.allSettled([1, 2].map(() => payroll.payEntry('p1', {}, 'admin')));
    assert.equal(done.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(fake.table('finances').length, 1);
    assert.equal(fake.table('teacher_pay_entries')[0].finance_id, fake.table('finances')[0].id);
  });

  it('ghi sổ lỗi thì khoản lương trở lại chờ trả', async () => {
    fake.reset({ teacher_pay_entries: [pay] });
    fake.hooks['finances.insert'] = () => ({ data: null, error: { message: 'mất mạng' } });
    await assert.rejects(payroll.payEntry('p1', {}, 'admin'));
    assert.equal(fake.table('teacher_pay_entries')[0].status, 'pending');
  });

  const session = (teacherId) => ({
    class_sessions: [{ id: 'b1', class_id: 'c1', session_date: '2026-05-10', status: 'completed' }],
    classes: [{ id: 'c1', name: 'A', teacher_id: teacherId, teacher_pay_policy: 'per_session', teacher_pay_amount: 50 }],
    attendance_records: [{ id: 'a1', session_id: 'b1', profile_id: 't1', role: 'teacher', status: 'absent' }],
    teacher_pay_entries: [pay],
  });

  it('sửa giáo viên thành vắng thì bỏ khoản chưa trả, không đụng giáo viên cũ', async () => {
    fake.reset(session('t1'));
    await payroll.syncPayEntryForSession('b1', 'admin');
    assert.equal(fake.table('teacher_pay_entries').length, 0);
    fake.reset(session('t2'));
    await payroll.syncPayEntryForSession('b1', 'admin');
    assert.equal(fake.table('teacher_pay_entries').length, 1);
  });

  it('lương trọn lớp: kỳ giao nhau không sinh lần nữa', async () => {
    fake.reset({ classes: [{ id: 'c1', name: 'A', teacher_id: 't1', teacher_pay_policy: 'per_class', teacher_pay_amount: 50 }] });
    await payroll.generateEntries({ from: '2026-05-01', to: '2026-05-10' }, 'admin');
    await payroll.generateEntries({ from: '2026-05-01', to: '2026-05-11' }, 'admin');
    assert.equal(fake.table('teacher_pay_entries').length, 1);
  });
});

describe('lịch học', () => {
  const slot = { day_of_week: 1, start_time: '08:00', end_time: '09:30', room_id: 'p1' };
  const seed = (oldEnd) => fake.reset({
    facilities: [{ id: 'p1', name: 'P1' }],
    classes: [
      { id: 'old', name: 'Cũ', teacher_id: 't1', start_date: '2026-01-01', end_date: oldEnd },
      { id: 'new', name: 'Mới', teacher_id: 't1', start_date: '2026-06-01', end_date: null },
    ],
    schedules: [{ id: 'k1', class_id: 'old', is_active: true, ...slot }],
  });

  it('lớp đã kết thúc không giữ phòng và giáo viên, lớp còn học thì có', async () => {
    seed('2026-05-31');
    assert.ok((await schedules.create({ class_id: 'new', ...slot })).id);
    seed('2026-06-30');
    await assert.rejects(schedules.create({ class_id: 'new', ...slot }), { statusCode: 409, message: /P1/ });
  });

  it('chặn giờ ngược, và chặn bật lại ca bị trùng', async () => {
    seed('2026-06-30');
    await assert.rejects(
      schedules.create({ class_id: 'new', ...slot, end_time: '07:00' }), { statusCode: 400 },
    );
    fake.table('schedules').push({ id: 'k2', class_id: 'new', is_active: false, ...slot });
    await assert.rejects(schedules.update('k2', { is_active: true }), { statusCode: 409 });
    assert.equal(await schedules.update('khong-co', { is_active: true }), null);
  });

  it('khóa dài hơn một năm vẫn đủ số buổi', async () => {
    seed('2026-05-31');
    const made = await schedules.bulkCreate({
      ...slot, class_id: 'new', days_of_week: [1], start_date: '2026-06-01', sessions_count: 60,
    });
    assert.equal(made.end_date, '2027-07-19');
  });

  it('ngày cuối vẫn là đang học', async () => {
    at('2026-05-31T05:00:00.000Z');
    seed('2026-05-31');
    const status = async () => (await classes.getAll({})).data.find((c) => c.id === 'old').status;
    assert.equal(await status(), 'active');
    mock.timers.setTime(Date.parse('2026-05-31T17:30:00.000Z'));
    assert.equal(await status(), 'completed');
  });
});

describe('học sinh', () => {
  it('lớp không giới hạn sĩ số nhận thêm học sinh', async () => {
    fake.reset({ classes: [{ id: 'c1', name: 'A', max_students: null }] });
    assert.equal((await classes.addStudentsBatch('c1', ['s1', 's2'])).added, 2);
    assert.ok((await requests.create({ class_id: 'c1', student_id: 's3' }, { id: 'a', role: 'admin' })).id);
  });

  it('email nhập viết hoa vẫn đăng nhập được, kể cả tài khoản cũ', async () => {
    await students.create({ full_name: 'Lan', email: ' Lan@Mail.com ', password: 'mat-khau' });
    assert.ok((await auth.login('Lan@mail.com', 'mat-khau')).accessToken);
    fake.table('profiles').push({
      id: 'old', email: 'Cu@Mail.com', role: 'student', is_active: true, password_hash: bcrypt.hashSync('mat-khau', 4),
    });
    assert.ok((await auth.login('Cu@Mail.com', 'mat-khau')).accessToken);
  });

  it('làm lại nhiều lượt vẫn đếm một bài đã nộp', async () => {
    fake.reset({
      class_students: [{ id: 'e1', class_id: 'c1', student_id: 's1' }],
      assignments: ['b1', 'b2'].map((id) => ({ id, class_id: 'c1', is_published: true })),
      submissions: many(3, { student_id: 's1', assignment_id: 'b1', status: 'submitted' }),
    });
    const { stats } = await dashboard.getStudentDashboard('s1');
    assert.equal(stats.completed_assignments, 1);
    assert.equal(stats.todo_assignments, 1);
  });
});
