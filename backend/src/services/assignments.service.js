const crypto = require('crypto');
const { supabase } = require('../config/database');
const { parsePagination, buildPaginationResponse } = require('../utils/pagination');
const fetchAll = require('../utils/fetchAll');
const { getEnrolledClassIds } = require('./classes.service');

/** Số nguyên dương hoặc null — 0 / rỗng = không giới hạn */
function normalizeMaxAttempts(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  if (Number.isNaN(n) || n <= 0) return null;
  return Math.min(Math.floor(n), 9999);
}

/** Khoảng thời gian (giây) cho Listening exam mode — 1..120, fallback default. */
function normalizeListeningSeconds(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (Number.isNaN(n) || n < 1) return fallback;
  return Math.min(Math.floor(n), 120);
}

/** Bỏ đáp án khỏi câu hỏi trước khi gửi cho học viên đang làm bài */
const withoutAnswers = ({ correct_answer, options, ...question }) => ({
  ...question,
  options: Array.isArray(options) ? options.map(({ is_correct, ...option }) => option) : options,
});

const getAll = async (queryParams, currentUser) => {
  const { page, limit, offset, sortBy, sortOrder, search } = parsePagination(queryParams);
  const allowedSort = ['title', 'assignment_type', 'total_points', 'due_date', 'created_at'];
  const sort = allowedSort.includes(sortBy) ? sortBy : 'created_at';
  const classId = queryParams.class_id || null;
  const typeFilter = queryParams.assignment_type || null;
  const isPublished = queryParams.is_published;

  // Học viên chỉ thấy bài đã publish của lớp mình tham gia
  const enrolledClassIds = currentUser?.role === 'student'
    ? await getEnrolledClassIds(currentUser.id)
    : null;
  if (enrolledClassIds?.length === 0) {
    return { data: [], pagination: buildPaginationResponse(0, page, limit) };
  }

  // Count query
  let countQuery = supabase.from('assignments').select('id', { count: 'exact', head: true });
  if (search) {
    countQuery = countQuery.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
  }
  if (classId) {
    countQuery = countQuery.eq('class_id', classId);
  }
  if (typeFilter) {
    countQuery = countQuery.eq('assignment_type', typeFilter);
  }
  if (isPublished !== undefined) {
    countQuery = countQuery.eq('is_published', isPublished === 'true');
  }
  if (enrolledClassIds) {
    countQuery = countQuery.in('class_id', enrolledClassIds).eq('is_published', true);
  }
  const { count: total, error: countError } = await countQuery;
  if (countError) throw countError;

  // Data query
  let dataQuery = supabase
    .from('assignments')
    .select(`
      *,
      classes(name),
      lessons(title),
      profiles!assignments_created_by_fkey(full_name)
    `);

  if (search) {
    dataQuery = dataQuery.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
  }
  if (classId) {
    dataQuery = dataQuery.eq('class_id', classId);
  }
  if (typeFilter) {
    dataQuery = dataQuery.eq('assignment_type', typeFilter);
  }
  if (isPublished !== undefined) {
    dataQuery = dataQuery.eq('is_published', isPublished === 'true');
  }

  if (enrolledClassIds) {
    dataQuery = dataQuery.in('class_id', enrolledClassIds).eq('is_published', true);
  }

  dataQuery = dataQuery
    .order(sort, { ascending: sortOrder === 'ASC' })
    .order('id')
    .range(offset, offset + limit - 1);

  const { data, error } = await dataQuery;
  if (error) throw error;

  // Get question counts for these assignments
  const assignmentIds = (data || []).map(a => a.id);
  let questionCounts = {};
  if (assignmentIds.length > 0) {
    const qData = await fetchAll(() => supabase
      .from('assignment_questions')
      .select('assignment_id')
      .in('assignment_id', assignmentIds));

    for (const row of qData) {
      questionCounts[row.assignment_id] = (questionCounts[row.assignment_id] || 0) + 1;
    }
  }

  const rows = (data || []).map(row => {
    const { classes, lessons, profiles, ...rest } = row;
    return {
      ...rest,
      class_name: classes?.name || null,
      lesson_title: lessons?.title || null,
      created_by_name: profiles?.full_name || null,
      question_count: questionCounts[row.id] || 0,
    };
  });

  return {
    data: rows,
    pagination: buildPaginationResponse(total || 0, page, limit),
  };
};

const getById = async (id, currentUser) => {
  const { data, error } = await supabase
    .from('assignments')
    .select(`
      *,
      classes(name),
      lessons(title),
      profiles!assignments_created_by_fkey(full_name)
    `)
    .eq('id', id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }

  const isStudent = currentUser?.role === 'student';
  if (isStudent) {
    const enrolledClassIds = await getEnrolledClassIds(currentUser.id);
    if (!data.is_published || !enrolledClassIds.includes(data.class_id)) return null;
  }

  const { classes, lessons, profiles, ...rest } = data;
  const assignment = {
    ...rest,
    class_name: classes?.name || null,
    lesson_title: lessons?.title || null,
    created_by_name: profiles?.full_name || null,
  };

  // Get questions — options are stored as JSONB in assignment_questions.options
  const { data: questions, error: qError } = await supabase
    .from('assignment_questions')
    .select('*')
    .eq('assignment_id', id)
    .order('order_index', { ascending: true });
  if (qError) throw qError;

  assignment.questions = isStudent ? (questions || []).map(withoutAnswers) : questions || [];

  return assignment;
};

const create = async (data) => {
  const {
    title, class_id, lesson_id, description, assignment_type, due_date,
    total_points, is_published, is_template, time_limit_minutes,
    allow_retake, max_attempts, created_by,
    listening_exam_mode, listening_answer_seconds,
    listening_part34_answer_seconds, listening_directions_seconds,
  } = data;

  const examMode = listening_exam_mode === true;

  const { data: row, error } = await supabase
    .from('assignments')
    .insert({
      title,
      class_id,
      lesson_id,
      description,
      assignment_type: assignment_type || 'mixed',
      due_date,
      total_points: total_points || 100,
      is_published: is_published || false,
      is_template: is_template || false,
      time_limit_minutes,
      allow_retake: allow_retake === true,
      max_attempts: allow_retake === true ? normalizeMaxAttempts(max_attempts) : null,
      listening_exam_mode: examMode,
      listening_answer_seconds: normalizeListeningSeconds(listening_answer_seconds, 5),
      listening_part34_answer_seconds: normalizeListeningSeconds(listening_part34_answer_seconds, 8),
      listening_directions_seconds: normalizeListeningSeconds(listening_directions_seconds, 25),
      created_by,
    })
    .select()
    .single();

  if (error) throw error;
  return row;
};

const update = async (id, data) => {
  const {
    title, class_id, lesson_id, description, assignment_type, due_date,
    total_points, is_published, is_template, time_limit_minutes,
    allow_retake, max_attempts,
    listening_exam_mode, listening_answer_seconds,
    listening_part34_answer_seconds, listening_directions_seconds,
  } = data;

  const updateObj = {};
  if (title !== undefined) updateObj.title = title;
  if (class_id !== undefined) updateObj.class_id = class_id;
  if (lesson_id !== undefined) updateObj.lesson_id = lesson_id;
  if (description !== undefined) updateObj.description = description;
  if (assignment_type !== undefined) updateObj.assignment_type = assignment_type;
  if (due_date !== undefined) updateObj.due_date = due_date;
  if (total_points !== undefined) updateObj.total_points = total_points;
  if (is_published !== undefined) updateObj.is_published = is_published;
  if (is_template !== undefined) updateObj.is_template = is_template;
  if (time_limit_minutes !== undefined) updateObj.time_limit_minutes = time_limit_minutes;
  if (allow_retake !== undefined) updateObj.allow_retake = allow_retake === true;
  if (allow_retake === false) {
    updateObj.max_attempts = null;
  } else if (max_attempts !== undefined) {
    updateObj.max_attempts = normalizeMaxAttempts(max_attempts);
  }
  if (listening_exam_mode !== undefined) updateObj.listening_exam_mode = listening_exam_mode === true;
  if (listening_answer_seconds !== undefined) {
    updateObj.listening_answer_seconds = normalizeListeningSeconds(listening_answer_seconds, 5);
  }
  if (listening_part34_answer_seconds !== undefined) {
    updateObj.listening_part34_answer_seconds = normalizeListeningSeconds(listening_part34_answer_seconds, 8);
  }
  if (listening_directions_seconds !== undefined) {
    updateObj.listening_directions_seconds = normalizeListeningSeconds(listening_directions_seconds, 25);
  }
  updateObj.updated_at = new Date().toISOString();

  const { data: row, error } = await supabase
    .from('assignments')
    .update(updateObj)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return row;
};

const remove = async (id) => {
  const { data, error } = await supabase
    .from('assignments')
    .delete()
    .eq('id', id)
    .select('id')
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return data;
};

const addQuestion = async (assignmentId, data) => {
  const { question_text, question_type, options, correct_answer, points, order_index, file_url, youtube_url, toeic_meta } = data;
  const { data: row, error } = await supabase
    .from('assignment_questions')
    .insert({
      assignment_id: assignmentId,
      question_text,
      question_type,
      options: options || null,
      correct_answer,
      points: points || 10,
      order_index: order_index || 0,
      file_url,
      youtube_url,
      toeic_meta: toeic_meta ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return row;
};

const updateQuestion = async (questionId, data) => {
  const { question_text, question_type, options, correct_answer, points, order_index, file_url, youtube_url, toeic_meta } = data;

  const updateObj = {};
  if (question_text !== undefined) updateObj.question_text = question_text;
  if (question_type !== undefined) updateObj.question_type = question_type;
  if (options !== undefined) updateObj.options = options;
  if (correct_answer !== undefined) updateObj.correct_answer = correct_answer;
  if (points !== undefined) updateObj.points = points;
  if (order_index !== undefined) updateObj.order_index = order_index;
  if (file_url !== undefined) updateObj.file_url = file_url;
  if (youtube_url !== undefined) updateObj.youtube_url = youtube_url;
  if (toeic_meta !== undefined) updateObj.toeic_meta = toeic_meta;

  const { data: row, error } = await supabase
    .from('assignment_questions')
    .update(updateObj)
    .eq('id', questionId)
    .select()
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return row;
};

const removeQuestion = async (questionId) => {
  const { data, error } = await supabase
    .from('assignment_questions')
    .delete()
    .eq('id', questionId)
    .select('id')
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return data;
};

const toQuestionRow = (assignmentId, q, idx) => ({
  assignment_id: assignmentId,
  question_text: q.question_text || q.text || '',
  question_type: q.question_type || 'essay',
  options: q.options || null,
  correct_answer: q.correct_answer || '',
  points: q.points || 10,
  order_index: q.order_index ?? idx,
  file_url: q.file_url || null,
  youtube_url: q.youtube_url || null,
  toeic_meta: q.toeic_meta ?? null,
});

/**
 * Bulk insert multiple questions for an assignment.
 * @param {string} assignmentId
 * @param {Array} questions - array of question objects
 * @returns {Array} inserted rows
 */
const bulkAddQuestions = async (assignmentId, questions) => {
  if (!questions || questions.length === 0) return [];

  const rows = questions.map((q, idx) => toQuestionRow(assignmentId, q, idx));

  const { data, error } = await supabase
    .from('assignment_questions')
    .insert(rows)
    .select();

  if (error) throw error;
  return data || [];
};

/**
 * Sync questions for an assignment. Câu cũ giữ nguyên id: học viên đang làm và các bài
 * đã nộp trỏ tới id đó, đổi id là mất câu trả lời.
 * @param {string} assignmentId
 * @param {Array} questions - full list of questions to replace with
 * @returns {Array} inserted rows
 */
const syncQuestions = async (assignmentId, questions) => {
  const { data: existing, error: exError } = await supabase
    .from('assignment_questions')
    .select('id')
    .eq('assignment_id', assignmentId);
  if (exError) throw exError;

  const unused = new Set((existing || []).map((q) => q.id));
  const rows = (questions || []).map((q, idx) => ({
    id: unused.delete(q.id) ? q.id : crypto.randomUUID(),
    ...toQuestionRow(assignmentId, q, idx),
  }));

  let saved = [];
  if (rows.length > 0) {
    const { data, error } = await supabase
      .from('assignment_questions')
      .upsert(rows, { onConflict: 'id' })
      .select();
    if (error) throw error;
    saved = data || [];
  }

  // Chia nhỏ vì danh sách id nằm trên URL
  const removed = [...unused];
  for (let i = 0; i < removed.length; i += 100) {
    const { error } = await supabase
      .from('assignment_questions')
      .delete()
      .in('id', removed.slice(i, i + 100));
    if (error) throw error;
  }
  return saved;
};

module.exports = {
  getAll, getById, create, update, remove,
  addQuestion, updateQuestion, removeQuestion,
  bulkAddQuestions, syncQuestions,
};
