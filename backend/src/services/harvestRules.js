/**
 * Luật Harvest Shot, chạy trên máy chủ: trình duyệt chỉ gửi việc đã làm và câu trả lời,
 * xu, hạt, sao và phần thưởng đều tính ở đây. Hàm thuần: không đọc DB, thời gian truyền vào.
 */
const crypto = require('crypto');

// Phải khớp CROPS/SEASONS trong frontend/public/games/harvest-shot/js/content.js (có test so hai bên)
const crop = (growMs, coins, shop, pack, vip = false) => ({ growMs, coins, shop, pack, vip });
const CROPS = {
  fast: crop(4000, 8, 15, 3),
  slow: crop(8000, 20, 25, 2),
  carrot: crop(5000, 12, 18, 3),
  wheat: crop(6500, 14, 20, 4),
  berry: crop(4500, 11, 16, 3),
  cabbage: crop(7000, 16, 22, 2),
  melon: crop(9000, 28, 32, 2),
  corn: crop(6000, 35, 40, 1, true),
  tomato: crop(5500, 40, 45, 1, true),
  sunflower: crop(7000, 45, 50, 1, true),
  grape: crop(6500, 50, 55, 1, true),
  moon: crop(8000, 70, 75, 1, true),
  crystal: crop(9000, 80, 0, 1, true),
};
const season = (growMul, payoutMul, vipMul, seedBonusChance = 0) => ({ growMul, payoutMul, vipMul, seedBonusChance });
const SEASONS = [
  season(1.1, 1, 1),
  season(1, 1.1, 1),
  season(1, 1, 1.15),
  season(0.75, 1.05, 1),
  season(1.05, 1, 1),
  season(1, 1, 1, 0.35),
];
const [COLS, MIN_ROWS, MAX_ROWS, VIP_COLS, VIP_ROWS] = [3, 3, 5, 2, 3];
const LAND_COST = 50;
const PASS_RATIO = 0.7;
const BOSS_COINS = 80;
// Người chơi nhanh nhất cũng không qua một câu dưới mức này
const MIN_MS_PER_ANSWER = 700;
const RIPE_GRACE_MS = 300;

const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const count = (v, max = 1e9) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
const list = (v) => [...new Set((Array.isArray(v) ? v : []).map(String))];
const text = (v) => String(v ?? '').trim();
const letters = (v) => text(v).toUpperCase().replace(/[^A-Z]/g, '');
const cropDef = (id) => (Object.hasOwn(CROPS, id) ? CROPS[id] : null);
const vnDay = (now) => new Date(now + 7 * 3600e3).toISOString().slice(0, 10);

/** Bỏ câu thiếu đáp án: giáo viên có thể lưu dở, mà một câu hỏng làm cả màn đứng. */
const playable = (payload) => {
  const questions = (qs) => (qs || [])
    .map((q) => ({
      ...q,
      q: text(q?.q),
      a: text(q?.a),
      wrong: [...new Set((q?.wrong || []).map(text))].filter((w) => w && w !== text(q?.a)),
    }))
    .filter((q) => q.q && q.a && q.wrong.length);
  const words = (ws) => (ws || []).map((w) => ({ ...w, w: letters(w?.w) })).filter((w) => w.w);
  return {
    fillStages: (payload.fillStages || []).map((s) => ({ ...s, questions: questions(s.questions) })).filter((s) => s.questions.length),
    vocabStages: (payload.vocabStages || []).map((s) => ({ ...s, words: words(s.words) })).filter((s) => s.words.length),
    bossDefs: (payload.bossDefs || [])
      .map((b) => (b.words ? { ...b, words: words(b.words) } : { ...b, questions: questions(b.questions) }))
      .filter((b) => (b.words || b.questions).length),
  };
};

const inBounds = (p, rows) => Number.isInteger(p?.ix) && Number.isInteger(p?.iz) && p.ix >= 0 && p.iz >= 0
  && p.ix < (p.vip ? VIP_COLS : COLS) && p.iz < (p.vip ? VIP_ROWS : rows);

/** Đọc bản lưu, kể cả bản cũ (cây lưu theo phần trăm tuổi thay vì giờ chín). */
const normalize = (raw, now) => {
  const d = raw && typeof raw === 'object' ? raw : {};
  const rows = Math.min(MAX_ROWS, Math.max(MIN_ROWS, count(d.rows)));
  const vol = Number(d.volume ?? 0.7);
  return {
    coins: count(d.coins),
    inventory: Object.fromEntries(Object.keys(CROPS).map((k) => [k, count(d.inventory?.[k])])),
    rows,
    seasonIndex: count(d.seasonIndex, SEASONS.length - 1),
    completed: list(d.completed),
    stars: d.stars && typeof d.stars === 'object' ? { ...d.stars } : {},
    unlockedVip: list(d.unlockedVip).filter(cropDef),
    beatenBoss: list(d.beatenBoss),
    lastDaily: text(d.lastDaily),
    bestStreak: count(d.bestStreak),
    plots: (Array.isArray(d.plots) ? d.plots : [])
      .filter((p) => cropDef(p?.crop) && inBounds(p, rows))
      .map((p) => {
        const grow = CROPS[p.crop].growMs;
        const age = p.ripe ? 1 : Math.min(1, Math.max(0, Number(p.age) || 0));
        const readyAt = Number(p.readyAt) || Math.round(now + grow * (1 - age));
        return {
          ix: p.ix, iz: p.iz, vip: !!p.vip, crop: p.crop, watered: !!p.watered,
          plantedAt: Number(p.plantedAt) || readyAt - grow, readyAt,
        };
      }),
    lesson: d.lesson || null,
    lastLesson: d.lastLesson || null,
    selectedCrop: cropDef(d.selectedCrop) ? d.selectedCrop : 'fast',
    muted: !!d.muted,
    volume: Number.isFinite(vol) ? Math.min(1, Math.max(0, vol)) : 0.7,
    seenTutorial: !!d.seenTutorial,
  };
};

const lessonCount = (s, pack) => [...pack.fillStages, ...pack.vocabStages]
  .filter((x) => s.completed.includes(String(x.id))).length;

const bossUnlocked = (s, boss, pack) => {
  if (!boss.unlockNeed) return true;
  return typeof boss.unlockNeed === 'number'
    ? lessonCount(s, pack) >= boss.unlockNeed
    : s.beatenBoss.includes(boss.unlockNeed);
};

const findStage = (pack, kind, id) => {
  const stages = { fill: pack.fillStages, vocab: pack.vocabStages, boss: pack.bossDefs }[kind];
  return stages?.find((x) => String(x.id) === String(id)) || fail('Không tìm thấy màn này', 404);
};

/** Dấu của bộ câu hỏi: giáo viên sửa giữa chừng thì số thứ tự câu không còn khớp, không được chấm nhầm. */
const stampOf = (stage) => crypto.createHash('sha1').update(JSON.stringify(stage.words || stage.questions)).digest('hex').slice(0, 12);

/** answers: [{ i: số thứ tự câu trong màn, a: câu trả lời }] theo thứ tự đã chơi. */
const mark = (stage, answers) => {
  const items = stage.words || stage.questions;
  return answers.map((answer) => {
    const { i, a } = answer || {};
    const item = Number.isInteger(i) ? items[i] : null;
    if (!item) fail('Câu trả lời không khớp màn');
    return stage.words ? letters(a) === item.w : text(a) === item.a;
  });
};

const streakCoins = (marks) => {
  let [streak, best, coins] = [0, 0, 0];
  for (const ok of marks) {
    streak = ok ? streak + 1 : 0;
    best = Math.max(best, streak);
    if (streak >= 3) coins += 5;
  }
  return { best, coins };
};

const bossWon = (boss, marks) => {
  let [hp, lives, shield] = [Number(boss.hp) || 5, Number(boss.playerHp) || 3, 0];
  for (const ok of marks) {
    if (!ok) { shield = 0; lives -= 1; } else if (boss.mode !== 'shield_fill' || ++shield === 2) { shield = 0; hp -= 1; }
    if (hp <= 0) return true;
    if (lives <= 0) return false;
  }
  return false;
};

const finishLesson = (s, action, { now, pack }) => {
  if (s.lastLesson && s.lastLesson.token === action.token) return s.lastLesson.result; // gửi lại vì rớt mạng
  const { lesson } = s;
  if (!lesson || lesson.token !== action.token) fail('Lượt chơi này đã kết thúc hoặc được mở ở nơi khác', 409);
  const answers = Array.isArray(action.answers) ? action.answers.slice(0, 200) : [];
  const stage = findStage(pack, lesson.kind, lesson.id);
  // Lượt mở trước bản này chưa có dấu
  if (lesson.stamp && lesson.stamp !== stampOf(stage)) fail('Giáo viên vừa sửa câu hỏi của màn này. Hãy chơi lại nhé', 409);
  const marks = mark(stage, answers);
  if (now - lesson.startedAt < (answers.length - 1) * MIN_MS_PER_ANSWER) fail('Trả lời nhanh bất thường, hãy chơi lại màn này');

  const right = marks.filter(Boolean).length;
  const { best, coins: streakBonus } = streakCoins(marks);
  const result = { kind: lesson.kind, id: lesson.id, right, bestStreak: best, seeds: {}, stars: 0, coins: streakBonus };
  const give = (id, n) => {
    if (!cropDef(id)) return;
    if (!s.unlockedVip.includes(id)) s.unlockedVip.push(id);
    s.inventory[id] += n;
    result.seeds[id] = (result.seeds[id] || 0) + n;
  };

  if (lesson.kind === 'boss') {
    result.pass = bossWon(stage, marks);
    if (result.pass) {
      if (!s.beatenBoss.includes(lesson.id)) s.beatenBoss.push(lesson.id);
      for (const id of stage.rewardCrops || [stage.rewardCrop]) give(id, count(stage.rewardSeeds, 10) || 1);
      if (lesson.id === 'b1') give('grape', 1);
      if (lesson.id === 'b3') give('moon', 1);
      result.coins += BOSS_COINS;
      result.stars = 3;
    }
  } else {
    if (new Set(answers.map((x) => x.i)).size !== answers.length) fail('Câu trả lời không khớp màn');
    const total = (stage.words || stage.questions).length;
    const reward = count(stage.reward, 500);
    result.total = total;
    result.pass = right / total >= PASS_RATIO;
    if (result.pass) {
      result.stars = right / total >= 0.9 ? 3 : right / total >= 0.8 ? 2 : 1;
      result.coins += reward + (right === total ? 10 : 0);
      if (!s.completed.includes(lesson.id)) s.completed.push(lesson.id);
      s.stars[lesson.id] = Math.max(count(s.stars[lesson.id]), result.stars);
    } else {
      result.coins += Math.floor((reward * right) / total);
    }
  }
  s.coins += result.coins;
  s.bestStreak = Math.max(s.bestStreak, best);
  s.lesson = null;
  s.lastLesson = { token: action.token, result };
  return result;
};

const plotAt = (s, a) => s.plots.find((p) => p.ix === a.ix && p.iz === a.iz && p.vip === !!a.vip);
const pay = (s, cost) => {
  if (s.coins < cost) fail(`Thiếu xu (cần ${cost}, đang có ${s.coins})`);
  s.coins -= cost;
};

const ACTIONS = {
  prefs(s, a) {
    if (cropDef(a.selectedCrop)) s.selectedCrop = a.selectedCrop;
    if (typeof a.muted === 'boolean') s.muted = a.muted;
    if (Number.isFinite(a.volume)) s.volume = Math.min(1, Math.max(0, a.volume));
    if (a.seenTutorial === true) s.seenTutorial = true;
    return {};
  },
  daily(s, a, { now }) {
    if (s.lastDaily === vnDay(now)) return { seeds: 0 };
    s.lastDaily = vnDay(now);
    s.inventory.fast += CROPS.fast.pack;
    return { seeds: CROPS.fast.pack };
  },
  season(s) {
    s.seasonIndex = (s.seasonIndex + 1) % SEASONS.length;
    return {};
  },
  plant(s, a, { now }) {
    const def = cropDef(a.crop) || fail('Không có loại hạt này');
    if (!inBounds({ ...a, vip: !!a.vip }, s.rows)) fail('Không có ô đất này');
    if (plotAt(s, a)) fail('Ô này đã có cây');
    if (def.vip !== !!a.vip) fail(def.vip ? 'Cây ★ chỉ trồng ở vườn VIP' : 'Vườn VIP chỉ dành cho cây ★');
    if (s.inventory[a.crop] < 1) fail('Hết hạt này rồi');
    s.inventory[a.crop] -= 1;
    s.plots.push({
      ix: a.ix, iz: a.iz, vip: !!a.vip, crop: a.crop, watered: false,
      plantedAt: now, readyAt: Math.round(now + def.growMs / SEASONS[s.seasonIndex].growMul),
    });
    return {};
  },
  water(s, a, { now }) {
    const p = plotAt(s, a);
    if (!p || p.watered || p.readyAt <= now) fail('Ô này không cần tưới');
    p.readyAt = Math.round(p.readyAt - (p.readyAt - now) * 0.3);
    p.watered = true;
    return {};
  },
  harvest(s, a, { now, random }) {
    const p = plotAt(s, a) || fail('Ô này chưa có cây');
    if (p.readyAt > now + RIPE_GRACE_MS) fail('Cây chưa chín');
    const [def, ssn] = [CROPS[p.crop], SEASONS[s.seasonIndex]];
    const coins = Math.round(def.coins * ssn.payoutMul * (def.vip ? ssn.vipMul : 1));
    const seed = random() < ssn.seedBonusChance;
    s.coins += coins;
    if (seed) s.inventory[p.crop] += 1;
    s.plots = s.plots.filter((x) => x !== p);
    return { crop: p.crop, coins, seed };
  },
  buySeed(s, a) {
    const def = cropDef(a.crop) || fail('Không có loại hạt này');
    if (def.vip && !s.unlockedVip.includes(a.crop)) fail('Thắng boss để mở hạt này');
    if (!def.shop) fail('Hạt này chỉ có khi thắng boss');
    pay(s, def.shop);
    s.inventory[a.crop] += def.pack;
    return { crop: a.crop, pack: def.pack };
  },
  buyLand(s) {
    if (s.rows >= MAX_ROWS) fail('Đất đã mở tối đa');
    pay(s, LAND_COST);
    s.rows += 1;
    return {};
  },
  start(s, a, { now, pack }) {
    const stage = findStage(pack, a.kind, a.id);
    if (a.kind === 'boss' && !bossUnlocked(s, stage, pack)) fail('Boss này chưa mở', 403);
    s.lesson = { token: crypto.randomUUID(), kind: a.kind, id: String(a.id), startedAt: now, stamp: stampOf(stage) };
    return { token: s.lesson.token };
  },
  finish: finishLesson,
};

/** Áp một việc lên bản lưu. Việc sai luật trả { ok: false } và không đổi gì. */
const applyAction = (state, action, { now, pack, random = Math.random }) => {
  const next = structuredClone(state);
  try {
    if (!Object.hasOwn(ACTIONS, action?.type)) fail('Không có thao tác này');
    const result = ACTIONS[action.type](next, action, { now, pack, random });
    return { state: next, result: { ok: true, ...result } };
  } catch (err) {
    if (!err.status) throw err;
    return { state, result: { ok: false, message: err.message } };
  }
};

module.exports = { CROPS, SEASONS, applyAction, normalize, playable };
