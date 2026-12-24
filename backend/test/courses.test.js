const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-chars!!';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-chars!';
process.env.BCRYPT_SALT_ROUNDS = '4';

const fake = require('./helpers/fakeSupabase').install();
const app = require('../src/app');
const { slugify } = require('../src/services/courses.service');

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CLASS = uuid(1);
const OTHER_CLASS = uuid(2);
const COURSE = uuid(10);
const [PREVIEW, PAID, DRAFT, FOREIGN] = [20, 21, 22, 23].map(uuid);
const [ADMIN, TEACHER, MEMBER, OUTSIDER] = [30, 31, 32, 33].map(uuid);

const lesson = (id, class_id, is_published, order_index) => ({
  id, class_id, is_published, order_index, title: `Bài ${order_index}`, content: `NOI-DUNG-${order_index}`,
});
const person = (id, role, email) => ({ id, role, email, full_name: email, is_active: true });

const seed = () => ({
  classes: [
    { id: CLASS, name: 'Lớp A', teacher_id: TEACHER, max_students: 3, start_date: '2027-01-05' },
    { id: OTHER_CLASS, name: 'Lớp B', teacher_id: TEACHER, max_students: 3 },
  ],
  lessons: [
    lesson(PREVIEW, CLASS, true, 1), lesson(PAID, CLASS, true, 2),
    lesson(DRAFT, CLASS, false, 3), lesson(FOREIGN, OTHER_CLASS, true, 4),
  ],
  courses: [{
    id: COURSE, slug: 'ielts', title: 'IELTS', price: 1500000, status: 'published', class_id: CLASS,
    preview_lesson_ids: [PREVIEW, DRAFT, FOREIGN], outcomes: ['Nói tốt'], sort_order: 0,
  }],
  profiles: [
    person(ADMIN, 'admin', 'admin@x.vn'), person(TEACHER, 'teacher', 'teacher@x.vn'),
    person(MEMBER, 'student', 'member@x.vn'), person(OUTSIDER, 'student', 'outsider@x.vn'),
  ],
  class_students: [{ id: uuid(40), class_id: CLASS, student_id: MEMBER }],
});

let server;
let base;
const call = async (method, url, { as, body, headers = {} } = {}) => {
  const role = { [ADMIN]: 'admin', [TEACHER]: 'teacher' }[as] || 'student';
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(as && { Authorization: `Bearer ${jwt.sign({ id: as, role }, process.env.JWT_ACCESS_SECRET)}` }),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, ...(await res.json()) };
};
const customer = (extra) => ({ full_name: 'Nguyễn An', phone: '0912 345 678', email: 'An@Gmail.com', ...extra });
const order = (options = {}) => call('POST', '/api/courses/ielts/orders', { body: customer(), ...options });
const orderId = (code) => fake.table('course_orders').find((o) => o.code === code).id;
const confirm = (id) => call('POST', `/api/course-admin/orders/${id}/confirm`, { as: ADMIN, body: {} });
const enrolled = (studentId) => fake.table('class_students').filter((r) => r.student_id === studentId).length;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => { server.once('listening', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  fake.reset(seed());
  process.env.COURSE_BANK_ID = 'VCB';
  process.env.COURSE_BANK_ACCOUNT_NO = '0011';
  process.env.COURSE_BANK_ACCOUNT_NAME = 'TRUNG TAM';
});

describe('khóa học', () => {
  it('sinh slug từ tiếng Việt', () => {
    assert.equal(slugify('  Tiếng Anh Đỉnh Cao: Giao Tiếp & Phát Âm! '), 'tieng-anh-dinh-cao-giao-tiep-phat-am');
    assert.equal(slugify('日本'), '');
    assert.equal(slugify(null), '');
  });

  it('admin tạo khóa: tự sinh slug, trùng slug trả 409, đăng bán phải có lớp', async () => {
    const make = (body) => call('POST', '/api/course-admin/courses', { as: ADMIN, body });
    const first = await make({ title: 'Phát Âm Chuẩn', slug: '', price: 500000 });
    assert.equal(first.status, 201);
    assert.equal(first.data.slug, 'phat-am-chuan');
    assert.equal((await make({ title: 'Phát âm chuẩn' })).status, 409);
    assert.equal((await make({ title: 'Khác', status: 'published' })).status, 400);
    assert.equal((await make({ title: 'Khác', price: -1 })).status, 400);

    const url = `/api/course-admin/courses/${first.data.id}`;
    assert.equal((await call('PUT', url, { as: ADMIN, body: { status: 'published' } })).status, 400);
    const saved = await call('PUT', url, { as: ADMIN, body: { status: 'published', class_id: CLASS } });
    assert.equal(saved.data.class_name, 'Lớp A');
    assert.equal(saved.data.slug, 'phat-am-chuan');
    assert.equal((await call('GET', '/api/course-admin/courses', { as: MEMBER })).status, 403);
  });

  it('không xóa được khóa đã có đơn', async () => {
    const remove = () => call('DELETE', `/api/course-admin/courses/${COURSE}`, { as: ADMIN });
    fake.hooks['courses.delete'] = () => ({ data: null, error: { code: '23503', message: 'fk' } });
    assert.equal((await remove()).status, 409);
    delete fake.hooks['courses.delete'];
    assert.equal((await remove()).status, 200);
    assert.equal((await remove()).status, 404);
  });

  it('trang công khai không lộ khóa nháp, bài nháp hay nội dung bài', async () => {
    fake.table('courses').push({ ...seed().courses[0], id: uuid(11), slug: 'nhap', status: 'draft' });
    const list = await call('GET', '/api/courses');
    assert.deepEqual(list.data.map((c) => [c.slug, c.lesson_count, c.seats_left]), [['ielts', 2, 2]]);

    const detail = await call('GET', '/api/courses/ielts');
    assert.deepEqual(detail.data.lessons, [
      { id: PREVIEW, title: 'Bài 1', is_preview: true }, { id: PAID, title: 'Bài 2', is_preview: false },
    ]);
    assert.equal(detail.data.teacher_name, 'teacher@x.vn');
    assert.ok(!JSON.stringify(detail).includes('NOI-DUNG'));
    assert.equal((await call('GET', '/api/courses/nhap')).status, 404);
  });

  it('học thử chỉ mở đúng bài được chọn, đã publish và thuộc lớp của khóa', async () => {
    const status = async (id) => (await call('GET', `/api/courses/ielts/preview/${id}`)).status;
    assert.deepEqual(
      [await status(PREVIEW), await status(PAID), await status(DRAFT), await status(FOREIGN)],
      [200, 404, 404, 404],
    );
  });
});

describe('đặt mua', () => {
  it('giá lấy từ server, mã QR không chứa thông tin khách', async () => {
    const res = await order({ body: customer({ amount: 1, status: 'paid' }) });
    assert.equal(res.status, 201);
    assert.equal(res.data.amount, 1500000);
    assert.equal(res.data.status, 'pending');
    assert.equal(
      res.data.payment.qr_url,
      `https://img.vietqr.io/image/VCB-0011-compact2.png?amount=1500000&addInfo=${res.data.code}`,
    );
  });

  it('không có payment khi thiếu cấu hình ngân hàng hoặc giá 0', async () => {
    process.env.COURSE_BANK_ACCOUNT_NO = '';
    assert.equal((await order()).data.payment, null);
    process.env.COURSE_BANK_ACCOUNT_NO = '0011';
    fake.table('courses')[0].price = 0;
    assert.equal((await order()).data.payment, null);
  });

  it('từ chối dữ liệu sai, khóa không bán và lớp hết chỗ', async () => {
    const invalid = await order({ body: customer({ phone: '12', email: 'x' }) });
    assert.equal(invalid.status, 400);
    assert.deepEqual(invalid.data.errors.map((e) => e.split(' ')[0]), ['phone', 'email']);
    assert.equal((await order({ body: customer({ phone: '+84912345678' }) })).status, 201);
    assert.equal((await order({ body: customer({ email: '%@gmail.com' }) })).status, 400);
    assert.equal((await order({ body: customer({ full_name: ' ' }) })).status, 400);
    assert.equal((await call('POST', '/api/courses/khong-co/orders', { body: customer() })).status, 404);
    fake.table('classes')[0].max_students = 1;
    assert.equal((await order()).status, 409);
  });

  it('khách gửi trùng thông tin nhận đơn mới, học viên đăng nhập nhận lại đơn của mình', async () => {
    const [a, b] = [await order(), await order()];
    assert.notEqual(a.data.code, b.data.code);
    assert.notEqual(a.data.access_token, b.data.access_token);

    const [c, d] = await Promise.all([order({ as: OUTSIDER }), order({ as: OUTSIDER })]);
    assert.equal(c.data.code, d.data.code);
    const mine = await call('GET', '/api/course-orders/mine', { as: OUTSIDER });
    assert.deepEqual(mine.data.map((o) => o.code), [c.data.code]);
  });

  it('xem lại đơn cần đúng token', async () => {
    const { data } = await order();
    const track = (token) => call('GET', `/api/course-orders/track/${data.code}`, {
      headers: token ? { 'X-Order-Token': token } : {},
    });
    assert.deepEqual((await track(data.access_token)).data, data);
    assert.equal((await track('sai')).status, 404);
    assert.equal((await track()).status, 404);
  });
});

describe('xác nhận đơn', () => {
  it('tạo tài khoản mới, ghi danh, ghi một khoản thu', async () => {
    const { data } = await order();
    const res = await confirm(orderId(data.code));
    assert.equal(res.status, 200);
    assert.equal(res.data.order.status, 'paid');
    assert.equal(res.data.student.email, 'an@gmail.com');

    const profile = fake.table('profiles').find((p) => p.id === res.data.student.id);
    assert.ok(await bcrypt.compare(res.data.temp_password, profile.password_hash));
    assert.equal(enrolled(profile.id), 1);
    const [income] = fake.table('finances');
    assert.equal(fake.table('finances').length, 1);
    assert.deepEqual(
      [income.type, income.category, income.amount, income.reference_id],
      ['income', 'Khóa học', 1500000, orderId(data.code)],
    );

    const summary = await call('GET', '/api/course-admin/summary', { as: ADMIN });
    assert.deepEqual(summary.data, {
      pending_orders: 0, paid_orders: 1, revenue_month: 1500000, revenue_total: 1500000, published_courses: 1,
    });
    const list = await call('GET', '/api/course-admin/orders?status=paid&search=nguyễn', { as: ADMIN });
    assert.equal(list.pagination.total, 1);
    assert.equal(list.data[0].course.slug, 'ielts');
    assert.equal(list.data[0].access_token, undefined);
  });

  it('tài khoản có sẵn thì không đổi mật khẩu, đã ở trong lớp (kể cả lớp đầy) vẫn thành công', async () => {
    const { data } = await order({ body: customer({ email: 'Member@x.vn' }) });
    fake.table('classes')[0].max_students = 1;
    const res = await confirm(orderId(data.code));
    assert.equal(res.status, 200);
    assert.equal(res.data.temp_password, null);
    assert.equal(res.data.student.id, MEMBER);
    assert.equal(enrolled(MEMBER), 1);
    assert.equal(fake.table('profiles').length, 4);
  });

  it('email của giáo viên/admin thì báo lỗi và đơn vẫn chờ', async () => {
    const { data } = await order({ body: customer({ email: 'teacher@x.vn' }) });
    assert.equal((await confirm(orderId(data.code))).status, 409);
    assert.equal(fake.table('course_orders')[0].status, 'pending');
  });

  it('bấm đôi chỉ sinh một khoản thu và một tài khoản', async () => {
    const id = orderId((await order()).data.code);
    const results = await Promise.all([confirm(id), confirm(id)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await confirm(id)).status, 409);
    assert.equal(fake.table('finances').length, 1);
    assert.equal(fake.table('profiles').length, 5);
  });

  it('lớp đầy: đơn vẫn chờ, không để lại tài khoản hay khoản thu, nới sĩ số thì xác nhận lại được', async () => {
    const id = orderId((await order()).data.code);
    fake.table('classes')[0].max_students = 1;
    assert.equal((await confirm(id)).status, 409);
    assert.equal(fake.table('course_orders')[0].status, 'pending');
    assert.equal(fake.table('profiles').length, 4);
    assert.equal(fake.table('finances').length, 0);

    fake.table('classes')[0].max_students = 5;
    const retry = await confirm(id);
    assert.equal(retry.status, 200);
    assert.ok(retry.data.temp_password);
  });

  it('lỗi khi ghi sổ thu thì gỡ cả ghi danh lẫn tài khoản vừa tạo', async () => {
    const id = orderId((await order()).data.code);
    fake.hooks['finances.insert'] = () => ({ data: null, error: { code: 'XX000', message: 'hỏng' } });
    assert.equal((await confirm(id)).status, 500);
    assert.equal(fake.table('course_orders')[0].status, 'pending');
    assert.equal(fake.table('course_orders')[0].confirming_at, null);
    assert.equal(fake.table('class_students').length, 1);
    assert.equal(fake.table('profiles').length, 4);
  });

  it('chỉ hủy được đơn đang chờ', async () => {
    const [a, b] = [orderId((await order()).data.code), orderId((await order()).data.code)];
    const cancel = (id) => call('POST', `/api/course-admin/orders/${id}/cancel`, { as: ADMIN, body: { admin_note: 'x' } });
    const done = await cancel(a);
    assert.deepEqual([done.data.status, done.data.admin_note], ['cancelled', 'x']);
    assert.equal((await confirm(a)).status, 409);
    await confirm(b);
    assert.equal((await cancel(b)).status, 409);
  });
});

describe('quyền xem bài', () => {
  const ids = async (as, query = '') => (await call('GET', `/api/lessons${query}`, { as })).data.map((l) => l.id).sort();
  const status = async (as, id) => (await call('GET', `/api/lessons/${id}`, { as })).status;

  it('học viên chỉ đọc bài đã publish của lớp mình', async () => {
    assert.deepEqual(await ids(MEMBER), [PREVIEW, PAID]);
    assert.deepEqual(await ids(MEMBER, `?class_id=${OTHER_CLASS}`), []);
    assert.deepEqual(await ids(MEMBER, '?is_published=false'), []);
    assert.deepEqual(await ids(OUTSIDER, `?class_id=${CLASS}`), []);
    assert.equal(await status(MEMBER, PAID), 200);
    assert.equal(await status(MEMBER, DRAFT), 404);
    assert.equal(await status(MEMBER, FOREIGN), 404);
    assert.equal(await status(OUTSIDER, PAID), 404);
  });

  it('admin và giáo viên vẫn thấy tất cả', async () => {
    for (const as of [ADMIN, TEACHER]) {
      assert.equal((await ids(as)).length, 4);
      assert.equal(await status(as, DRAFT), 200);
    }
  });

  it('overview: ngoài lớp trả 404, trong lớp không thấy bài nháp', async () => {
    const overview = (as) => call('GET', `/api/classes/${CLASS}/overview`, { as });
    assert.equal((await overview(OUTSIDER)).status, 404);
    assert.equal((await overview(MEMBER)).data.lessons.length, 2);
    assert.equal((await overview(TEACHER)).data.lessons.length, 3);
  });
});

it('CORS cho phép header X-Order-Token', async () => {
  const res = await fetch(`${base}/api/course-orders/track/KH1`, {
    method: 'OPTIONS',
    headers: {
      Origin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0],
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'x-order-token',
    },
  });
  assert.match(res.headers.get('access-control-allow-headers'), /X-Order-Token/);
});

it('CSP cho ảnh, âm thanh https/blob và iframe YouTube/Drive, không nới script', async () => {
  const csp = (await call('GET', '/api/courses')).headers.get('content-security-policy');
  assert.match(csp, /img-src 'self' data: blob: https:;/);
  assert.match(csp, /media-src 'self' blob: https:;/);
  assert.match(csp, /frame-src 'self' https:\/\/www\.youtube\.com[^;]*https:\/\/drive\.google\.com/);
  assert.match(csp, /script-src 'self';/);
});
