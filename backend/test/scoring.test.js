const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-chars!!';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-chars!';

const fake = require('./helpers/fakeSupabase').install();
require('../src/socket').emitNotification = () => {};
const app = require('../src/app');
const { isOverdue, isLate } = require('../src/utils/deadline');

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [CLASS, QUIZ, MCQ, ESSAY, ADMIN, TEACHER, OTHER_TEACHER, STUDENT] = [1, 10, 20, 21, 30, 31, 32, 33].map(uuid);
const roles = { [ADMIN]: 'admin', [TEACHER]: 'teacher', [OTHER_TEACHER]: 'teacher', [STUDENT]: 'student' };
const mcq = {
  id: MCQ, assignment_id: QUIZ, question_text: 'I ___', question_type: 'multiple_choice', points: 5, order_index: 0,
  options: [{ text: 'go', is_correct: true }, { text: 'goes', is_correct: false }],
};
const essay = { id: ESSAY, assignment_id: QUIZ, question_text: 'Write', question_type: 'essay', points: 5, order_index: 1 };
const seed = () => ({
  profiles: Object.entries(roles).map(([id, role]) => ({ id, role, is_active: true, email: id })),
  classes: [{ id: CLASS, teacher_id: TEACHER }],
  class_students: [{ id: uuid(50), class_id: CLASS, student_id: STUDENT }],
  assignments: [{ id: QUIZ, class_id: CLASS, title: 'Quiz', is_published: true, total_points: 10 }],
  assignment_questions: [mcq],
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
const start = () => call('POST', '/submissions/start', STUDENT, { assignment_id: QUIZ });
const submit = (id, option = 0) => call('POST', `/submissions/${id}/submit`, STUDENT, {
  answers: [{ question_id: MCQ, selected_option_index: option }],
});
const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

before(async () => {
  server = app.listen(0);
  await new Promise((r) => { server.once('listening', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());
beforeEach(() => fake.reset(seed()));

describe('scores cannot be gamed or lost', () => {
  it('starting while the first attempt is being submitted gives no second attempt', async () => {
    for (let round = 0; round < 40; round += 1) {
      fake.reset(seed());
      const { data } = await start();
      await Promise.all([
        submit(data.id, 1),
        ...Array.from({ length: 12 }, (_, k) => new Promise((r) => { setTimeout(r, k / 4); }).then(start)),
      ]);
      assert.deepEqual(fake.table('submissions').map((s) => [s.id, s.status]), [[data.id, 'graded']]);
    }
  });

  it('retakes stop at the limit', async () => {
    Object.assign(fake.table('assignments')[0], { allow_retake: true, max_attempts: 2 });
    for (let n = 0; n < 2; n += 1) assert.equal((await submit((await start()).data.id)).status, 200);
    assert.equal((await start()).status, 403);
  });

  it('only one of several simultaneous submits counts', async () => {
    const { data } = await start();
    const results = await Promise.all([submit(data.id), submit(data.id), submit(data.id)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409]);
  });

  it('answers saved on one device survive a blank submit from another', async () => {
    const { data } = await start();
    const save = (answers, as = STUDENT) => call('PUT', `/submissions/${data.id}/draft`, as, { answers });
    assert.equal((await save([{ question_id: MCQ, selected_option_index: 1 }])).status, 200);
    assert.equal((await save([
      { question_id: MCQ, selected_option_index: 0, score: 99, is_correct: true }, { question_id: ESSAY, answer_text: 'x' }, null,
    ])).status, 200);
    assert.equal(fake.table('submission_answers').length, 1);
    assert.equal(fake.table('submission_answers')[0].score, undefined);
    assert.equal((await start()).data.saved_answers[0].selected_option_index, 0);
    assert.equal((await call('GET', `/submissions/${data.id}`, STUDENT)).status, 404);

    const done = await call('POST', `/submissions/${data.id}/submit`, STUDENT, {
      answers: [{ question_id: MCQ, answer_text: null, selected_option_index: null }],
    });
    assert.equal(done.data.score, 5);
    assert.equal((await save([{ question_id: MCQ, selected_option_index: 1 }])).status, 409);
    assert.equal(fake.table('submission_answers')[0].selected_option_index, 0);
  });

  it('nobody can save into another student\'s work', async () => {
    fake.table('submissions').push({ id: uuid(60), assignment_id: QUIZ, student_id: uuid(99), status: 'in_progress' });
    const res = await call('PUT', `/submissions/${uuid(60)}/draft`, STUDENT, { answers: [{ question_id: MCQ, selected_option_index: 0 }] });
    assert.equal(res.status, 404);
    assert.equal(fake.table('submission_answers').length, 0);
  });

  it('a whole class behind one address can sign in, guessing one account is still blocked', async () => {
    const login = async (email) => (await call('POST', '/auth/login', STUDENT, { email, password: 'sai' })).status;
    for (let n = 0; n < 40; n += 1) assert.notEqual(await login(`hs${n}@mau.test`), 429);
    const tries = [];
    for (let n = 0; n < 11; n += 1) tries.push(await login('Dich@mau.test'));
    assert.deepEqual([tries[9] === 429, tries[10]], [false, 429]);
  });

  it('work handed in after the time limit waits for the teacher', async () => {
    fake.table('assignments')[0].time_limit_minutes = 10;
    const { data } = await start();
    fake.table('submissions')[0].started_at = ago(10.5);
    assert.equal((await submit(data.id)).data.status, 'graded');

    fake.reset(seed());
    fake.table('assignments')[0].time_limit_minutes = 10;
    const late = await start();
    fake.table('submissions')[0].started_at = ago(300);
    assert.ok((await start()).data.elapsed_seconds >= 18000);
    const done = await submit(late.data.id);
    assert.equal(done.data.status, 'submitted');
    assert.equal(done.data.score, undefined);
    assert.equal((await call('GET', `/submissions/assignment/${QUIZ}`, TEACHER)).data[0].is_late, true);
    const accepted = await call('POST', `/submissions/${late.data.id}/grade`, TEACHER, { answer_grades: [] });
    assert.equal(accepted.data.score, 5);
  });

  it('an overdue assignment cannot be started, but started work can still be handed in', async () => {
    const { data } = await start();
    fake.table('assignments')[0].due_date = '2026-01-01T00:00:00+00:00';
    assert.equal((await start()).data.id, data.id);
    assert.equal((await submit(data.id)).data.status, 'submitted');
    fake.table('submissions').length = 0;
    assert.equal((await start()).status, 403);
  });

  it('a date-only deadline lasts until midnight in Vietnam', () => {
    const quiz = { due_date: '2026-12-25T00:00:00+00:00' };
    assert.equal(isOverdue(quiz, Date.parse('2026-12-25T23:59:00+07:00')), false);
    assert.equal(isOverdue(quiz, Date.parse('2026-12-26T00:00:00+07:00')), true);
    assert.equal(isOverdue({ due_date: null }), false);
    assert.equal(isLate({ due_date: null }, { started_at: ago(9999), submitted_at: ago(0) }), false);
  });

  it('saving the assignment mid-exam keeps the answers', async () => {
    fake.table('assignment_questions').push(essay);
    const { data } = await start();
    const saved = await call('PUT', `/assignments/${QUIZ}`, TEACHER, {
      title: 'Tên mới',
      questions: [{ ...mcq, id: MCQ }, { ...mcq, id: MCQ }, { id: 'q_1', question_text: 'Mới', question_type: 'essay' }],
    });
    assert.equal(saved.status, 200);
    const ids = fake.table('assignment_questions').map((q) => q.id);
    assert.equal(ids.length, 3);
    assert.equal(new Set(ids).size, 3);
    assert.ok(ids.includes(MCQ) && !ids.includes(ESSAY) && !ids.includes('q_1'));
    await submit(data.id);
    assert.equal(fake.table('submissions')[0].auto_score, 5);
  });

  it('grading stays within each question, the class teacher and handed-in work', async () => {
    fake.table('assignment_questions').push(essay);
    const { data } = await start();
    const grade = (as, list) => call('POST', `/submissions/${data.id}/grade`, as, { answer_grades: list });
    assert.equal((await grade(TEACHER, [])).status, 400);
    await submit(data.id);
    const answer = (question) => fake.table('submission_answers').find((a) => a.question_id === question);
    for (const score of [500, 5.5, -1, null, '5']) {
      assert.equal((await grade(TEACHER, [{ answer_id: answer(ESSAY).id, score }])).status, 400);
    }
    assert.equal((await grade(TEACHER, [{ answer_id: answer(MCQ).id, score: 5 }])).status, 400);
    assert.equal((await grade(OTHER_TEACHER, [{ answer_id: answer(ESSAY).id, score: 4 }])).status, 403);
    assert.equal(answer(ESSAY).score, null);
    assert.equal((await grade(TEACHER, [{ answer_id: answer(ESSAY).id, score: 4 }])).data.score, 9);
    assert.equal((await grade(ADMIN, [])).data.score, 9);
  });
});
