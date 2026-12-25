const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fake = require('./helpers/fakeSupabase').install();
const store = require('../src/services/battleStore.service');

const mc = (n, more) => ({
  id: `q${n}`, assignment_id: 'bai', question_type: 'multiple_choice', question_text: `<p>She&nbsp;___ ${n} &amp; you</p>`,
  options: [{ text: 'go', is_correct: false }, { text: 'goes', is_correct: true }], ...more,
});
beforeEach(() => fake.reset({
  profiles: ['a', 'b'].map((id) => ({ id, full_name: `Bạn ${id}`, email: id, shop_points_balance: 10, shop_points_earned: 10 })),
  assignments: [
    { id: 'bai', title: 'Unit 3', assignment_type: 'mixed', created_by: 'gv', is_published: true },
    { id: 'toeic', title: 'Nghe', assignment_type: 'toeic_listening', created_by: 'gv' },
    { id: 'khac', title: 'Của người khác', assignment_type: 'mixed', created_by: 'gv2' },
  ],
  assignment_questions: Array.from({ length: 6 }, (_, i) => mc(i)),
  student_point_ledger: [],
  battle_matches: [],
}));

const match = (points = 900) => ({
  hostId: 'gv', title: 'Unit 3', winner: 0,
  players: [{ id: 'a', name: 'Tên', team: 0, points, correct: 12 }, { id: 'b', name: 'Tên', team: 1, points: 0, correct: 0 }],
});

test('chỉ nhận câu trắc nghiệm rõ ràng, không cần tranh hay tiếng', () => {
  assert.deepEqual(store.toBattleQuestion(mc(1)), { q: 'She ___ 1 & you', a: 'goes', wrong: ['go'], why: null });
  const o = (...list) => ({ options: list.map(([text, is_correct]) => ({ text, is_correct })) });
  for (const bad of [
    { question_type: 'essay' }, { file_url: 'x.png' }, { youtube_url: 'x' }, { question_text: ' ' }, { question_text: '<img src="x"> Đây là gì?' },
    { options: null }, { options: ['A', 'B'] }, o(['a', true]), o(['a', true], ['b', true]), o(['a', false], ['b', false]),
    o(['a', true], ['a', false]), o(['a', true], ['b'], ['c'], ['d'], ['e']), o(['a', true], ['b'.repeat(81), false]),
  ]) assert.equal(store.toBattleQuestion(mc(1, bad)), null, JSON.stringify(bad));
});

test('giáo viên chỉ thấy và dùng được bài mình soạn, thiếu câu thì không dùng được', async () => {
  assert.deepEqual(await store.listSets('gv'), [{ id: 'bai', title: 'Unit 3', published: true, count: 6 }]);
  assert.equal((await store.loadSet('gv', 'bai')).questions.length, 6);
  assert.equal(await store.loadSet('gv2', 'bai'), null);
  fake.table('assignment_questions').pop();
  assert.equal(await store.loadSet('gv', 'bai'), null);
});

test('mỗi ngày nhận tối đa 30 sao, sổ sao khớp số dư', async () => {
  const stars = [];
  for (let i = 0; i < 3; i += 1) stars.push((await store.saveMatch(match())).get('a'));
  assert.deepEqual(stars, [15, 15, 0]);
  assert.equal(fake.table('profiles')[0].shop_points_balance, 40);
  assert.equal(fake.table('profiles')[1].shop_points_balance, 10);
  assert.deepEqual(fake.table('student_point_ledger').map((r) => [r.delta, r.balance_after, r.reason]), [[15, 25, 'battle'], [15, 40, 'battle']]);
});

test('sao hôm qua không tính vào hôm nay', async () => {
  fake.table('student_point_ledger').push({ student_id: 'a', delta: 30, reason: 'battle', created_at: new Date(Date.now() - 25 * 36e5).toISOString() });
  assert.equal((await store.saveMatch(match())).get('a'), 15);
});

test('chưa có bảng lưu trận thì báo lỗi và không cộng sao', async () => {
  fake.hooks['battle_matches.insert'] = () => ({ data: null, error: new Error('không có bảng') });
  await assert.rejects(store.saveMatch(match()));
  assert.equal(fake.table('profiles')[0].shop_points_balance, 10);
});

test('lịch sử chỉ của người mở phòng, không chép tên vào kết quả', async () => {
  await store.saveMatch(match());
  assert.ok(!JSON.stringify(fake.table('battle_matches')).includes('Tên'));
  const [m] = await store.history('gv');
  assert.deepEqual(m.players[0], { team: 0, points: 900, correct: 12, name: 'Bạn a' });
  assert.deepEqual(await store.history('gv2'), []);
});
