const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-chars!!';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-chars!';

const fake = require('./helpers/fakeSupabase').install();
const { initSocket } = require('../src/socket');
const messenger = require('../src/services/messenger.service');
const app = require('../src/app');

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [MINE, THEIRS] = [1, 2].map(uuid);
const [ADMIN, TEACHER, OTHER, STUDENT] = [30, 31, 32, 33].map(uuid);
const [WORK, FOREIGN, LOOSE] = [10, 11, 12].map(uuid);
const [QUESTION, FOREIGN_QUESTION] = [20, 21].map(uuid);
const [LESSON, FOREIGN_LESSON] = [40, 41].map(uuid);
const [SUB, FOREIGN_SUB, GROUP] = [50, 51, 60].map(uuid);
const roles = { [ADMIN]: 'admin', [TEACHER]: 'teacher', [OTHER]: 'teacher', [STUDENT]: 'student' };

const seed = () => ({
  profiles: Object.entries(roles).map(([id, role]) => ({ id, role, full_name: `Tên ${role}`, email: `${id}@x.vn`, is_active: true })),
  classes: [{ id: MINE, name: 'A', teacher_id: TEACHER }, { id: THEIRS, name: 'B', teacher_id: OTHER }],
  class_students: [{ id: uuid(70), class_id: MINE, student_id: STUDENT }],
  assignments: [
    { id: WORK, class_id: MINE, title: 'Của tôi' },
    { id: FOREIGN, class_id: THEIRS, title: 'Lớp khác', created_by: OTHER },
    { id: LOOSE, class_id: null, title: 'Chưa gắn lớp', created_by: TEACHER },
  ],
  assignment_questions: [
    { id: QUESTION, assignment_id: WORK, question_text: 'cũ' },
    { id: FOREIGN_QUESTION, assignment_id: FOREIGN, question_text: 'cũ' },
  ],
  lessons: [{ id: LESSON, class_id: MINE, title: 'Bài' }, { id: FOREIGN_LESSON, class_id: THEIRS, title: 'Bài' }],
  submissions: [
    { id: SUB, assignment_id: WORK, student_id: STUDENT, status: 'graded' },
    { id: FOREIGN_SUB, assignment_id: FOREIGN, student_id: STUDENT, status: 'graded' },
  ],
  messenger_group_members: [{ id: uuid(61), group_id: GROUP, user_id: STUDENT }],
});

let server;
let io;
let base;
const call = async (method, url, as, body) => {
  const token = jwt.sign({ id: as, role: roles[as] }, process.env.JWT_ACCESS_SECRET);
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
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

describe('teachers work only on their own classes', () => {
  it('blocks edits and grades of another class', async () => {
    const calls = [
      ['PUT', `/assignments/${FOREIGN}`, { title: 'x' }],
      ['POST', `/assignments/${FOREIGN}/questions`, { question_text: 'x' }],
      ['POST', `/assignments/${FOREIGN}/questions/bulk`, { questions: [{ question_text: 'x' }] }],
      ['PUT', `/assignments/${FOREIGN}/questions/sync`, { questions: [{ question_text: 'x' }] }],
      // Mượn số bài của mình để sửa câu của lớp khác
      ['PUT', `/assignments/${WORK}/questions/${FOREIGN_QUESTION}`, { question_text: 'x' }],
      ['DELETE', `/assignments/${WORK}/questions/${FOREIGN_QUESTION}`],
      ['POST', '/assignments', { title: 'x', class_id: THEIRS }],
      ['PUT', `/assignments/${WORK}`, { class_id: THEIRS }],
      ['PUT', `/lessons/${FOREIGN_LESSON}`, { title: 'x' }],
      ['POST', '/lessons', { title: 'x', class_id: THEIRS }],
      ['POST', '/templates/lessons/apply', { template_ids: [LESSON], class_id: THEIRS }],
      ['POST', '/templates/assignments/apply', { template_ids: [WORK], class_id: THEIRS }],
      ['POST', `/lesson-bundles/${uuid(9)}/apply`, { class_id: THEIRS }],
      ['GET', `/submissions/assignment/${FOREIGN}`],
      ['GET', `/submissions/gradebook/${THEIRS}`],
      ['GET', `/submissions/${FOREIGN_SUB}`],
    ];
    for (const [method, url, body] of calls) {
      assert.equal((await call(method, url, TEACHER, body)).status, 403, `${method} ${url}`);
    }
    assert.deepEqual(fake.table('assignment_questions').map((q) => q.question_text), ['cũ', 'cũ']);
  });

  it('keeps their own work and the admin working', async () => {
    const calls = [
      ['PUT', `/assignments/${WORK}`, { title: 'x' }], ['PUT', `/assignments/${LOOSE}`, { title: 'x', class_id: MINE }],
      ['PUT', `/assignments/${WORK}/questions/${QUESTION}`, { question_text: 'x' }],
      ['PUT', `/lessons/${LESSON}`, { title: 'x', class_id: MINE }],
      ['GET', `/submissions/assignment/${WORK}`], ['GET', `/submissions/gradebook/${MINE}`], ['GET', `/submissions/${SUB}`],
    ];
    for (const [method, url, body] of calls) {
      assert.equal((await call(method, url, TEACHER, body)).status, 200, `${method} ${url}`);
    }
    assert.equal((await call('POST', '/assignments', TEACHER, { title: 'Mới', class_id: MINE })).status, 201);
    assert.equal((await call('PUT', `/assignments/${FOREIGN}`, ADMIN, { title: 'x' })).status, 200);
    assert.equal((await call('GET', `/submissions/${SUB}`, STUDENT)).status, 200);
    assert.equal((await call('PUT', `/assignments/${uuid(99)}`, TEACHER, { title: 'x' })).status, 404);
  });

  it('keeps centre money and student accounts with the admin', async () => {
    const urls = [
      '/finances', '/finances/summary', '/finances/export/excel', '/dashboard/stats', '/dashboard/recent-activity',
      '/tuition/invoices', `/tuition/invoices/${uuid(9)}`, `/tuition/students/${STUDENT}/ledger`,
    ];
    for (const url of urls) assert.equal((await call('GET', url, TEACHER)).status, 403, url);
    assert.equal((await call('PUT', `/students/${STUDENT}`, TEACHER, { email: 'x@x.vn' })).status, 403);
    assert.equal((await call('GET', '/finances', ADMIN)).status, 200);
  });
});

describe('lists', () => {
  it('counts every question even past the 1000 row cap', async () => {
    for (let i = 0; i < 1200; i += 1) fake.table('assignment_questions').push({ id: uuid(1000 + i), assignment_id: LOOSE });
    const { data } = await call('GET', '/assignments', ADMIN);
    assert.equal(data.find((a) => a.id === LOOSE).question_count, 1200);
  });

  it('pages through rows created at the same moment without gaps', async () => {
    fake.reset({ profiles: Array.from({ length: 250 }, (_, i) => ({ id: uuid(250 - i), role: 'student', created_at: 'x' })) });
    const pages = await Promise.all([1, 2, 3].map((page) => call('GET', `/students?limit=100&page=${page}`, ADMIN)));
    assert.equal(pages[0].pagination.totalPages, 3);
    assert.deepEqual(pages.flatMap((p) => p.data.map((s) => s.id)), Array.from({ length: 250 }, (_, i) => uuid(i + 1)));
  });

  it('search accepts commas and brackets', async () => {
    const res = await call('GET', `/students?search=${encodeURIComponent('Tên, (student)')}`, ADMIN);
    assert.equal(res.status, 200);
  });
});

describe('chat', () => {
  it('only members enter a group room or show as typing in it', async () => {
    const connect = (user) => {
      const socket = Object.assign(new EventEmitter(), {
        user, rooms: new Set(), sent: [], join: (r) => socket.rooms.add(r), leave: (r) => socket.rooms.delete(r),
        to: (r) => ({ emit: (e) => socket.sent.push([r, e]) }),
      });
      io.sockets.listeners('connection')[0](socket);
      return socket;
    };
    const settle = () => new Promise((r) => { setTimeout(r, 20); });
    const room = `messenger_group:${GROUP}`;
    const [member, stranger, guest] = [connect({ id: STUDENT, role: 'student' }), connect({ id: OTHER, role: 'teacher' }), connect(undefined)];
    for (const s of [member, stranger, guest]) s.emit('join:messenger_group', GROUP);
    await settle();
    assert.deepEqual([member, stranger, guest].map((s) => s.rooms.has(room)), [true, false, false]);
    for (const s of [member, stranger, guest]) s.emit('messenger_group:typing', { group_id: GROUP, is_typing: true });
    assert.deepEqual([member, stranger, guest].map((s) => s.sent.length), [1, 0, 0]);
  });

  it('opens a long chat at the newest messages, oldest first', async () => {
    fake.table('messenger_group_messages').push(...Array.from({ length: 510 }, (_, i) => ({
      id: uuid(i), group_id: GROUP, user_id: STUDENT, content: i, created_at: String(i).padStart(4, '0'),
    })));
    const rows = await messenger.getMessages(GROUP, STUDENT);
    assert.deepEqual([rows.length, rows[0].content, rows.at(-1).content], [500, 10, 509]);
  });

  it('students find people by name and never receive an email', async () => {
    const find = async (as, q) => (await call('GET', `/social/members/search?q=${q}`, as)).data;
    const seen = [await find(STUDENT, 'teacher'), await messenger.listContacts(STUDENT, 'student')];
    assert.ok(seen.every((list) => list.length > 0));
    assert.doesNotMatch(JSON.stringify(seen), /@x\.vn/);
    assert.deepEqual(await find(STUDENT, 'x.vn'), []);
    assert.match(JSON.stringify(await find(TEACHER, 'teacher')), /@x\.vn/);
  });
});
