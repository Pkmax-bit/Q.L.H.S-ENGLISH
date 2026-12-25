const { randomInt } = require('crypto');
const packs = require('../data/battleQuestions');
const { TOTAL, MIN_QUESTIONS, MODES, modeAt, scoreAnswer, pullRope, winnerOf, rank, shuffle } = require('./battleRules');

const COUNTDOWN_MS = 4000;
const INTRO_MS = 3000;
const REVEAL_MS = 7000;
const MAX_PLAYERS = 60;
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_BAD_CODES = 10;
const BAD_CODE_WINDOW_MS = 60 * 1000;

const no = (message) => ({ ok: false, message });

/**
 * Phòng kéo co cả lớp. Máy chủ giữ đồng hồ, đề và điểm; máy học sinh chỉ gửi lựa chọn.
 *
 * shortcut: phòng nằm trong bộ nhớ, máy chủ khởi động lại là mất trận đang đấu và chỉ chạy được một instance;
 * khi chạy nhiều instance thì chuyển phòng sang kho dùng chung. Trận đấu xong đã được lưu qua store.
 *
 * @param {(userId: string, state: object | null) => void} send gửi trạng thái cho mọi máy của một người
 * @param {object} [store] đọc bài tập của giáo viên và lưu kết quả (battleStore.service)
 */
const createBattle = (send, store) => {
  const rooms = new Map();
  const badCodes = new Map();

  const present = (p) => p.sockets.size > 0;
  const teamOf = (room, t) => [...room.players.values()].filter((p) => p.team === t);
  const packOf = (room) => room.custom || packs[room.pack];
  const current = (room) => room.questions[room.index];

  // ---------- Trạng thái gửi ra ngoài. Đáp án đúng CHỈ xuất hiện từ lúc hết giờ câu đó ----------
  const publicState = (room) => {
    const q = current(room);
    const open = room.phase === 'question' || room.phase === 'reveal';
    return {
      code: room.code,
      phase: room.phase,
      msLeft: room.endsAt ? Math.max(0, room.endsAt - Date.now()) : null,
      msTotal: room.phaseMs,
      index: room.index,
      total: room.questions.length,
      pack: room.pack,
      mode: q ? modeAt(room.index, room.questions.length) : null,
      pos: room.pos,
      teams: [0, 1].map((t) => ({ size: teamOf(room, t).length })),
      question: q && (open || room.phase === 'intro') ? { q: q.q, options: open ? q.options : null } : null,
      reveal: room.phase === 'reveal' ? { correct: q.options.indexOf(q.a), why: q.why, ...room.result } : null,
      winner: room.phase === 'finished' ? winnerOf(room.pos) : undefined,
      ranking: room.phase === 'finished'
        ? rank([...room.players.values()]).slice(0, 10).map(({ name, team, points }) => ({ name, team, points }))
        : null,
    };
  };

  const hostState = (room) => {
    const players = [...room.players.values()];
    return {
      ...publicState(room),
      host: true,
      packs: Object.entries(packs).map(([id, p]) => ({ id, title: p.title })),
      custom: room.custom?.title || null,
      saved: room.saved ?? null,
      players: players.map((p) => ({ id: p.id, name: p.name, team: p.team, online: present(p), answered: p.choice !== null })),
    };
  };

  const playerState = (room, p) => ({
    ...publicState(room),
    me: {
      name: p.name,
      team: p.team,
      points: p.points,
      streak: p.streak,
      boostLeft: !p.boostUsed,
      boosting: p.boosting,
      choice: p.choice,
      waiting: p.joinedAt === room.index && ['question', 'reveal'].includes(room.phase),
      last: room.phase === 'reveal' ? p.last : null,
      stars: room.phase === 'finished' ? p.stars : null,
      rank: room.phase === 'finished' ? rank([...room.players.values()]).indexOf(p) + 1 : null,
    },
  });

  const sendHost = (room) => send(room.hostId, hostState(room));
  const sendPlayer = (room, p) => present(p) && send(p.id, playerState(room, p));
  const sendAll = (room) => {
    sendHost(room);
    for (const p of room.players.values()) sendPlayer(room, p);
  };

  // ---------- Đồng hồ ----------
  const enter = (room, phase, ms, next) => {
    clearTimeout(room.timer);
    room.phase = phase;
    room.phaseMs = ms || null;
    room.endsAt = ms ? Date.now() + ms : null;
    if (ms) room.timer = setTimeout(() => next(room), ms);
    sendAll(room);
  };

  const close = (room) => {
    clearTimeout(room.timer);
    clearTimeout(room.expiry);
    rooms.delete(room.code);
    send(room.hostId, null);
    for (const p of room.players.values()) send(p.id, null);
  };

  const askNext = (room) => {
    room.index += 1;
    if (room.index >= room.questions.length) {
      enter(room, 'finished');
      record(room);
      return;
    }
    for (const p of room.players.values()) {
      p.choice = null;
      p.boosting = false;
      p.last = null;
      p.joinedAt = null;
    }
    enter(room, 'intro', INTRO_MS, openQuestion);
  };

  /** Lưu sau khi đã công bố kết quả, để cơ sở dữ liệu chậm hay hỏng cũng không giữ cả lớp lại. */
  const record = async (room) => {
    if (!store) return;
    const { matchId } = room;
    const players = rank([...room.players.values()]);
    let stars = new Map();
    let saved = true;
    try {
      stars = await store.saveMatch({ hostId: room.hostId, title: packOf(room).title, winner: winnerOf(room.pos), players });
    } catch (err) {
      console.error('Không lưu được trận Kéo co:', err.message);
      saved = false;
    }
    if (rooms.get(room.code) !== room || room.matchId !== matchId) return;
    room.saved = saved;
    for (const p of players) p.stars = stars.get(p.id) ?? null;
    sendAll(room);
  };

  const openQuestion = (room) => {
    enter(room, 'question', MODES[modeAt(room.index, room.questions.length)].seconds * 1000, reveal);
  };

  const reveal = (room) => {
    const q = current(room);
    const mode = modeAt(room.index, room.questions.length);
    const limitMs = MODES[mode].seconds * 1000;
    const sums = [0, 0];
    const sizes = [0, 0];
    const counts = q.options.map(() => 0);
    const best = [];
    for (const p of room.players.values()) {
      if (p.joinedAt === room.index) continue; // vào giữa câu thì tính từ câu sau
      const answered = p.choice !== null;
      const correct = answered && q.options[p.choice] === q.a;
      if (answered) counts[p.choice] += 1;
      p.streak = correct ? p.streak + 1 : 0;
      if (correct) p.correct += 1;
      const gained = scoreAnswer({ correct, msLeft: p.msLeft, limitMs, streak: p.streak, boosted: p.boosting });
      p.points += gained;
      p.last = { correct, answered, points: gained, boosted: p.boosting };
      // Rớt mạng mà chưa kịp trả lời thì không kéo sức trung bình của đội xuống
      if (answered || present(p)) sizes[p.team] += 1;
      sums[p.team] += gained;
      if (gained) best.push({ name: p.name, team: p.team, points: gained, streak: p.streak, boosted: p.boosting });
    }
    const pulled = pullRope({ pos: room.pos, sums, sizes, mode });
    room.result = {
      counts,
      from: room.pos,
      powers: pulled.powers,
      comeback: pulled.comeback,
      flipped: pulled.flipped,
      best: best.sort((a, b) => b.points - a.points).slice(0, 3),
    };
    room.pos = pulled.pos;
    enter(room, 'reveal', REVEAL_MS, askNext);
  };

  const closeIfAllAnswered = (room) => {
    if (room.phase !== 'question') return;
    const waitingFor = [...room.players.values()].filter((p) => present(p) && p.choice === null && p.joinedAt !== room.index);
    const anyone = [...room.players.values()].some((p) => p.choice !== null);
    if (anyone && !waitingFor.length) reveal(room);
  };

  // ---------- Giáo viên ----------
  const hostRoom = (userId) => [...rooms.values()].find((r) => r.hostId === userId);

  const newCode = () => {
    let code;
    do code = String(randomInt(100000, 1000000)); while (rooms.has(code));
    return code;
  };

  /** Mở phòng, hoặc trả lại phòng đang mở nếu giáo viên tải lại trang. */
  const host = (user, { create } = {}) => {
    if (!['admin', 'teacher'].includes(user.role)) return no('Chỉ giáo viên mở được phòng đấu');
    let room = hostRoom(user.id);
    if (!room) {
      if (!create) return { ok: true, state: null };
      room = { code: newCode(), hostId: user.id, players: new Map(), questions: [], index: -1, pos: 0, phase: 'lobby', pack: 'grammar', matchId: 0 };
      rooms.set(room.code, room);
      room.expiry = setTimeout(() => close(room), ROOM_TTL_MS);
    }
    return { ok: true, state: hostState(room) };
  };

  const control = (user, { action, pack } = {}) => {
    const room = hostRoom(user.id);
    if (!room) return no('Phòng đấu không còn nữa');
    const lobby = room.phase === 'lobby';

    if (action === 'close') {
      close(room);
    } else if (action === 'pack' && lobby && Object.hasOwn(packs, pack)) {
      room.pack = pack;
      room.custom = null;
      sendAll(room);
    } else if (action === 'shuffle' && lobby) {
      shuffle([...room.players.values()]).forEach((p, i) => { p.team = i % 2; });
      sendAll(room);
    } else if (action === 'start' && lobby) {
      if (!teamOf(room, 0).length || !teamOf(room, 1).length) return no('Cần ít nhất mỗi đội một người');
      room.questions = shuffle(packOf(room).questions).slice(0, TOTAL)
        .map((q) => ({ q: q.q, a: q.a, why: q.why, options: shuffle([q.a, ...q.wrong]) }));
      enter(room, 'countdown', COUNTDOWN_MS, askNext);
    } else if (action === 'rematch' && room.phase === 'finished') {
      Object.assign(room, { questions: [], index: -1, pos: 0, result: null, saved: null, matchId: room.matchId + 1 });
      for (const p of room.players.values()) {
        if (present(p)) Object.assign(p, freshScore());
        else room.players.delete(p.id); // đã rời thì nhường chỗ, vào lại vẫn được bằng mã cũ
      }
      enter(room, 'lobby');
    } else {
      return no('Chưa làm được việc này lúc này');
    }
    return { ok: true };
  };

  /** Bài tập trắc nghiệm của giáo viên, kèm số câu dùng được. */
  const sets = async (user) => {
    if (!hostRoom(user.id)) return no('Phòng đấu không còn nữa');
    return { ok: true, sets: await store.listSets(user.id), min: MIN_QUESTIONS };
  };

  const useSet = async (user, { id } = {}) => {
    if (!hostRoom(user.id)) return no('Phòng đấu không còn nữa');
    if (typeof id !== 'string') return no('Bài tập không hợp lệ');
    const set = await store.loadSet(user.id, id);
    if (!set) return no(`Bài tập này chưa đủ ${MIN_QUESTIONS} câu trắc nghiệm dùng được`);
    // Trong lúc đọc đề, giáo viên có thể đã bấm bắt đầu hoặc đóng phòng
    const room = hostRoom(user.id);
    if (room?.phase !== 'lobby') return no('Chưa làm được việc này lúc này');
    Object.assign(room, { pack: null, custom: set });
    sendAll(room);
    return { ok: true };
  };

  const history = async (user) => {
    if (!['admin', 'teacher'].includes(user.role)) return no('Chỉ giáo viên xem được');
    return { ok: true, matches: await store.history(user.id) };
  };

  // ---------- Học sinh ----------
  const freshScore = () => ({
    points: 0, correct: 0, stars: null, streak: 0, choice: null, msLeft: 0, boostUsed: false, boosting: false, last: null, joinedAt: null,
  });

  const tooManyBadCodes = (userId) => {
    const seen = badCodes.get(userId);
    if (seen && Date.now() - seen.since > BAD_CODE_WINDOW_MS) badCodes.delete(userId);
    return (badCodes.get(userId)?.count || 0) >= MAX_BAD_CODES;
  };

  const join = (user, { code } = {}, socketId) => {
    if (user.role !== 'student') return no('Phòng đấu này dành cho học sinh');
    if (tooManyBadCodes(user.id)) return no('Nhập sai nhiều lần quá. Chờ một phút rồi thử lại');
    const room = rooms.get(String(code || ''));
    if (!room) {
      const seen = badCodes.get(user.id) || { count: 0, since: Date.now() };
      badCodes.set(user.id, { ...seen, count: seen.count + 1 });
      return no('Không thấy phòng này. Xem lại mã giáo viên đưa');
    }
    badCodes.delete(user.id);

    // Mỗi người chỉ ở một phòng, để trạng thái phòng cũ không chen vào phòng mới
    for (const other of rooms.values()) {
      if (other === room || !other.players.has(user.id)) continue;
      for (const id of other.players.get(user.id).sockets) disconnect(user.id, id);
    }

    let p = room.players.get(user.id);
    if (!p) {
      if (room.players.size >= MAX_PLAYERS) return no('Phòng đã đủ người');
      const team = teamOf(room, 0).length <= teamOf(room, 1).length ? 0 : 1;
      p = { id: user.id, name: user.fullName || 'Học sinh', team, sockets: new Set(), ...freshScore() };
      if (room.phase === 'question' || room.phase === 'reveal') p.joinedAt = room.index;
      room.players.set(user.id, p);
    }
    p.sockets.add(socketId);
    if (room.phase === 'lobby') sendAll(room); else sendHost(room);
    return { ok: true, state: playerState(room, p) };
  };

  const seat = (userId) => {
    for (const room of rooms.values()) {
      const p = room.players.get(userId);
      if (p && present(p)) return { room, p };
    }
    return {};
  };

  const answer = (user, { index, choice } = {}) => {
    const { room, p } = seat(user.id);
    if (!room) return no('Bạn chưa vào phòng đấu');
    if (room.phase !== 'question' || index !== room.index || Date.now() >= room.endsAt) return no('Hết giờ câu này rồi');
    if (p.joinedAt === room.index) return no('Bạn chơi từ câu sau nhé');
    if (p.choice !== null) return no('Bạn đã chốt câu này rồi');
    if (!Number.isInteger(choice) || choice < 0 || choice >= current(room).options.length) return no('Đáp án không hợp lệ');
    p.choice = choice;
    p.msLeft = room.endsAt - Date.now();
    sendPlayer(room, p);
    sendHost(room);
    closeIfAllAnswered(room);
    return { ok: true };
  };

  /** Dồn sức: mỗi trận một lần, phải bật trước khi chốt đáp án. */
  const boost = (user) => {
    const { room, p } = seat(user.id);
    if (!room || !['intro', 'question'].includes(room.phase) || p.choice !== null || p.joinedAt === room.index) return no('Chưa dồn sức được lúc này');
    if (p.boostUsed) return no('Bạn đã dùng Dồn sức trong trận này');
    p.boostUsed = true;
    p.boosting = true;
    sendPlayer(room, p);
    return { ok: true };
  };

  const disconnect = (userId, socketId) => {
    for (const room of rooms.values()) {
      const p = room.players.get(userId);
      if (!p?.sockets.delete(socketId) || present(p)) continue;
      // Còn ở sảnh thì nhường chỗ luôn; đang đấu thì giữ điểm chờ vào lại
      if (room.phase === 'lobby') { room.players.delete(userId); sendAll(room); } else sendHost(room);
      closeIfAllAnswered(room);
    }
  };

  return { host, control, sets, useSet, history, join, answer, boost, disconnect, rooms };
};

module.exports = { createBattle };
