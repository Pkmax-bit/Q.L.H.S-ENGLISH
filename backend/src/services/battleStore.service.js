const { supabase } = require('../config/database');
const { awardBattle } = require('./shopPoints.service');
const { MIN_QUESTIONS, STARS_PER_DAY, starsFor } = require('./battleRules');

const DAY_MS = 24 * 60 * 60 * 1000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const plain = (html) => String(html ?? '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

/** Câu đấu được: trắc nghiệm 2–4 lựa chọn, đúng một đáp án, đủ ngắn để đọc kịp, không cần tranh hay tiếng. */
const toBattleQuestion = (row) => {
  if (row.question_type !== 'multiple_choice' || row.file_url || row.youtube_url || !Array.isArray(row.options)) return null;
  if (/<(img|audio|video|iframe)\b/i.test(row.question_text || '')) return null;
  const q = plain(row.question_text);
  const options = row.options.map((o) => ({ text: plain(o?.text), right: o?.is_correct === true }));
  const texts = options.map((o) => o.text);
  const rights = options.filter((o) => o.right);
  if (!q || q.length > 200 || options.length < 2 || options.length > 4 || rights.length !== 1) return null;
  if (texts.some((t) => !t || t.length > 80) || new Set(texts).size !== texts.length) return null;
  return { q, a: rights[0].text, wrong: options.filter((o) => !o.right).map((o) => o.text), why: null };
};

const questionsOf = async (assignmentIds) => {
  const { data, error } = await supabase
    .from('assignment_questions')
    .select('assignment_id, question_text, question_type, options, file_url, youtube_url')
    .in('assignment_id', assignmentIds);
  if (error) throw error;
  return data || [];
};

/** Bài tập do chính giáo viên soạn. Bài TOEIC cần đoạn đọc hoặc tranh nên không đưa vào. */
const listSets = async (teacherId) => {
  const { data, error } = await supabase
    .from('assignments')
    .select('id, title, assignment_type, is_published')
    .eq('created_by', teacherId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  const mine = (data || []).filter((a) => !String(a.assignment_type).startsWith('toeic')).slice(0, 30);
  if (!mine.length) return [];
  const rows = await questionsOf(mine.map((a) => a.id));
  return mine.map((a) => ({
    id: a.id,
    title: a.title,
    published: a.is_published === true,
    count: rows.filter((r) => r.assignment_id === a.id && toBattleQuestion(r)).length,
  }));
};

const loadSet = async (teacherId, id) => {
  const { data, error } = await supabase
    .from('assignments').select('id, title').eq('id', id).eq('created_by', teacherId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const questions = (await questionsOf([id])).map(toBattleQuestion).filter(Boolean);
  return questions.length >= MIN_QUESTIONS ? { title: data.title, questions } : null;
};

const starsToday = async (studentIds) => {
  const now = Date.now();
  const midnight = Math.floor((now + VN_OFFSET_MS) / DAY_MS) * DAY_MS - VN_OFFSET_MS;
  const { data, error } = await supabase
    .from('student_point_ledger')
    .select('student_id, delta')
    .in('student_id', studentIds)
    .eq('reason', 'battle')
    .gte('created_at', new Date(midnight).toISOString());
  if (error) throw error;
  const sums = new Map();
  for (const r of data || []) sums.set(r.student_id, (sums.get(r.student_id) || 0) + Number(r.delta));
  return sums;
};

/**
 * Lưu trận rồi mới thưởng sao: lưu hỏng thì không ai được sao, một trận không bao giờ thưởng hai lần.
 * @returns {Promise<Map<string, number>>} sao từng bạn nhận được; bạn nào cộng hỏng thì không có trong danh sách
 */
const saveMatch = async ({ hostId, title, winner, players }) => {
  const { error } = await supabase.from('battle_matches').insert({
    host_id: hostId,
    pack_title: title,
    winner,
    players: players.map(({ id, team, points, correct }) => ({ id, team, points, correct })),
  });
  if (error) throw error;

  const given = new Map();
  let today;
  try {
    today = await starsToday(players.map((p) => p.id));
  } catch (err) {
    console.error('Không đọc được sao hôm nay, trận này không thưởng sao:', err.message);
    return given;
  }
  await Promise.all(players.map(async (p) => {
    const stars = Math.min(starsFor(p, winner), Math.max(0, STARS_PER_DAY - (today.get(p.id) || 0)));
    try {
      if (stars) await awardBattle(p.id, stars);
      given.set(p.id, stars);
    } catch (err) {
      console.error('Không cộng được sao Kéo co:', err.message);
    }
  }));
  return given;
};

const history = async (hostId) => {
  const { data, error } = await supabase
    .from('battle_matches')
    .select('id, pack_title, winner, players, created_at')
    .eq('host_id', hostId)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  const ids = [...new Set((data || []).flatMap((m) => m.players.map((p) => p.id)))];
  if (!ids.length) return [];
  const { data: people, error: peopleError } = await supabase.from('profiles').select('id, full_name').in('id', ids);
  if (peopleError) throw peopleError;
  const names = new Map(people.map((p) => [p.id, p.full_name]));
  return data.map((m) => ({
    id: m.id,
    title: m.pack_title,
    winner: m.winner,
    at: m.created_at,
    players: m.players.map(({ id, ...p }) => ({ ...p, name: names.get(id) || 'Tài khoản đã xóa' })),
  }));
};

module.exports = { listSets, loadSet, saveMatch, history, toBattleQuestion };
