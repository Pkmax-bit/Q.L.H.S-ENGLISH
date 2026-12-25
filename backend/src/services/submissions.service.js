const { supabase } = require('../config/database');
const { parsePagination, buildPaginationResponse } = require('../utils/pagination');
const fetchAll = require('../utils/fetchAll');
const { getEnrolledClassIds } = require('./classes.service');
const { isOverdue, isLate } = require('../utils/deadline');

const assertAttemptLeft = async (assignment, studentId) => {
  const { count, error } = await supabase
    .from('submissions')
    .select('*', { count: 'exact', head: true })
    .eq('assignment_id', assignment.id)
    .eq('student_id', studentId)
    .in('status', ['submitted', 'graded']);
  if (error) throw error;

  const done = count ?? 0;
  if (assignment.allow_retake !== true) {
    if (done >= 1) throw { statusCode: 409, message: 'Bạn đã nộp bài này rồi' };
    return;
  }
  const max = Number(assignment.max_attempts);
  if (max > 0 && done >= max) {
    throw { statusCode: 403, message: `Bạn đã dùng hết ${max} lượt làm bài cho bài tập này` };
  }
};

// Đồng hồ của máy học viên có thể sai nên thời gian đã trôi do máy chủ tính
const withElapsed = (row) => ({
  ...row,
  elapsed_seconds: Math.max(0, Math.floor((Date.now() - new Date(row.started_at)) / 1000)),
});

const getSavedAnswers = async (submissionId) => {
  const { data, error } = await supabase
    .from('submission_answers')
    .select('question_id, answer_text, selected_option_index')
    .eq('submission_id', submissionId);
  if (error) throw error;
  return data || [];
};

/**
 * Start a submission (student begins an assignment).
 * Nếu assignments.allow_retake = true, học sinh đã nộp vẫn có thể tạo lượt mới (submission mới).
 */
const start = async (assignmentId, studentId) => {
  const { data: assignment, error: aErr } = await supabase
    .from('assignments')
    .select('id, class_id, total_points, is_published, due_date, allow_retake, max_attempts')
    .eq('id', assignmentId)
    .single();

  if (aErr || !assignment) {
    throw { statusCode: 404, message: 'Bài tập không tồn tại' };
  }

  // Nộp bài xong là xem được đáp án, nên người ngoài lớp không được bắt đầu
  if (!(await getEnrolledClassIds(studentId)).includes(assignment.class_id)) {
    throw { statusCode: 404, message: 'Bài tập không tồn tại' };
  }

  if (!assignment.is_published) {
    throw { statusCode: 403, message: 'Bài tập chưa được xuất bản' };
  }

  await assertAttemptLeft(assignment, studentId);

  const { data: ipRows, error: ipErr } = await supabase
    .from('submissions')
    .select('*')
    .eq('assignment_id', assignmentId)
    .eq('student_id', studentId)
    .eq('status', 'in_progress')
    .order('created_at', { ascending: false })
    .limit(1);

  if (ipErr) throw ipErr;
  const inProgress = ipRows?.[0] ?? null;

  if (inProgress) {
    return { ...withElapsed(inProgress), saved_answers: await getSavedAnswers(inProgress.id) };
  }

  if (isOverdue(assignment)) {
    throw { statusCode: 403, message: 'Bài tập đã quá hạn nộp' };
  }

  const { data: row, error } = await supabase
    .from('submissions')
    .insert({
      assignment_id: assignmentId,
      student_id: studentId,
      status: 'in_progress',
      total_points: assignment.total_points,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) throw error;

  // Lượt trước có thể vừa nộp xong trong lúc tạo lượt này: đếm lại, hết lượt thì bỏ
  try {
    await assertAttemptLeft(assignment, studentId);
  } catch (err) {
    await supabase.from('submissions').delete().eq('id', row.id);
    throw err;
  }
  return withElapsed(row);
};

/**
 * Lưu các câu vừa đổi khi đang làm. Mỗi câu một dòng nên hai tab hay hai máy không ghi đè cả bài của nhau.
 */
const saveDraft = async (submissionId, answers, studentId) => {
  const { data: submission, error: sErr } = await supabase
    .from('submissions')
    .select('id, assignment_id, status')
    .eq('id', submissionId)
    .eq('student_id', studentId)
    .maybeSingle();
  if (sErr) throw sErr;
  if (!submission) throw { statusCode: 404, message: 'Bài làm không tồn tại' };
  if (submission.status !== 'in_progress') throw { statusCode: 409, message: 'Bài đã được nộp rồi' };

  const { data: questions, error: qErr } = await supabase
    .from('assignment_questions').select('id').eq('assignment_id', submission.assignment_id);
  if (qErr) throw qErr;

  const byQuestion = new Map((Array.isArray(answers) ? answers : []).map((a) => [a?.question_id, a]));
  const rows = (questions || []).filter((q) => byQuestion.has(q.id)).map((q) => {
    const { answer_text: text, selected_option_index: index } = byQuestion.get(q.id);
    return {
      submission_id: submissionId,
      question_id: q.id,
      answer_text: typeof text === 'string' ? text : null,
      selected_option_index: Number.isInteger(index) && index >= 0 && index < 100 ? index : null,
      updated_at: new Date().toISOString(),
    };
  });
  if (rows.length === 0) return;

  const { error } = await supabase
    .from('submission_answers')
    .upsert(rows, { onConflict: 'submission_id,question_id' });
  if (error) throw error;
};

/**
 * Submit answers and finalize.
 * Auto-grades multiple choice questions.
 */
const submit = async (submissionId, answers, studentId) => {
  // Verify ownership
  const { data: submission, error: sErr } = await supabase
    .from('submissions')
    .select('*, assignments(total_points, time_limit_minutes, due_date)')
    .eq('id', submissionId)
    .eq('student_id', studentId)
    .maybeSingle();

  if (sErr) {
    console.error('[Submit] Error fetching submission:', sErr);
    throw { statusCode: 500, message: 'Lỗi khi lấy thông tin bài làm' };
  }

  if (!submission) {
    throw { statusCode: 404, message: 'Bài làm không tồn tại' };
  }

  if (submission.status !== 'in_progress') {
    throw { statusCode: 409, message: 'Bài đã được nộp rồi' };
  }

  // Get questions for this assignment
  const { data: questions, error: qErr } = await supabase
    .from('assignment_questions')
    .select('*')
    .eq('assignment_id', submission.assignment_id)
    .order('order_index', { ascending: true });

  if (qErr) {
    console.error('[Submit] Error fetching questions:', qErr);
    throw { statusCode: 500, message: 'Lỗi khi lấy câu hỏi' };
  }

  // Máy này chưa có câu trả lời nào cho một câu thì lấy bản đã lưu từ tab hoặc máy khác
  const saved = await getSavedAnswers(submissionId);
  const answerFor = (questionId) => {
    const sent = (answers || []).find((a) => a.question_id === questionId);
    const blank = sent?.answer_text == null && sent?.selected_option_index == null;
    return blank ? saved.find((a) => a.question_id === questionId) : sent;
  };

  // Process answers + auto-grade MCQ
  let autoScore = 0;
  let hasEssay = false;
  const answerRows = [];

  for (const q of (questions || [])) {
    const answer = answerFor(q.id);
    const answerText = answer?.answer_text || null;
    const selectedIndex = answer?.selected_option_index ?? null;

    let isCorrect = null;
    let questionScore = null;

    if (q.question_type === 'multiple_choice' && q.options) {
      // Auto-grade: check if selected option is correct
      const opts = Array.isArray(q.options) ? q.options : [];
      if (selectedIndex !== null && selectedIndex >= 0 && selectedIndex < opts.length) {
        isCorrect = opts[selectedIndex]?.is_correct === true;
        questionScore = isCorrect ? (q.points || 0) : 0;
        autoScore += questionScore;
      } else {
        isCorrect = false;
        questionScore = 0;
      }
    } else {
      // Essay — needs manual grading
      hasEssay = true;
    }

    answerRows.push({
      submission_id: submissionId,
      question_id: q.id,
      answer_text: answerText,
      selected_option_index: selectedIndex,
      is_correct: isCorrect,
      score: questionScore,
    });
  }

  // Insert/upsert answers
  if (answerRows.length > 0) {
    // Try upsert first, fallback to delete+insert
    const { error: insertErr } = await supabase
      .from('submission_answers')
      .upsert(answerRows, { onConflict: 'submission_id,question_id' });
    
    if (insertErr) {
      console.error('[Submit] Upsert error, trying delete+insert:', insertErr);
      // Fallback: delete existing answers and insert fresh
      await supabase
        .from('submission_answers')
        .delete()
        .eq('submission_id', submissionId);
      
      const { error: insertErr2 } = await supabase
        .from('submission_answers')
        .insert(answerRows);
      
      if (insertErr2) {
        console.error('[Submit] Insert error:', insertErr2);
        throw { statusCode: 500, message: 'Lỗi khi lưu câu trả lời: ' + (insertErr2.message || 'Unknown') };
      }
    }
  }

  // Calculate time spent
  const startedAt = new Date(submission.started_at);
  const now = new Date();
  const timeSpent = Math.floor((now - startedAt) / 1000);

  // Bài tự luận hoặc nộp trễ phải chờ giáo viên chốt điểm
  const needsTeacher = hasEssay
    || isLate(submission.assignments, { started_at: submission.started_at, submitted_at: now });
  const finalStatus = needsTeacher ? 'submitted' : 'graded';

  // Build update — start minimal, add optional columns
  const updateData = {
    status: finalStatus,
    submitted_at: now.toISOString(),
  };

  if (!needsTeacher) {
    updateData.score = autoScore;
    updateData.graded_at = now.toISOString();
  }

  // Try full update with all columns first
  const fullUpdate = {
    ...updateData,
    auto_score: autoScore,
    time_spent_seconds: timeSpent,
    updated_at: now.toISOString(),
  };

  let { data: updated, error: updateErr } = await supabase
    .from('submissions')
    .update(fullUpdate)
    .eq('id', submissionId)
    .eq('status', 'in_progress')
    .select()
    .maybeSingle();

  if (updateErr) {
    console.error('[Submit] Full update failed:', JSON.stringify(updateErr));

    // Fallback: minimal update (only core columns)
    const { data: d2, error: e2 } = await supabase
      .from('submissions')
      .update(updateData)
      .eq('id', submissionId)
      .eq('status', 'in_progress')
      .select()
      .maybeSingle();

    if (e2) {
      console.error('[Submit] Minimal update also failed:', JSON.stringify(e2));
      throw { statusCode: 500, message: 'Lỗi khi cập nhật bài nộp: ' + (e2.message || updateErr.message) };
    }
    updated = d2;
  }

  // Một yêu cầu nộp khác đã xong trước
  if (!updated) throw { statusCode: 409, message: 'Bài đã được nộp rồi' };

  if (updated.status === 'graded') {
    try {
      const shopPoints = require('./shopPoints.service');
      await shopPoints.awardFromSubmission(updated);
    } catch (awardErr) {
      console.error('[Submit] shop points award failed:', awardErr?.message || awardErr);
    }
  }

  return updated;
};

/**
 * Get submission detail with answers.
 */
const getById = async (submissionId, currentUser) => {
  const { data, error } = await supabase
    .from('submissions')
    .select(`
      *,
      assignments(id, title, class_id, total_points, assignment_type, time_limit_minutes, due_date),
      profiles!submissions_student_id_fkey(id, full_name, email),
      grader:profiles!submissions_graded_by_fkey(id, full_name)
    `)
    .eq('id', submissionId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }

  const isStudent = currentUser?.role === 'student';
  if (isStudent && data.student_id !== currentUser.id) return null;
  // Câu trả lời kèm đáp án đúng, nên chưa nộp thì học viên chưa được xem
  if (isStudent && data.status === 'in_progress') return null;

  // Get answers with questions
  const { data: answers, error: aErr } = await supabase
    .from('submission_answers')
    .select(`
      *,
      assignment_questions(id, question_text, question_type, options, correct_answer, points, order_index, file_url, youtube_url)
    `)
    .eq('submission_id', submissionId)
    .order('created_at', { ascending: true });

  if (aErr) throw aErr;

  // Đáp án mẫu bài tự luận chỉ mở cho học viên khi giáo viên đã chấm
  if (isStudent && data.status !== 'graded') {
    for (const { assignment_questions: question } of answers || []) {
      if (question) question.correct_answer = null;
    }
  }

  return {
    ...data,
    is_late: isLate(data.assignments, data),
    assignment_title: data.assignments?.title || null,
    student_name: data.profiles?.full_name || null,
    student_email: data.profiles?.email || null,
    grader_name: data.grader?.full_name || null,
    answers: (answers || []).map(a => ({
      ...a,
      question: a.assignment_questions || null,
    })).sort((a, b) => (a.question?.order_index ?? 0) - (b.question?.order_index ?? 0)),
  };
};

/**
 * Bài nộp hiện tại (ưu tiên in_progress) + lịch sử các lượt + thống kê giới hạn.
 */
const getByStudentAndAssignment = async (assignmentId, studentId) => {
  const { data: rows, error } = await supabase
    .from('submissions')
    .select(
      'id, status, score, auto_score, manual_score, submitted_at, started_at, created_at, time_spent_seconds, total_points'
    )
    .eq('assignment_id', assignmentId)
    .eq('student_id', studentId)
    .order('created_at', { ascending: true });

  if (error) throw error;

  const list = rows || [];
  const completed = list.filter((s) => s.status === 'submitted' || s.status === 'graded');
  const inProgressList = list.filter((s) => s.status === 'in_progress');

  let submission = null;
  if (inProgressList.length > 0) {
    submission = inProgressList[inProgressList.length - 1];
  } else if (completed.length > 0) {
    submission = completed.reduce((best, s) => {
      const ts = new Date(s.submitted_at || s.created_at).getTime();
      const bt = new Date(best.submitted_at || best.created_at).getTime();
      return ts >= bt ? s : best;
    });
  }

  const { data: assignmentMeta } = await supabase
    .from('assignments')
    .select('allow_retake, max_attempts')
    .eq('id', assignmentId)
    .maybeSingle();

  const allowRetakeMeta = assignmentMeta?.allow_retake === true;
  const maxA =
    assignmentMeta?.max_attempts != null && Number(assignmentMeta.max_attempts) > 0
      ? Number(assignmentMeta.max_attempts)
      : null;
  const completedCount = completed.length;
  const unlimited = allowRetakeMeta && maxA == null;
  let remainingSlots = null;
  if (allowRetakeMeta && maxA != null) {
    remainingSlots = Math.max(0, maxA - completedCount);
  }

  const hasInProgress = inProgressList.length > 0;

  const attempts = list.map((s, idx) => ({
    ...s,
    attempt_number: idx + 1,
  }));

  return {
    submission,
    attempts,
    stats: {
      allow_retake: allowRetakeMeta,
      max_attempts: assignmentMeta?.max_attempts ?? null,
      completed_count: completedCount,
      unlimited,
      remaining_slots: unlimited ? null : remainingSlots,
      has_in_progress: hasInProgress,
    },
  };
};

/**
 * List submissions for an assignment (teacher/admin view).
 */
const getByAssignment = async (assignmentId, queryParams = {}) => {
  const { page, limit, offset } = parsePagination(queryParams);

  const { count: total, error: cErr } = await supabase
    .from('submissions')
    .select('id', { count: 'exact', head: true })
    .eq('assignment_id', assignmentId)
    .neq('status', 'in_progress');
  if (cErr) throw cErr;

  const { data, error } = await supabase
    .from('submissions')
    .select(`
      *,
      assignments(time_limit_minutes, due_date),
      profiles!submissions_student_id_fkey(id, full_name, email)
    `)
    .eq('assignment_id', assignmentId)
    .neq('status', 'in_progress')
    .order('submitted_at', { ascending: false })
    .order('id')
    .range(offset, offset + limit - 1);

  if (error) throw error;

  const rows = (data || []).map(row => ({
    ...row,
    is_late: isLate(row.assignments, row),
    student_name: row.profiles?.full_name || null,
    student_email: row.profiles?.email || null,
  }));

  return { data: rows, pagination: buildPaginationResponse(total || 0, page, limit) };
};

/**
 * List all submissions for a student.
 */
const getByStudent = async (studentId, queryParams = {}) => {
  const { page, limit, offset } = parsePagination(queryParams);
  const classId = queryParams.class_id || null;

  let countQuery = supabase
    .from('submissions')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', studentId)
    .neq('status', 'in_progress');

  let dataQuery = supabase
    .from('submissions')
    .select(`
      *,
      assignments(id, title, class_id, total_points, due_date, assignment_type, classes(name))
    `)
    .eq('student_id', studentId)
    .neq('status', 'in_progress');

  if (classId) {
    // Filter by class_id through assignments
    const { data: classAssignments } = await supabase
      .from('assignments')
      .select('id')
      .eq('class_id', classId);
    const ids = (classAssignments || []).map(a => a.id);
    if (ids.length === 0) return { data: [], pagination: buildPaginationResponse(0, page, limit) };
    countQuery = countQuery.in('assignment_id', ids);
    dataQuery = dataQuery.in('assignment_id', ids);
  }

  const { count: total, error: cErr } = await countQuery;
  if (cErr) throw cErr;

  const { data, error } = await dataQuery
    .order('submitted_at', { ascending: false })
    .order('id')
    .range(offset, offset + limit - 1);

  if (error) throw error;

  const rows = (data || []).map(row => ({
    ...row,
    assignment_title: row.assignments?.title || null,
    class_name: row.assignments?.classes?.name || null,
    assignment_total_points: row.assignments?.total_points || null,
    assignment_type: row.assignments?.assignment_type || null,
  }));

  return { data: rows, pagination: buildPaginationResponse(total || 0, page, limit) };
};

/**
 * Teacher grades an essay answer or overall submission.
 */
const grade = async (submissionId, gradeData, grader) => {
  const { feedback } = gradeData;
  const answerGrades = Array.isArray(gradeData.answer_grades) ? gradeData.answer_grades : [];

  // Get submission
  const { data: submission, error: sErr } = await supabase
    .from('submissions')
    .select('*')
    .eq('id', submissionId)
    .single();
  if (sErr || !submission) throw { statusCode: 404, message: 'Bài nộp không tồn tại' };

  if (submission.status === 'in_progress') {
    throw { statusCode: 400, message: 'Học sinh chưa nộp bài này' };
  }

  if (grader.role !== 'admin') {
    const { data: assignment, error: aErr } = await supabase
      .from('assignments').select('class_id').eq('id', submission.assignment_id).maybeSingle();
    if (aErr) throw aErr;
    const { data: cls, error: cErr } = await supabase
      .from('classes').select('teacher_id').eq('id', assignment?.class_id).maybeSingle();
    if (cErr) throw cErr;
    if (cls?.teacher_id !== grader.id) {
      throw { statusCode: 403, message: 'Bạn không phụ trách lớp này' };
    }
  }

  const { data: answers, error: ansErr } = await supabase
    .from('submission_answers').select('id, question_id, score').eq('submission_id', submissionId);
  if (ansErr) throw ansErr;
  const { data: questions, error: qErr } = await supabase
    .from('assignment_questions').select('id, question_type, points').eq('assignment_id', submission.assignment_id);
  if (qErr) throw qErr;

  // Câu trắc nghiệm máy đã chấm vào auto_score, giáo viên chỉ chấm các câu còn lại
  const manual = new Map();
  for (const answer of answers || []) {
    const question = (questions || []).find((q) => q.id === answer.question_id);
    if (question && question.question_type !== 'multiple_choice') {
      manual.set(answer.id, { score: Number(answer.score) || 0, max: question.points ?? 10 });
    }
  }

  // Kiểm tra hết rồi mới ghi, để không lưu dở dang
  for (const { answer_id, score } of answerGrades) {
    const target = manual.get(answer_id);
    if (!target) throw { statusCode: 400, message: 'Câu trả lời không hợp lệ' };
    if (typeof score !== 'number' || !(score >= 0 && score <= target.max)) {
      throw { statusCode: 400, message: `Điểm mỗi câu phải từ 0 đến ${target.max}` };
    }
    target.score = score;
  }

  for (const { answer_id, score, feedback: aFeedback } of answerGrades) {
    const { error } = await supabase
      .from('submission_answers')
      .update({
        score,
        feedback: aFeedback || null,
        is_correct: score > 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', answer_id)
      .eq('submission_id', submissionId);
    if (error) throw error;
  }

  const manualTotal = [...manual.values()].reduce((sum, { score }) => sum + score, 0);
  const totalScore = (Number(submission.auto_score) || 0) + manualTotal;

  const { data: updated, error: updateErr } = await supabase
    .from('submissions')
    .update({
      status: 'graded',
      score: totalScore,
      manual_score: manualTotal,
      feedback: feedback || null,
      graded_by: grader.id,
      graded_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', submissionId)
    .select()
    .single();

  if (updateErr) throw updateErr;

  if (updated?.status === 'graded') {
    try {
      const shopPoints = require('./shopPoints.service');
      await shopPoints.awardFromSubmission(updated);
    } catch (awardErr) {
      console.error('[Grade] shop points award failed:', awardErr?.message || awardErr);
    }
  }

  return updated;
};

/**
 * Get grade book for a class (all assignments + all students).
 */
const getGradeBook = async (classId) => {
  // Get all assignments for this class
  const { data: assignments, error: aErr } = await supabase
    .from('assignments')
    .select('id, title, total_points, due_date, assignment_type')
    .eq('class_id', classId)
    .eq('is_published', true)
    .order('created_at', { ascending: true });
  if (aErr) throw aErr;

  // Get all students in this class
  const { data: enrollments, error: eErr } = await supabase
    .from('class_students')
    .select('student_id, profiles!class_students_student_id_fkey(id, full_name, email)')
    .eq('class_id', classId);
  if (eErr) throw eErr;

  const students = (enrollments || []).map(e => ({
    id: e.profiles?.id || e.student_id,
    full_name: e.profiles?.full_name || '—',
    email: e.profiles?.email || null,
  })).sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));

  const assignmentIds = (assignments || []).map(a => a.id);

  // Get all submissions for these assignments
  let submissions = [];
  if (assignmentIds.length > 0) {
    submissions = await fetchAll(() => supabase
      .from('submissions')
      .select('id, assignment_id, student_id, status, score, submitted_at')
      .in('assignment_id', assignmentIds)
      .neq('status', 'in_progress'));
  }

  // Build lookup: submissionMap[assignmentId][studentId] = submission
  const submissionMap = {};
  for (const sub of submissions) {
    if (!submissionMap[sub.assignment_id]) submissionMap[sub.assignment_id] = {};
    submissionMap[sub.assignment_id][sub.student_id] = sub;
  }

  return {
    assignments: assignments || [],
    students,
    submissionMap,
  };
};

module.exports = {
  start, saveDraft, submit, getById, getByStudentAndAssignment, getByAssignment,
  getByStudent, grade, getGradeBook,
};
