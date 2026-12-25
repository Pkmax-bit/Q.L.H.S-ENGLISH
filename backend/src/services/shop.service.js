const { supabase } = require('../config/database');
const shopPoints = require('./shopPoints.service');
const rules = require('./harvestRules');
const harvestDefault = require('../data/harvestShotDefaultContent');

const DEFAULT_PACKS = {
  'harvest-shot': harvestDefault,
};

function validateContentPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Payload không hợp lệ');
    err.status = 400;
    throw err;
  }
  const { fillStages, vocabStages, bossDefs } = payload;
  if (!Array.isArray(fillStages) || !Array.isArray(vocabStages) || !Array.isArray(bossDefs)) {
    const err = new Error('Cần fillStages, vocabStages, bossDefs (mảng)');
    err.status = 400;
    throw err;
  }
  if (fillStages.length < 1 || vocabStages.length < 1) {
    const err = new Error('Cần ít nhất 1 màn Fill và 1 màn Vocab');
    err.status = 400;
    throw err;
  }
  for (const s of fillStages) {
    if (!s?.id || !s?.title || !Array.isArray(s.questions) || s.questions.length < 1) {
      const err = new Error(`Màn Fill không hợp lệ: ${s?.id || '?'}`);
      err.status = 400;
      throw err;
    }
  }
  for (const s of vocabStages) {
    if (!s?.id || !s?.title || !Array.isArray(s.words) || s.words.length < 1) {
      const err = new Error(`Màn Vocab không hợp lệ: ${s?.id || '?'}`);
      err.status = 400;
      throw err;
    }
  }
  // Trùng mã thì học xong một màn, màn kia cũng bị tính là đã xong
  const ids = [...fillStages, ...vocabStages, ...bossDefs].map((s) => String(s?.id));
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) {
    const err = new Error(`Có hai màn cùng ID "${dup}", hãy đổi một ID`);
    err.status = 400;
    throw err;
  }
  return {
    fillStages,
    vocabStages,
    bossDefs,
  };
}

async function loadPack(slug) {
  const { data, error } = await supabase
    .from('shop_game_content')
    .select('slug, payload, updated_at, updated_by')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  if (data?.payload?.fillStages || data?.payload?.vocabStages) return { ...data, is_default: false };
  if (!DEFAULT_PACKS[slug]) {
    const err = new Error('Không có nội dung cho game này');
    err.status = 404;
    throw err;
  }
  return { slug, payload: DEFAULT_PACKS[slug], updated_at: null, updated_by: null, is_default: true };
}

async function getGameContent(slug, user) {
  // Students must own the game; staff can always read
  if (user?.role === 'student') {
    await requireOwned(user.id, slug);
  } else if (user?.role !== 'admin' && user?.role !== 'teacher') {
    const err = new Error('Không có quyền');
    err.status = 403;
    throw err;
  }

  const content = await loadPack(slug);
  // Học sinh nhận đúng bản máy chủ dùng để chấm: số thứ tự câu phải khớp nhau
  return user.role === 'student' ? { ...content, payload: rules.playable(content.payload) } : content;
}

async function putGameContent(slug, payload, userId) {
  if (!DEFAULT_PACKS[slug] && slug !== 'harvest-shot') {
    // Allow saving known slugs only for now
    const item = await getItemBySlug(slug);
    if (!item) {
      const err = new Error('Không tìm thấy game');
      err.status = 404;
      throw err;
    }
  }
  const clean = validateContentPayload(payload);
  const raw = JSON.stringify(clean);
  if (raw.length > 800000) {
    const err = new Error('Nội dung quá lớn');
    err.status = 413;
    throw err;
  }
  const { data, error } = await supabase
    .from('shop_game_content')
    .upsert(
      {
        slug,
        payload: clean,
        updated_by: userId || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'slug' },
    )
    .select('slug, payload, updated_at, updated_by')
    .single();
  if (error) throw error;
  return { ...data, is_default: false };
}

async function resetGameContent(slug, userId) {
  const defaults = DEFAULT_PACKS[slug];
  if (!defaults) {
    const err = new Error('Không có pack mặc định');
    err.status = 404;
    throw err;
  }
  return putGameContent(slug, defaults, userId);
}

async function listItems(userId, role) {
  const { data: items, error } = await supabase
    .from('shop_items')
    .select('id, slug, title, description, cost, play_path, cover_url, is_active, sort_order')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;

  let ownedIds = new Set();
  if (userId && role === 'student') {
    const { data: purchases, error: pErr } = await supabase
      .from('student_shop_purchases')
      .select('item_id')
      .eq('student_id', userId);
    if (pErr) throw pErr;
    ownedIds = new Set((purchases || []).map((p) => String(p.item_id)));
  }

  return (items || []).map((item) => ({
    ...item,
    owned: ownedIds.has(String(item.id)),
  }));
}

async function getItemBySlug(slug) {
  const { data, error } = await supabase
    .from('shop_items')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function purchaseItem(studentId, itemId) {
  const { data: item, error: iErr } = await supabase
    .from('shop_items')
    .select('*')
    .eq('id', itemId)
    .eq('is_active', true)
    .single();
  if (iErr || !item) {
    const err = new Error('Không tìm thấy sản phẩm');
    err.status = 404;
    throw err;
  }

  const cost = Number(item.cost) || 0;

  // Ghi quyền sở hữu trước: khóa duy nhất trong DB chặn hai lần mua cùng lúc
  const { data: purchase, error: pErr } = await supabase
    .from('student_shop_purchases')
    .insert({
      student_id: studentId,
      item_id: itemId,
      cost_paid: cost,
    })
    .select('*')
    .single();
  if (pErr?.code === '23505') {
    const err = new Error('Bạn đã sở hữu game này');
    err.status = 409;
    throw err;
  }
  if (pErr) throw pErr;

  let wallet;
  try {
    wallet = await shopPoints.changeBalance(studentId, -cost);
  } catch (err) {
    const { error: undoErr } = await supabase.from('student_shop_purchases').delete().eq('id', purchase.id);
    if (undoErr) console.error('[Shop] undo purchase failed:', undoErr.message);
    throw err;
  }

  await supabase.from('student_point_ledger').insert({
    student_id: studentId,
    delta: -cost,
    balance_after: wallet.balance,
    reason: 'purchase',
    note: `Mua ${item.title}`,
  });

  return {
    purchase,
    item: { ...item, owned: true },
    balance: wallet.balance,
    earned: wallet.earned,
  };
}

async function assertOwned(studentId, slug) {
  const item = await getItemBySlug(slug);
  if (!item) {
    const err = new Error('Không tìm thấy game');
    err.status = 404;
    throw err;
  }
  const { data: purchase } = await supabase
    .from('student_shop_purchases')
    .select('id')
    .eq('student_id', studentId)
    .eq('item_id', item.id)
    .maybeSingle();
  return { item, owned: !!purchase };
}

async function requireOwned(studentId, slug) {
  const access = await assertOwned(studentId, slug);
  if (!access.owned) {
    const err = new Error('Bạn chưa mua game này');
    err.status = 403;
    throw err;
  }
}

async function readSave(studentId, slug) {
  const { data, error } = await supabase
    .from('student_game_saves')
    .select('save_data, updated_at')
    .eq('student_id', studentId)
    .eq('item_slug', slug)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function getGameSave(studentId, slug) {
  await requireOwned(studentId, slug);
  const row = await readSave(studentId, slug);
  const now = Date.now();
  return { save: rules.normalize(row?.save_data, now), now };
}

/**
 * Chạy các việc học sinh vừa làm theo luật trên máy chủ rồi lưu.
 * Chỉ ghi khi bản lưu chưa đổi từ lúc đọc, để hai tab không cùng thu hoạch một cây.
 */
async function runGameActions(studentId, slug, actions) {
  if (!Array.isArray(actions) || !actions.length || actions.length > 60) {
    const err = new Error('Thao tác không hợp lệ');
    err.status = 400;
    throw err;
  }
  await requireOwned(studentId, slug);
  const needsPack = actions.some((a) => a?.type === 'start' || a?.type === 'finish');
  const pack = needsPack ? rules.playable((await loadPack(slug)).payload) : null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const row = await readSave(studentId, slug);
    const now = Date.now();
    let save = rules.normalize(row?.save_data, now);
    const results = actions.map((action) => {
      const step = rules.applyAction(save, action, { now, pack });
      save = step.state;
      return step.result;
    });
    // Luôn mới hơn bản trước, kể cả khi hai lần ghi rơi vào cùng một mili giây
    const updatedAt = new Date(Math.max(now, (Date.parse(row?.updated_at) || 0) + 1)).toISOString();
    const saves = supabase.from('student_game_saves');
    const { data, error } = await (row
      ? saves.update({ save_data: save, updated_at: updatedAt })
        .eq('student_id', studentId).eq('item_slug', slug).eq('updated_at', row.updated_at)
        .select('item_slug')
      : saves.insert({ student_id: studentId, item_slug: slug, save_data: save, updated_at: updatedAt })
        .select('item_slug'));
    if (error && error.code !== '23505') throw error;
    if (data?.length) return { save, now, results };
  }
  const err = new Error('Game đang mở ở nơi khác, vui lòng thử lại');
  err.status = 409;
  throw err;
}

module.exports = {
  listItems,
  getItemBySlug,
  purchaseItem,
  assertOwned,
  getGameSave,
  runGameActions,
  getGameContent,
  putGameContent,
  resetGameContent,
  getWallet: shopPoints.getWallet,
  listLedger: shopPoints.listLedger,
};
