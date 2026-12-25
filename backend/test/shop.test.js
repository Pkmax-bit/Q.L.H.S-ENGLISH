const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-chars!!';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-chars!';

const fake = require('./helpers/fakeSupabase').install();
const app = require('../src/app');
const rules = require('../src/services/harvestRules');
const shopPoints = require('../src/services/shopPoints.service');
const defaults = require('../src/data/harvestShotDefaultContent');

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [STUDENT, TEACHER, GAME] = [1, 2, 3].map(uuid);
const SLUG = 'harvest-shot';
const roles = { [STUDENT]: 'student', [TEACHER]: 'teacher' };
const seed = ({ stars = 100, owned = true, save } = {}) => ({
  profiles: Object.entries(roles).map(([id, role]) => ({
    id, role, email: id, is_active: true, shop_points_balance: stars, shop_points_earned: stars,
  })),
  shop_items: [{ id: GAME, slug: SLUG, title: 'Harvest Shot', cost: 50, is_active: true, sort_order: 1 }],
  student_shop_purchases: owned ? [{ id: uuid(9), student_id: STUDENT, item_id: GAME, cost_paid: 50 }] : [],
  student_game_saves: save
    ? [{ student_id: STUDENT, item_slug: SLUG, save_data: save, updated_at: '2026-01-01T00:00:00.000Z' }] : [],
});

let server;
let base;
const call = async (method, url, body, as = STUDENT) => {
  const token = jwt.sign({ id: as, role: roles[as] }, process.env.JWT_ACCESS_SECRET);
  const res = await fetch(`${base}/shop${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
};
const act = async (...actions) => (await call('POST', `/saves/${SLUG}/actions`, { actions })).data;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => { server.once('listening', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());
beforeEach(() => fake.reset(seed()));

describe('buying a game', () => {
  it('charges once however many times the button is pressed at the same time', async () => {
    fake.reset(seed({ owned: false }));
    const res = await Promise.all(Array.from({ length: 5 }, () => call('POST', `/items/${GAME}/purchase`)));
    assert.deepEqual(res.map((r) => r.status).sort(), [200, 409, 409, 409, 409]);
    assert.equal(fake.table('profiles')[0].shop_points_balance, 50);
    assert.equal(fake.table('student_point_ledger').length, 1);
  });

  it('gives nothing when there are not enough stars', async () => {
    fake.reset(seed({ owned: false, stars: 49 }));
    assert.equal((await call('POST', `/items/${GAME}/purchase`)).status, 400);
    assert.equal(fake.table('student_shop_purchases').length, 0);
    assert.equal(fake.table('profiles')[0].shop_points_balance, 49);
  });

  it('parallel balance changes are all counted', async () => {
    await Promise.all([10, -30, 5, -20].map((d) => shopPoints.changeBalance(STUDENT, d)));
    assert.equal(fake.table('profiles')[0].shop_points_balance, 65);
  });
});

describe('Harvest Shot is decided by the server', () => {
  it('has no way to write coins, seeds or progress directly', async () => {
    const cheat = { coins: 9999, inventory: { crystal: 99 }, completed: ['f1'], beatenBoss: ['b1'], rows: 5 };
    assert.equal((await call('PUT', `/saves/${SLUG}`, { save_data: cheat })).status, 404);
    const { save } = await act({ type: 'prefs', ...cheat, volume: 0.2 });
    assert.deepEqual([save.coins, save.inventory.crystal, save.completed, save.beatenBoss, save.rows, save.volume], [0, 0, [], [], 3, 0.2]);
  });

  it('needs the game to be bought', async () => {
    fake.reset(seed({ owned: false }));
    assert.equal((await call('POST', `/saves/${SLUG}/actions`, { actions: [{ type: 'daily' }] })).status, 403);
  });

  it('gives the daily seeds once and harvests a plant once, even from parallel tabs', async () => {
    fake.reset(seed({ save: { plots: [{ ix: 0, iz: 0, crop: 'melon', ripe: true }], seasonIndex: 0 } }));
    await Promise.all(Array.from({ length: 4 }, () => act({ type: 'daily' }, { type: 'harvest', ix: 0, iz: 0 })));
    const { save } = (await call('GET', `/saves/${SLUG}`)).data;
    assert.deepEqual([save.coins, save.inventory.fast, save.plots.length], [28, 3, 0]);
  });

  it('refuses unripe plants, wrong beds, missing seeds and locked shop items', async () => {
    fake.reset(seed({ save: { coins: 500, inventory: { fast: 1, corn: 1 } } }));
    const { results, save } = await act(
      { type: 'plant', ix: 0, iz: 0, crop: 'fast' },
      { type: 'harvest', ix: 0, iz: 0 },
      { type: 'plant', ix: 1, iz: 0, crop: 'fast' },
      { type: 'plant', ix: 1, iz: 0, crop: 'corn' },
      { type: 'plant', ix: 9, iz: 0, crop: 'fast' },
      { type: 'buySeed', crop: 'crystal' },
      { type: 'buySeed', crop: '__proto__' },
      { type: 'constructor' },
      null,
    );
    assert.deepEqual(results.map((r) => r.ok), [true, ...Array(8).fill(false)]);
    assert.deepEqual([save.coins, save.plots.length], [500, 1]);
  });

  it('will not start a locked boss', async () => {
    const { results } = await act({ type: 'start', kind: 'boss', id: 'b1' });
    assert.equal(results[0].ok, false);
  });

  it('a student receives only questions that can be answered', async () => {
    const pack = structuredClone(defaults);
    pack.fillStages[0].questions[0] = { q: 'Half done ___', a: '' };
    pack.vocabStages[0].words[0] = { w: 'ice cream' };
    assert.equal((await call('PUT', `/content/${SLUG}`, { payload: pack }, TEACHER)).status, 200);
    const { payload } = (await call('GET', `/content/${SLUG}`)).data;
    assert.equal(payload.fillStages[0].questions.length, 9);
    assert.equal(payload.vocabStages[0].words[0].w, 'ICECREAM');
    pack.vocabStages[0].id = 'f1';
    assert.equal((await call('PUT', `/content/${SLUG}`, { payload: pack }, TEACHER)).status, 400);
  });
});

describe('Harvest Shot scoring', () => {
  const pack = rules.playable(defaults);
  const play = (state, kind, id, answers, ms = 60000) => {
    const begun = rules.applyAction(state, { type: 'start', kind, id }, { now: 1000, pack });
    const { token } = begun.result;
    const finish = { type: 'finish', token, answers };
    return { finish, ...rules.applyAction(begun.state, finish, { now: 1000 + ms, pack }) };
  };
  const fresh = rules.normalize(null, 0);
  const answersFor = (stage, wrongAt = []) => (stage.words || stage.questions)
    .map((x, i) => ({ i, a: wrongAt.includes(i) ? 'no' : (x.w || x.a) }));

  it('marks the answers itself and pays once', () => {
    const { state, result, finish } = play(fresh, 'fill', 'f1', answersFor(pack.fillStages[0]));
    // 40 cho màn + 10 đúng hết + 5 cho mỗi câu từ chuỗi 3 trở đi
    assert.deepEqual([result.pass, result.right, result.stars, result.coins, state.coins], [true, 10, 3, 90, 90]);
    const again = rules.applyAction(state, finish, { now: 90000, pack });
    assert.deepEqual([again.result.coins, again.state.coins], [90, 90]);
  });

  it('asks for a replay when the questions changed during the lesson', () => {
    const begun = rules.applyAction(fresh, { type: 'start', kind: 'fill', id: 'f1' }, { now: 1000, pack });
    const edited = structuredClone(pack);
    edited.fillStages[0].questions.reverse();
    const finish = { type: 'finish', token: begun.result.token, answers: answersFor(pack.fillStages[0]) };
    const { state, result } = rules.applyAction(begun.state, finish, { now: 61000, pack: edited });
    assert.deepEqual([result.ok, state.coins], [false, fresh.coins]);
    assert.match(result.message, /vừa sửa câu hỏi/);
  });

  it('fails below 70% and rejects repeated, foreign or instant answers', () => {
    const f1 = pack.fillStages[0];
    assert.equal(play(fresh, 'fill', 'f1', answersFor(f1, [1, 3, 5, 7])).result.pass, false);
    const [first] = answersFor(f1);
    assert.equal(play(fresh, 'fill', 'f1', Array(10).fill(first)).result.ok, false);
    assert.equal(play(fresh, 'fill', 'f1', [{ i: 99, a: 'cat' }]).result.ok, false);
    assert.equal(play(fresh, 'fill', 'f1', [null]).result.ok, false);
    assert.equal(play(fresh, 'fill', 'f1', answersFor(f1), 900).result.ok, false);
  });

  it('a boss falls only when its health runs out before the lives do', () => {
    const ready = { ...fresh, completed: ['f1', 'f2', 'f3', 'v1', 'v2', 'v3'], beatenBoss: ['b1'] };
    const [worm, golem] = pack.bossDefs;
    const won = play(ready, 'boss', 'b1', answersFor(worm));
    assert.deepEqual([won.result.pass, won.state.inventory.corn, won.state.inventory.grape], [true, 3, 1]);
    assert.equal(play(ready, 'boss', 'b1', answersFor(worm, [0, 1, 2])).result.pass, false);
    assert.equal(play(ready, 'boss', 'b2', answersFor(golem)).result.pass, false);
    assert.equal(play(ready, 'boss', 'b2', [...answersFor(golem), ...answersFor(golem)]).result.pass, true);
  });

  it('keeps the progress of saves made by the old version', () => {
    const old = rules.normalize({
      coins: 12.5, inventory: { fast: 2 }, rows: 4, completed: ['f1', 'f1'], unlockedVip: ['corn', 'x'],
      plots: [{ ix: 0, iz: 3, crop: 'fast', age: 0.5 }, { ix: 0, iz: 4, crop: 'fast' }],
    }, 10000);
    assert.deepEqual([old.coins, old.rows, old.completed, old.unlockedVip, old.plots.length], [12, 4, ['f1'], ['corn'], 1]);
    assert.equal(old.plots[0].readyAt, 12000);
  });

  it('uses the same prices as the game shows', () => {
    const file = path.join(__dirname, '../../frontend/public/games/harvest-shot/js/content.js');
    const box = {};
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), box);
    for (const [name, mine] of [['CROPS', rules.CROPS], ['SEASONS', rules.SEASONS]]) {
      const theirs = box.HS_CONTENT[name];
      assert.equal(Object.keys(theirs).length, Object.keys(mine).length);
      for (const [key, def] of Object.entries(mine)) {
        for (const [field, value] of Object.entries(def)) assert.equal(theirs[key][field] ?? 0, value, `${name}.${key}.${field}`);
      }
    }
  });
});
