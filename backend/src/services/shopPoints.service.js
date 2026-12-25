const { supabase } = require('../config/database');

/**
 * Cộng/trừ số dư. Chỉ ghi khi số dư chưa bị yêu cầu khác đổi từ lúc đọc, nếu không thì đọc lại:
 * ghi đè thẳng sẽ làm hai yêu cầu song song nuốt mất một lần trừ điểm.
 */
async function changeBalance(studentId, delta, earnedDelta = 0) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const { data: row, error } = await supabase
      .from('profiles')
      .select('shop_points_balance, shop_points_earned')
      .eq('id', studentId)
      .single();
    if (error) throw error;

    const balance = (Number(row.shop_points_balance) || 0) + delta;
    const earned = (Number(row.shop_points_earned) || 0) + earnedDelta;
    if (balance < 0) {
      throw Object.assign(new Error(`Không đủ điểm sao (cần ${-delta}, đang có ${balance - delta})`), { status: 400 });
    }

    const { data: updated, error: updErr } = await supabase
      .from('profiles')
      .update({ shop_points_balance: balance, shop_points_earned: earned, updated_at: new Date().toISOString() })
      .eq('id', studentId)
      .eq('shop_points_balance', row.shop_points_balance)
      .eq('shop_points_earned', row.shop_points_earned)
      .select('id');
    if (updErr) throw updErr;
    if (updated.length) return { balance, earned };
  }
  throw Object.assign(new Error('Hệ thống đang bận, vui lòng thử lại'), { status: 409 });
}

/**
 * Award star points from a graded submission (best-attempt delta).
 * award = round(score); only credits the increase over prior awards for that assignment.
 */
async function awardFromSubmission(submission) {
  if (!submission?.id || !submission?.student_id || !submission?.assignment_id) return null;
  if (submission.status !== 'graded') return null;

  const newScore = Math.max(0, Math.round(Number(submission.score) || 0));
  if (newScore <= 0) return null;

  const studentId = submission.student_id;
  const assignmentId = submission.assignment_id;

  const { data: priorRows, error: priorErr } = await supabase
    .from('student_point_ledger')
    .select('delta')
    .eq('student_id', studentId)
    .eq('assignment_id', assignmentId)
    .eq('reason', 'assignment_score');
  if (priorErr) throw priorErr;

  const prevAwarded = (priorRows || []).reduce((sum, r) => sum + (Number(r.delta) || 0), 0);
  const delta = Math.max(0, newScore - prevAwarded);
  if (delta <= 0) return null;

  const { balance: newBalance, earned: newEarned } = await changeBalance(studentId, delta, delta);

  const { data: ledger, error: lErr } = await supabase
    .from('student_point_ledger')
    .insert({
      student_id: studentId,
      delta,
      balance_after: newBalance,
      reason: 'assignment_score',
      assignment_id: assignmentId,
      submission_id: submission.id,
      note: `Điểm bài tập (+${delta})`,
    })
    .select('*')
    .single();
  if (lErr) throw lErr;

  return { delta, balance: newBalance, earned: newEarned, ledger };
}

/** Thưởng sao sau một trận Kéo co. Giới hạn mỗi ngày do nơi gọi tính. */
async function awardBattle(studentId, stars) {
  const { balance } = await changeBalance(studentId, stars, stars);
  const { error } = await supabase.from('student_point_ledger').insert({
    student_id: studentId, delta: stars, balance_after: balance, reason: 'battle', note: `Kéo co cả lớp (+${stars})`,
  });
  if (error) throw error;
}

async function getWallet(studentId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('shop_points_balance, shop_points_earned')
    .eq('id', studentId)
    .single();
  if (error) throw error;
  return {
    balance: Number(data?.shop_points_balance) || 0,
    earned: Number(data?.shop_points_earned) || 0,
  };
}

async function listLedger(studentId, limit = 30) {
  const { data, error } = await supabase
    .from('student_point_ledger')
    .select('id, delta, balance_after, reason, assignment_id, submission_id, note, created_at')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false })
    .limit(Math.min(100, Math.max(1, limit)));
  if (error) throw error;
  return data || [];
}

module.exports = {
  changeBalance,
  awardFromSubmission,
  awardBattle,
  getWallet,
  listLedger,
};
