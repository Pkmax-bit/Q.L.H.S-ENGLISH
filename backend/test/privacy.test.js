const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-chars!!';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-chars!';

const fake = require('./helpers/fakeSupabase').install();
const { initSocket, emitNotification } = require('../src/socket');
const app = require('../src/app');

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [CLASS, OTHER_CLASS, SESSION, MY_INVOICE, THEIR_INVOICE] = [1, 2, 3, 4, 5].map(uuid);
const [TEACHER, ME, MATE] = [30, 31, 32].map(uuid);
const roles = { [TEACHER]: 'teacher', [ME]: 'student', [MATE]: 'student' };
const pay = { teacher_id: TEACHER, teacher_pay_policy: 'per_session', teacher_pay_amount: 987654 };

const seed = () => ({
  profiles: Object.entries(roles).map(([id, role]) => ({ id, role, full_name: `Tên ${id}`, email: `${id}@x.vn`, phone: `09${id.slice(-2)}`, is_active: true })),
  classes: [{ id: CLASS, name: 'A', ...pay }, { id: OTHER_CLASS, name: 'B', ...pay }],
  class_students: [ME, MATE].map((student_id, i) => ({ id: uuid(50 + i), class_id: CLASS, student_id, status: 'active' })),
  class_sessions: [{ id: SESSION, class_id: CLASS, session_date: '2026-01-05', start_time: '18:00', review_content: 'Bài 1', review_students: 'MATE-hay-nghi' }],
  attendance_records: [ME, MATE].map((profile_id, i) => ({ id: uuid(60 + i), session_id: SESSION, profile_id, role: 'student', status: 'present', note: `ghi-chu-${i}` })),
  tuition_invoices: [
    { id: MY_INVOICE, student_id: ME, class_id: CLASS, total: 100, paid_amount: 0 },
    { id: THEIR_INVOICE, student_id: MATE, class_id: CLASS, total: 200, paid_amount: 0 },
  ],
});

let server;
let io;
let base;
const call = async (url, as) => {
  const token = jwt.sign({ id: as, role: roles[as] }, process.env.JWT_ACCESS_SECRET);
  const res = await fetch(base + url, { headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, ...(await res.json()) };
};

before(async () => {
  server = app.listen(0);
  await new Promise((r) => { server.once('listening', r); });
  io = initSocket(server);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => io.close());
beforeEach(() => fake.reset(seed()));

describe('students cannot read other people\'s records', () => {
  it('blocks finance, people and centre-wide lists', async () => {
    const urls = [
      '/finances', '/finances/summary', '/finances/export/excel', `/finances/${uuid(9)}`,
      '/students', '/students/export/excel', `/students/${MATE}`, `/students/${MATE}/classes`,
      '/teachers', '/teachers/export/excel', `/teachers/${TEACHER}`, `/teachers/${TEACHER}/classes`, `/teachers/${TEACHER}/schedule`,
      '/dashboard/stats', '/dashboard/recent-activity', `/classes/${CLASS}/students`,
      `/tuition/classes/${CLASS}/fee-projection`, `/tuition/students/${MATE}/ledger`, `/attendance/students/${MATE}/summary`,
    ];
    for (const url of urls) assert.equal((await call(url, ME)).status, 403, url);
  });

  it('still lets teachers read the lists they use', async () => {
    for (const url of ['/students', '/teachers', `/classes/${CLASS}/students`, `/attendance/students/${MATE}/summary`]) {
      assert.equal((await call(url, TEACHER)).status, 200, url);
    }
  });

  it('shows a student only their own tuition and attendance', async () => {
    const list = await call(`/tuition/invoices?student_id=${MATE}`, ME);
    assert.deepEqual(list.data.map((i) => i.id), [MY_INVOICE]);
    assert.equal((await call(`/tuition/invoices/${MY_INVOICE}`, ME)).status, 200);
    assert.equal((await call(`/tuition/invoices/${THEIR_INVOICE}`, ME)).status, 404);
    assert.equal((await call(`/tuition/students/${ME}/ledger`, ME)).data.invoices.length, 1);
    assert.equal((await call(`/attendance/students/${ME}/summary`, ME)).data.summary.total, 1);
  });

  it('sends only the student\'s own row, without teacher pay', async () => {
    const pages = [
      await call(`/attendance/sessions/${SESSION}`, ME), await call('/attendance/sessions', ME),
      await call(`/classes/${CLASS}/overview`, ME), await call(`/classes/${CLASS}`, ME), await call('/classes', ME),
    ];
    for (const page of pages) {
      assert.equal(page.status, 200);
      assert.doesNotMatch(JSON.stringify(page.data), new RegExp(`${MATE}|MATE-hay-nghi|ghi-chu-1|987654|teacher_pay`));
    }
    assert.deepEqual(pages[0].data.students.map((s) => s.profile_id), [ME]);
    assert.equal(pages[2].data.stats.student_count, 2);
    assert.equal((await call(`/classes/${OTHER_CLASS}`, ME)).status, 404);

    const sheet = (await call(`/attendance/sessions/${SESSION}`, TEACHER)).data;
    assert.equal(sheet.students.length, 2);
    assert.equal(sheet.review_fields.review_students, 'MATE-hay-nghi');
  });

  it('sends live notifications to staff unless a room is named', () => {
    const sent = [];
    const { to } = io;
    io.to = (room) => ({ emit: (event) => sent.push([room, event]) });
    emitNotification('finance:created', { amount: 1 });
    emitNotification('booking:message', {}, 'booking_thread:1');
    io.to = to;
    assert.deepEqual(sent, [['staff', 'finance:created'], ['booking_thread:1', 'booking:message']]);
  });
});
