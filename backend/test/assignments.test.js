const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-chars!!';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-chars!';

const fake = require('./helpers/fakeSupabase').install();
const socket = require('../src/socket');
const events = [];
socket.emitNotification = (event, data) => events.push({ event, data });
const app = require('../src/app');

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [CLASS, OTHER_CLASS] = [1, 2].map(uuid);
const [OPEN, DRAFT, FOREIGN] = [10, 11, 12].map(uuid);
const [TEACHER, MEMBER, OUTSIDER] = [30, 31, 32].map(uuid);
const [MCQ, ESSAY] = [40, 41].map(uuid);
const roles = { [TEACHER]: 'teacher', [MEMBER]: 'student', [OUTSIDER]: 'student' };

const essay = { id: ESSAY, assignment_id: OPEN, question_type: 'essay', correct_answer: 'BAI-MAU', options: null, points: 5, order_index: 1 };
const seed = () => ({
  profiles: Object.entries(roles).map(([id, role]) => ({ id, role, full_name: role, is_active: true })),
  classes: [{ id: CLASS, teacher_id: TEACHER }, { id: OTHER_CLASS, teacher_id: uuid(33) }],
  class_students: [{ id: uuid(50), class_id: CLASS, student_id: MEMBER }],
  assignments: [
    { id: OPEN, class_id: CLASS, title: 'Mở', is_published: true, total_points: 10 },
    { id: DRAFT, class_id: CLASS, title: 'Nháp', is_published: false, total_points: 10 },
    { id: FOREIGN, class_id: OTHER_CLASS, title: 'Lớp khác', is_published: true, total_points: 10 },
  ],
  assignment_questions: [
    {
      id: MCQ, assignment_id: OPEN, question_type: 'multiple_choice', correct_answer: 'A', points: 5, order_index: 0,
      options: [{ text: 'go', is_correct: true }, { text: 'goes', is_correct: false }],
    },
    essay,
  ],
  submissions: [],
  submission_answers: [],
});

let server;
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
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());
beforeEach(() => { fake.reset(seed()); events.length = 0; });

describe('assignment answers stay private', () => {
  it('students list only published assignments of their classes', async () => {
    const ids = (res) => res.data.map((a) => a.id).sort();
    assert.deepEqual(ids(await call('GET', '/assignments?is_published=false', MEMBER)), []);
    assert.deepEqual(ids(await call('GET', '/assignments', MEMBER)), [OPEN]);
    assert.deepEqual(ids(await call('GET', '/assignments', OUTSIDER)), []);
    assert.deepEqual(ids(await call('GET', '/assignments', TEACHER)), [OPEN, DRAFT, FOREIGN]);
  });

  it('students get the questions without the answers, teachers get both', async () => {
    const student = await call('GET', `/assignments/${OPEN}`, MEMBER);
    assert.deepEqual(student.data.questions[0].options, [{ text: 'go' }, { text: 'goes' }]);
    assert.doesNotMatch(JSON.stringify(student), /is_correct|correct_answer|BAI-MAU/);
    const teacher = await call('GET', `/assignments/${OPEN}`, TEACHER);
    assert.equal(teacher.data.questions[0].options[0].is_correct, true);
    assert.equal(teacher.data.questions[1].correct_answer, 'BAI-MAU');
  });

  it('students cannot open or start assignments that are not theirs', async () => {
    for (const [id, as] of [[OPEN, OUTSIDER], [DRAFT, MEMBER], [FOREIGN, MEMBER]]) {
      assert.equal((await call('GET', `/assignments/${id}`, as)).status, 404);
    }
    assert.equal((await call('POST', '/submissions/start', OUTSIDER, { assignment_id: OPEN })).status, 404);
    assert.equal(fake.table('submissions').length, 0);
  });

  it('still auto-grades a member', async () => {
    fake.table('assignment_questions').pop();
    const started = await call('POST', '/submissions/start', MEMBER, { assignment_id: OPEN });
    const done = await call('POST', `/submissions/${started.data.id}/submit`, MEMBER, {
      answers: [{ question_id: MCQ, selected_option_index: 0 }],
    });
    assert.equal(done.data.status, 'graded');
    assert.equal(done.data.score, 5);
  });

  it('a submission opens only for its owner and staff; the model answer waits for grading', async () => {
    const submission = { id: uuid(60), assignment_id: OPEN, student_id: MEMBER, status: 'submitted' };
    fake.table('submissions').push(submission);
    // DB giả không tự ghép bảng con có gợi ý khoá ngoại
    fake.hooks['submission_answers.select'] = () => ({
      data: [{ id: uuid(61), question_id: ESSAY, assignment_questions: { ...essay } }], error: null,
    });
    const open = (as) => call('GET', `/submissions/${submission.id}`, as);
    assert.equal((await open(OUTSIDER)).status, 404);
    assert.doesNotMatch(JSON.stringify(await open(MEMBER)), /BAI-MAU/);
    assert.match(JSON.stringify(await open(TEACHER)), /BAI-MAU/);
    fake.table('submissions')[0].status = 'graded';
    assert.match(JSON.stringify(await open(MEMBER)), /BAI-MAU/);
  });

  it('the class overview gives a student only their own scores', async () => {
    fake.table('classes')[0].name = 'Lớp A';
    fake.table('class_students').push({ id: uuid(51), class_id: CLASS, student_id: OUTSIDER });
    for (const [n, student_id, score] of [[70, MEMBER, 4], [71, OUTSIDER, 9]]) {
      fake.table('submissions').push({ id: uuid(n), assignment_id: OPEN, student_id, status: 'graded', score });
    }
    const overview = async (as) => (await call('GET', `/classes/${CLASS}/overview`, as)).data;

    const mine = await overview(MEMBER);
    assert.deepEqual(mine.gradeMatrix.map((row) => [row.student.id, row.scores[OPEN].score]), [[MEMBER, 4]]);
    assert.equal(mine.stats.avg_score, '4.0');
    assert.deepEqual(mine.assignments.map((a) => a.id), [OPEN]);

    const staff = await overview(TEACHER);
    assert.deepEqual(staff.gradeMatrix.map((row) => row.scores[OPEN].score).sort(), [4, 9]);
    assert.equal(staff.assignments.length, 2);
  });

  it('broadcasts no assignment content', async () => {
    const question = { question_text: 'x', question_type: 'essay', correct_answer: 'BAI-MAU' };
    const created = await call('POST', '/assignments', TEACHER, { title: 'Mới', class_id: CLASS, questions: [question] });
    await call('PUT', `/assignments/${created.data.id}`, TEACHER, { title: 'Sửa', questions: [question] });
    assert.deepEqual(events.map((e) => e.event), ['assignment:created', 'assignment:updated']);
    for (const { data } of events) assert.deepEqual(Object.keys(data), ['id', 'class_id']);
  });
});
