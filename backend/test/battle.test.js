const { test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { createBattle } = require('../src/services/battle.service');
const { TOTAL, starsFor, modeAt, scoreAnswer, pullRope, winnerOf } = require('../src/services/battleRules');
const packs = require('../src/data/battleQuestions');

const teacher = { id: 'gv', role: 'teacher', fullName: 'Cô Mai' };
const pupil = (n) => ({ id: `hs${n}`, role: 'student', fullName: `Học sinh ${n}` });

let battle;
let sent;
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  sent = {};
  battle = createBattle((id, state) => { (sent[id] = sent[id] || []).push(state); });
});
afterEach(() => mock.timers.reset());

const last = (id) => sent[id].at(-1);
const open = (n = 4) => {
  const { code } = battle.host(teacher, { create: true }).state;
  for (let i = 1; i <= n; i += 1) assert.equal(battle.join(pupil(i), { code }, `s${i}`).ok, true);
  return battle.rooms.get(code);
};
const toQuestion = () => { battle.control(teacher, { action: 'start' }); mock.timers.tick(4000); mock.timers.tick(3000); };
const right = (room) => room.questions[room.index].options.indexOf(room.questions[room.index].a);
const reply = (room, n, ok = true) => battle.answer(pupil(n), { index: room.index, choice: ok ? right(room) : (right(room) + 1) % 4 });

test('đúng nhanh hơn thì nhiều điểm hơn, sai thì không điểm, chuỗi và dồn sức nhân lên', () => {
  const a = { correct: true, limitMs: 10000, streak: 1, boosted: false };
  assert.equal(scoreAnswer({ ...a, msLeft: 10000 }), 1000);
  assert.equal(scoreAnswer({ ...a, msLeft: 0 }), 500);
  assert.equal(scoreAnswer({ ...a, msLeft: 99999 }), 1000);
  assert.equal(scoreAnswer({ ...a, msLeft: 10000, streak: 3 }), 1500);
  assert.equal(scoreAnswer({ ...a, msLeft: 10000, boosted: true }), 2000);
  assert.equal(scoreAnswer({ ...a, msLeft: 10000, correct: false, boosted: true }), 0);
});

test('đội ít người không bị thiệt, đội bị dẫn được kéo mạnh hơn, dây không vượt mép', () => {
  assert.equal(pullRope({ pos: 0, sums: [3000, 1000], sizes: [3, 1], mode: 'normal' }).pos, 0);
  const back = pullRope({ pos: -50, sums: [0, 1000], sizes: [1, 1], mode: 'normal' });
  assert.equal(back.comeback, true);
  assert.equal(back.pos, 41);
  assert.equal(pullRope({ pos: -90, sums: [2000, 0], sizes: [1, 1], mode: 'final' }).pos, -100);
  assert.equal(pullRope({ pos: 10, sums: [1000, 0], sizes: [1, 1], mode: 'final' }).flipped, true);
  assert.equal(pullRope({ pos: 5, sums: [0, 0], sizes: [0, 0], mode: 'normal' }).pos, 5);
  assert.deepEqual([winnerOf(-1), winnerOf(1), winnerOf(0)], [0, 1, null]);
});

test('trận có một câu tăng tốc và câu cuối là câu quyết định', () => {
  const modes = Array.from({ length: TOTAL }, (_, i) => modeAt(i));
  assert.equal(modes.filter((m) => m === 'speed').length, 1);
  assert.equal(modes.at(-1), 'final');
});

test('mọi câu hỏi có đủ bốn lựa chọn khác nhau và đủ câu cho một trận', () => {
  for (const p of Object.values(packs)) {
    assert.ok(p.questions.length >= TOTAL);
    for (const q of p.questions) {
      assert.equal(new Set([q.a, ...q.wrong]).size, 4, q.q);
      assert.ok(q.why, q.q);
    }
  }
});

test('chỉ giáo viên mở phòng, chỉ người mở phòng điều khiển được', () => {
  assert.equal(battle.host(pupil(1), { create: true }).ok, false);
  const room = open();
  assert.equal(battle.control(pupil(1), { action: 'start' }).ok, false);
  assert.equal(battle.control({ id: 'gv2', role: 'teacher' }, { action: 'close' }).ok, false);
  assert.equal(room.phase, 'lobby');
  assert.equal(battle.host(teacher, { create: true }).state.code, room.code);
});

test('đáp án không xuống máy học sinh hay màn chiếu trước khi hết giờ', () => {
  const room = open();
  toQuestion();
  const { why } = room.questions[0];
  for (const id of ['hs1', 'gv']) {
    for (const s of sent[id]) {
      assert.equal(s.reveal, null);
      assert.equal(JSON.stringify(s).includes(JSON.stringify(why)), false);
    }
    assert.deepEqual(Object.keys(last(id).question), ['q', 'options']);
  }
  mock.timers.tick(14000);
  assert.equal(last('hs1').reveal.correct, right(room));
});

test('mỗi người một câu trả lời; trả lời muộn, sai số câu hay giá trị lạ đều bị từ chối', () => {
  const room = open();
  toQuestion();
  for (const choice of [-1, 4, '1', 1.5, null]) assert.equal(battle.answer(pupil(1), { index: 0, choice }).ok, false);
  assert.equal(battle.answer(pupil(1), { index: 5, choice: 0 }).ok, false);
  assert.equal(reply(room, 1, false).ok, true);
  assert.equal(reply(room, 1, true).ok, false);
  assert.equal(battle.answer(pupil(9), { index: 0, choice: 0 }).ok, false);
  mock.timers.tick(14000);
  assert.equal(reply(room, 2).ok, false);
  assert.equal(room.players.get('hs1').points, 0);
});

test('mọi người trả lời xong thì sang kết quả ngay, dây nghiêng về đội đúng', () => {
  const room = open();
  toQuestion();
  for (let i = 1; i <= 4; i += 1) reply(room, i, room.players.get(`hs${i}`).team === 1);
  assert.equal(room.phase, 'reveal');
  assert.ok(room.pos > 0);
  assert.equal(last('gv').reveal.counts.reduce((a, b) => a + b), 4);
});

test('rớt mạng rồi vào lại giữ nguyên điểm, đội và câu đã chốt', () => {
  const room = open();
  toQuestion();
  reply(room, 1);
  const before = room.players.get('hs1');
  battle.disconnect('hs1', 's1');
  assert.equal(last('gv').players.find((p) => p.id === 'hs1').online, false);
  const again = battle.join(pupil(1), { code: room.code }, 's1b');
  assert.equal(again.state.me.choice, before.choice);
  assert.equal(again.state.me.team, before.team);
  mock.timers.tick(14000);
  assert.ok(last('hs1').me.points > 0);
  assert.equal(room.players.size, 4);
});

test('mở hai tab, đóng một tab thì vẫn còn trong trận', () => {
  const room = open();
  battle.join(pupil(1), { code: room.code }, 's1-tab2');
  battle.disconnect('hs1', 's1');
  assert.ok(room.players.has('hs1'));
});

test('vào giữa câu thì chơi từ câu sau, không kéo tụt đội', () => {
  const room = open();
  toQuestion();
  battle.join(pupil(5), { code: room.code }, 's5');
  assert.equal(last('gv').players.length, 5);
  assert.equal(reply(room, 5).ok, false);
  for (let i = 1; i <= 4; i += 1) reply(room, i);
  assert.equal(room.phase, 'reveal');
  mock.timers.tick(7000);
  mock.timers.tick(3000);
  assert.equal(reply(room, 5).ok, true);
});

test('dồn sức dùng một lần, phải bật trước khi chốt', () => {
  const room = open();
  toQuestion();
  reply(room, 2);
  assert.equal(battle.boost(pupil(2)).ok, false);
  assert.equal(battle.boost(pupil(1)).ok, true);
  assert.equal(battle.boost(pupil(1)).ok, false);
  reply(room, 1);
  mock.timers.tick(14000);
  assert.equal(room.players.get('hs1').points, 2 * room.players.get('hs2').points);
});

test('chạy hết trận trong 3 đến 5 phút, có bảng xếp hạng, đấu lại thì điểm về 0', () => {
  const room = open();
  battle.control(teacher, { action: 'start' });
  let ms = 0;
  while (room.phase !== 'finished' && ms < 600000) { mock.timers.tick(500); ms += 500; if (room.phase === 'question') reply(room, 1); }
  assert.ok(ms > 180000 && ms <= 300000, `${ms / 1000} giây`);
  const end = last('gv');
  assert.equal(end.ranking[0].name, 'Học sinh 1');
  assert.deepEqual(last('hs1').ranking, end.ranking);
  assert.equal(end.winner, room.players.get('hs1').team);
  assert.equal(last('hs1').me.rank, 1);
  battle.control(teacher, { action: 'rematch' });
  assert.equal(room.players.get('hs1').points, 0);
  assert.equal(room.phase, 'lobby');
});

test('đấu lại thì bạn đã rời không còn giữ chỗ; đội trống thì chưa bắt đầu được', () => {
  const room = open(2);
  toQuestion();
  battle.disconnect('hs2', 's2');
  while (room.phase !== 'finished') mock.timers.tick(500);
  assert.equal(last('gv').players.length, 2);
  battle.control(teacher, { action: 'rematch' });
  assert.deepEqual([...room.players.keys()], ['hs1']);
  assert.equal(battle.control(teacher, { action: 'start' }).ok, false);
  assert.equal(battle.join(pupil(2), { code: room.code }, 's2').ok, true);
  assert.equal(battle.control(teacher, { action: 'start' }).ok, true);
});

test('dò mã phòng nhiều lần thì bị chặn một phút; phòng bỏ quên tự đóng', () => {
  const room = open(2);
  for (let i = 0; i < 10; i += 1) battle.join(pupil(7), { code: '1' }, 's7');
  assert.equal(battle.join(pupil(7), { code: room.code }, 's7').ok, false);
  mock.timers.tick(61000);
  assert.equal(battle.join(pupil(7), { code: room.code }, 's7').ok, true);
  mock.timers.tick(2 * 60 * 60 * 1000);
  assert.equal(battle.rooms.size, 0);
  assert.equal(last('hs7'), null);
});

test('sao theo số câu đúng, đội thắng được thêm, không đúng câu nào thì không có sao', () => {
  assert.equal(starsFor({ correct: 5, team: 0 }, 0), 8);
  assert.equal(starsFor({ correct: 5, team: 1 }, 0), 5);
  assert.equal(starsFor({ correct: 0, team: 0 }, 0), 0);
  assert.equal(starsFor({ correct: 5, team: 0 }, null), 5);
});

const playOut = (room) => {
  for (let i = 0; i < room.questions.length; i += 1) {
    for (const n of [1, 2, 3, 4]) reply(room, n, n % 2 === 1);
    mock.timers.tick(7000);
    mock.timers.tick(3000);
  }
};
const settle = () => new Promise((r) => { setImmediate(r); });

test('đấu xong thì lưu đúng một lần kèm số câu đúng, học sinh thấy sao; lưu hỏng thì giáo viên được báo', async () => {
  const saved = [];
  let broken = false;
  battle = createBattle((id, state) => { (sent[id] = sent[id] || []).push(state); }, {
    saveMatch: async (m) => { if (broken) throw new Error('hỏng'); saved.push(m); return new Map([['hs1', 15]]); },
  });
  const room = open();
  toQuestion();
  playOut(room);
  await settle();
  assert.equal(room.phase, 'finished');
  assert.equal(saved.length, 1);
  assert.equal(saved[0].title, 'Ngữ pháp');
  assert.equal(saved[0].players.find((p) => p.id === 'hs1').correct, TOTAL);
  assert.equal(last('hs1').me.stars, 15);
  assert.equal(last('gv').saved, true);

  broken = true;
  battle.control(teacher, { action: 'rematch' });
  assert.equal(last('gv').saved, null);
  assert.equal(last('hs1').me.stars, null);
  toQuestion();
  playOut(room);
  await settle();
  assert.equal(last('gv').saved, false);
  assert.equal(last('hs1').me.stars, null);
});

test('kết quả lưu chậm của trận cũ không chen vào trận mới', async () => {
  let done;
  battle = createBattle((id, state) => { (sent[id] = sent[id] || []).push(state); }, {
    saveMatch: () => new Promise((r) => { done = r; }),
  });
  const room = open();
  toQuestion();
  playOut(room);
  battle.control(teacher, { action: 'rematch' });
  done(new Map([['hs1', 15]]));
  await settle();
  assert.equal(room.players.get('hs1').stars, null);
  assert.equal(room.saved, null);
});

test('đấu bằng bài tập của giáo viên; đổi đề khi trận đã bắt đầu thì bị từ chối', async () => {
  const questions = Array.from({ length: 6 }, (_, i) => ({ q: `Câu ${i}`, a: 'đúng', wrong: ['sai'], why: null }));
  battle = createBattle((id, state) => { (sent[id] = sent[id] || []).push(state); }, {
    loadSet: async (host, id) => (host === 'gv' && id === 'bai' ? { title: 'Unit 3', questions } : null),
  });
  const room = open();
  assert.equal((await battle.useSet(pupil(1), { id: 'bai' })).ok, false);
  assert.equal((await battle.useSet(teacher, { id: 'khac' })).ok, false);
  assert.equal((await battle.useSet(teacher, { id: { x: 1 } })).ok, false);
  assert.equal((await battle.useSet(teacher, { id: 'bai' })).ok, true);
  assert.equal(last('gv').custom, 'Unit 3');
  assert.ok(!JSON.stringify(sent).includes('đúng'));
  const late = battle.useSet(teacher, { id: 'bai' });
  battle.control(teacher, { action: 'start' });
  assert.equal((await late).ok, false);
  assert.equal(room.questions.length, 6);
  assert.equal(modeAt(5, 6), 'final');
});
