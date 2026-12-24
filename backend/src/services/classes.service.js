const { supabase } = require('../config/database');
const { parsePagination, buildPaginationResponse } = require('../utils/pagination');
const studentsService = require('./students.service');
const { countInclusiveCalendarMonths } = require('../utils/tuitionMonths');
const { enrichClassRows, loadProfilesByIds } = require('../utils/enrichClassRows');

function validateClassDates(start_date, end_date) {
  const start = start_date ? String(start_date).slice(0, 10) : '';
  if (!start) {
    const err = new Error('Ngày bắt đầu không được để trống');
    err.statusCode = 400;
    throw err;
  }
  const end = end_date ? String(end_date).slice(0, 10) : '';
  if (!end) {
    const err = new Error('Ngày kết thúc không được để trống');
    err.statusCode = 400;
    throw err;
  }
  if (end < start) {
    const err = new Error('Ngày kết thúc không được trước ngày bắt đầu');
    err.statusCode = 400;
    throw err;
  }
}

function normalizeEndDate(end_date) {
  if (end_date === undefined) return undefined;
  return end_date ? String(end_date).slice(0, 10) : null;
}

/** Lương giáo viên không gửi cho học sinh. */
const hideTeacherPay = ({ teacher_pay_policy: _policy, teacher_pay_amount: _amount, ...row }) => row;

const getEnrolledClassIds = async (studentId) => {
  const { data, error } = await supabase
    .from('class_students')
    .select('class_id')
    .eq('student_id', studentId);
  if (error) throw error;
  return (data || []).map((e) => e.class_id);
};

const getAll = async (queryParams, currentUser = null) => {
  const { page, limit, offset, sortBy, sortOrder, search } = parsePagination(queryParams);
  const allowedSort = ['name', 'status', 'start_date', 'created_at'];
  const sort = allowedSort.includes(sortBy) ? sortBy : 'created_at';
  const statusFilter = queryParams.status || null;

  // If student, get their enrolled class IDs first
  let enrolledClassIds = null;
  if (currentUser && currentUser.role === 'student') {
    enrolledClassIds = await getEnrolledClassIds(currentUser.id);
    // If student has no classes, return empty
    if (enrolledClassIds.length === 0) {
      return {
        data: [],
        pagination: buildPaginationResponse(0, page, limit),
      };
    }
  }

  // Count query
  let countQuery = supabase.from('classes').select('id', { count: 'exact', head: true });
  if (search) {
    countQuery = countQuery.or(`name.ilike.%${search}%,description.ilike.%${search}%`);
  }
  if (statusFilter) {
    countQuery = countQuery.eq('status', statusFilter);
  }
  // Role-based filtering
  if (currentUser && currentUser.role === 'teacher') {
    countQuery = countQuery.eq('teacher_id', currentUser.id);
  }
  if (enrolledClassIds) {
    countQuery = countQuery.in('id', enrolledClassIds);
  }

  const { count: total, error: countError } = await countQuery;
  if (countError) throw countError;

  // Data query — không embed FK (Supabase có thể thiếu quan hệ trong schema cache)
  let dataQuery = supabase.from('classes').select('*');

  if (search) {
    dataQuery = dataQuery.or(`name.ilike.%${search}%,description.ilike.%${search}%`);
  }
  if (statusFilter) {
    dataQuery = dataQuery.eq('status', statusFilter);
  }
  // Role-based filtering
  if (currentUser && currentUser.role === 'teacher') {
    dataQuery = dataQuery.eq('teacher_id', currentUser.id);
  }
  if (enrolledClassIds) {
    dataQuery = dataQuery.in('id', enrolledClassIds);
  }

  dataQuery = dataQuery
    .order(sort, { ascending: sortOrder === 'ASC' })
    .range(offset, offset + limit - 1);

  const { data, error } = await dataQuery;
  if (error) throw error;

  const enrichedRows = await enrichClassRows(data || []);

  // Get student counts for these classes
  const classIds = enrichedRows.map((c) => c.id);
  let studentCounts = {};
  if (classIds.length > 0) {
    const { data: csData, error: csError } = await supabase
      .from('class_students')
      .select('class_id')
      .in('class_id', classIds);
    if (csError) throw csError;

    for (const row of (csData || [])) {
      studentCounts[row.class_id] = (studentCounts[row.class_id] || 0) + 1;
    }
  }

  const now = new Date();
  const rows = enrichedRows.map((rest) => {
    // Auto-compute display status from dates
    let displayStatus = rest.status || 'active';
    if (rest.start_date && rest.end_date) {
      const start = new Date(rest.start_date);
      const end = new Date(rest.end_date);
      if (now < start) displayStatus = 'upcoming';
      else if (now > end) displayStatus = 'completed';
      else displayStatus = 'active';
    } else if (rest.end_date && now > new Date(rest.end_date)) {
      displayStatus = 'completed';
    } else if (rest.start_date && now < new Date(rest.start_date)) {
      displayStatus = 'upcoming';
    }
    return {
      ...rest,
      status: displayStatus,
      student_count: studentCounts[rest.id] || 0,
    };
  });

  return {
    data: currentUser?.role === 'student' ? rows.map(hideTeacherPay) : rows,
    pagination: buildPaginationResponse(total || 0, page, limit),
  };
};

const getById = async (id, currentUser) => {
  const isStudent = currentUser?.role === 'student';
  if (isStudent && !(await getEnrolledClassIds(currentUser.id)).includes(id)) return null;

  const { data, error } = await supabase
    .from('classes')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }

  // Get student count
  const { count, error: countError } = await supabase
    .from('class_students')
    .select('id', { count: 'exact', head: true })
    .eq('class_id', id);
  if (countError) throw countError;

  const [enriched] = await enrichClassRows([isStudent ? hideTeacherPay(data) : data]);
  return {
    ...enriched,
    student_count: count || 0,
  };
};

const getOverview = async (classId, currentUser) => {
  const isStudent = currentUser?.role === 'student';
  if (isStudent && !(await getEnrolledClassIds(currentUser.id)).includes(classId)) return null;

  // 1. Class info
  const { data: classInfo, error: classErr } = await supabase
    .from('classes')
    .select('*')
    .eq('id', classId)
    .single();
  if (classErr) {
    if (classErr.code === 'PGRST116') return null;
    throw classErr;
  }

  const [classRow] = await enrichClassRows([classInfo]);
  const classRest = isStudent ? hideTeacherPay(classRow) : classRow;

  // 2. Students
  const { data: studentsRaw, error: studErr } = await supabase
    .from('class_students')
    .select('id, enrolled_at, enrollment_date, status, student_id')
    .eq('class_id', classId);
  if (studErr) throw studErr;
  const classEnd = classRest.end_date || null;
  const profileMap = await loadProfilesByIds((studentsRaw || []).map((r) => r.student_id));
  const students = (studentsRaw || []).map((r) => ({
    ...(profileMap.get(String(r.student_id)) || {}),
    enrollment_id: r.id,
    enrolled_at: r.enrolled_at,
    enrollment_date: r.enrollment_date,
    enrollment_status: r.status,
    tuition_months_to_class_end: countInclusiveCalendarMonths(r.enrollment_date, classEnd),
  })).sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));

  // 3. Lessons
  let lessonsQuery = supabase
    .from('lessons')
    .select('id, title, content_type, is_published, order_index, created_at')
    .eq('class_id', classId);
  if (isStudent) lessonsQuery = lessonsQuery.eq('is_published', true);
  const { data: lessons, error: lesErr } = await lessonsQuery
    .order('order_index', { ascending: true });
  if (lesErr) throw lesErr;

  // 4. Assignments with question count
  let assignmentsQuery = supabase
    .from('assignments')
    .select('id, title, assignment_type, due_date, total_points, is_published, time_limit_minutes, created_at')
    .eq('class_id', classId);
  if (isStudent) assignmentsQuery = assignmentsQuery.eq('is_published', true);
  const { data: assignments, error: assErr } = await assignmentsQuery
    .order('created_at', { ascending: false });
  if (assErr) throw assErr;

  const assignmentIds = (assignments || []).map(a => a.id);
  let questionCounts = {};
  if (assignmentIds.length > 0) {
    const { data: qData } = await supabase
      .from('assignment_questions')
      .select('assignment_id')
      .in('assignment_id', assignmentIds);
    for (const row of (qData || [])) {
      questionCounts[row.assignment_id] = (questionCounts[row.assignment_id] || 0) + 1;
    }
  }

  // 5. Submissions/Grades for all assignments in this class (học viên chỉ nhận điểm của mình)
  let grades = [];
  if (assignmentIds.length > 0) {
    let submissionsQuery = supabase
      .from('submissions')
      .select('id, assignment_id, student_id, status, score, submitted_at, graded_at')
      .in('assignment_id', assignmentIds);
    if (isStudent) submissionsQuery = submissionsQuery.eq('student_id', currentUser.id);
    const { data: subs, error: subErr } = await submissionsQuery;
    if (subErr) throw subErr;
    grades = subs || [];
  }

  // Build grade matrix: student → assignment → score
  const studentIds = students.map(s => s.id);
  const gradeMatrix = {};
  for (const s of students) {
    if (isStudent && s.id !== currentUser.id) continue;
    gradeMatrix[s.id] = { student: s, scores: {} };
  }
  for (const g of grades) {
    if (gradeMatrix[g.student_id]) {
      gradeMatrix[g.student_id].scores[g.assignment_id] = {
        submission_id: g.id,
        status: g.status,
        score: g.score,
        submitted_at: g.submitted_at,
        graded_at: g.graded_at,
      };
    }
  }

  // Stats
  const totalSubmissions = grades.length;
  const gradedSubmissions = grades.filter(g => g.status === 'graded').length;
  const avgScore = gradedSubmissions > 0
    ? (grades.filter(g => g.status === 'graded').reduce((sum, g) => sum + (g.score || 0), 0) / gradedSubmissions).toFixed(1)
    : null;

  // Auto-compute display status from dates
  const now2 = new Date();
  let displayStatus = classRest.status || 'active';
  if (classRest.start_date && classRest.end_date) {
    const start = new Date(classRest.start_date);
    const end = new Date(classRest.end_date);
    if (now2 < start) displayStatus = 'upcoming';
    else if (now2 > end) displayStatus = 'completed';
    else displayStatus = 'active';
  } else if (classRest.end_date && now2 > new Date(classRest.end_date)) {
    displayStatus = 'completed';
  } else if (classRest.start_date && now2 < new Date(classRest.start_date)) {
    displayStatus = 'upcoming';
  }

  return {
    classInfo: {
      ...classRest,
      status: displayStatus,
    },
    students: isStudent ? students.filter((s) => s.id === currentUser.id) : students,
    lessons: lessons || [],
    assignments: (assignments || []).map(a => ({
      ...a,
      question_count: questionCounts[a.id] || 0,
    })),
    gradeMatrix: Object.values(gradeMatrix),
    stats: {
      student_count: students.length,
      lesson_count: (lessons || []).length,
      assignment_count: (assignments || []).length,
      total_submissions: totalSubmissions,
      graded_submissions: gradedSubmissions,
      avg_score: avgScore,
    },
  };
};

const create = async (data) => {
  const { name, subject_id, teacher_id, max_students, status, start_date, end_date, description } = data;
  validateClassDates(start_date, end_date);
  const normalizedEnd = normalizeEndDate(end_date);
  const { data: row, error } = await supabase
    .from('classes')
    .insert({
      name,
      subject_id,
      teacher_id,
      max_students: max_students || 30,
      status: status || 'active',
      start_date: String(start_date).slice(0, 10),
      end_date: normalizedEnd,
      description,
    })
    .select()
    .single();

  if (error) throw error;
  return row;
};

const update = async (id, data) => {
  const { name, subject_id, teacher_id, max_students, status, start_date, end_date, description,
    fee_policy, fee_amount, billing_day, sessions_per_period,
    teacher_pay_policy, teacher_pay_amount } = data;

  if (start_date !== undefined || end_date !== undefined) {
    const { data: current, error: curErr } = await supabase
      .from('classes')
      .select('start_date, end_date')
      .eq('id', id)
      .single();
    if (curErr) throw curErr;
    const nextStart = start_date !== undefined ? start_date : current.start_date;
    const nextEnd = end_date !== undefined ? normalizeEndDate(end_date) : current.end_date;
    validateClassDates(nextStart, nextEnd);
  }

  const updateObj = {};
  if (name !== undefined) updateObj.name = name;
  if (subject_id !== undefined) updateObj.subject_id = subject_id;
  if (teacher_id !== undefined) updateObj.teacher_id = teacher_id;
  if (max_students !== undefined) updateObj.max_students = max_students;
  if (status !== undefined) updateObj.status = status;
  if (start_date !== undefined) updateObj.start_date = String(start_date).slice(0, 10);
  if (end_date !== undefined) updateObj.end_date = normalizeEndDate(end_date);
  if (description !== undefined) updateObj.description = description;
  if (fee_policy !== undefined) updateObj.fee_policy = fee_policy || null;
  if (fee_amount !== undefined) updateObj.fee_amount = fee_amount;
  if (billing_day !== undefined) updateObj.billing_day = billing_day;
  if (sessions_per_period !== undefined) updateObj.sessions_per_period = sessions_per_period;
  if (teacher_pay_policy !== undefined) updateObj.teacher_pay_policy = teacher_pay_policy || 'none';
  if (teacher_pay_amount !== undefined) updateObj.teacher_pay_amount = teacher_pay_amount;
  updateObj.updated_at = new Date().toISOString();

  const { data: row, error } = await supabase
    .from('classes')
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
    .from('classes')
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

const getStudents = async (classId) => {
  const { data: clsRow } = await supabase
    .from('classes')
    .select('end_date')
    .eq('id', classId)
    .maybeSingle();
  const classEnd = clsRow?.end_date || null;

  const { data, error } = await supabase
    .from('class_students')
    .select('id, enrolled_at, enrollment_date, status, student_id')
    .eq('class_id', classId);

  if (error) throw error;

  const profileMap = await loadProfilesByIds((data || []).map((r) => r.student_id));

  return (data || []).map((row) => ({
    ...(profileMap.get(String(row.student_id)) || {}),
    enrollment_id: row.id,
    enrolled_at: row.enrolled_at,
    enrollment_date: row.enrollment_date,
    enrollment_status: row.status,
    tuition_months_to_class_end: countInclusiveCalendarMonths(row.enrollment_date, classEnd),
  })).sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
};

const addStudent = async (classId, studentId, options = {}) => {
  // Check class capacity
  const { data: classInfo, error: classError } = await supabase
    .from('classes')
    .select('max_students')
    .eq('id', classId)
    .single();

  if (classError || !classInfo) {
    throw { statusCode: 404, message: 'Class not found' };
  }

  // Check if already enrolled — trước khi xét sĩ số, vì lớp đầy có thể đầy bởi chính em này
  const { data: existing } = await supabase
    .from('class_students')
    .select('id')
    .eq('class_id', classId)
    .eq('student_id', studentId)
    .maybeSingle();

  if (existing) {
    throw { statusCode: 409, message: 'Student already enrolled in this class' };
  }

  const { count, error: countError } = await supabase
    .from('class_students')
    .select('id', { count: 'exact', head: true })
    .eq('class_id', classId);
  if (countError) throw countError;

  // max_students NULL = không giới hạn
  if (classInfo.max_students !== null && count >= classInfo.max_students) {
    throw { statusCode: 400, message: 'Class is full' };
  }

  const enrollDate = (options.enrollment_date && String(options.enrollment_date).slice(0, 10))
    || new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('class_students')
    .insert({
      class_id: classId,
      student_id: studentId,
      enrollment_date: enrollDate,
      enrolled_at: `${enrollDate}T12:00:00.000Z`,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
};

const removeStudent = async (classId, studentId) => {
  const { data, error } = await supabase
    .from('class_students')
    .delete()
    .eq('class_id', classId)
    .eq('student_id', studentId)
    .select()
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return data;
};

const addStudentsBatch = async (classId, studentIds, options = {}) => {
  // Check class capacity
  const { data: classInfo, error: classError } = await supabase
    .from('classes')
    .select('max_students')
    .eq('id', classId)
    .single();

  if (classError || !classInfo) {
    throw { statusCode: 404, message: 'Class not found' };
  }

  const { count, error: countError } = await supabase
    .from('class_students')
    .select('id', { count: 'exact', head: true })
    .eq('class_id', classId);
  if (countError) throw countError;

  const remaining = classInfo.max_students - (count || 0);
  if (remaining <= 0) {
    throw { statusCode: 400, message: 'Lớp đã đầy' };
  }

  // Filter out already enrolled
  const { data: existing } = await supabase
    .from('class_students')
    .select('student_id')
    .eq('class_id', classId)
    .in('student_id', studentIds);

  const existingIds = (existing || []).map(e => e.student_id);
  const newIds = studentIds.filter(id => !existingIds.includes(id));

  if (newIds.length === 0) {
    return { added: 0, skipped: studentIds.length, message: 'Tất cả học sinh đã có trong lớp' };
  }

  // Limit to remaining capacity
  const toAdd = newIds.slice(0, remaining);
  const enrollDate = (options.enrollment_date && String(options.enrollment_date).slice(0, 10))
    || new Date().toISOString().slice(0, 10);
  const rows = toAdd.map(student_id => ({
    class_id: classId,
    student_id,
    enrollment_date: enrollDate,
    enrolled_at: `${enrollDate}T12:00:00.000Z`,
  }));

  const { data, error } = await supabase
    .from('class_students')
    .insert(rows)
    .select();

  if (error) throw error;

  return {
    added: toAdd.length,
    skipped: existingIds.length,
    capacityExceeded: newIds.length > remaining ? newIds.length - remaining : 0,
  };
};

/** Tạo tài khoản học sinh mới và ghi danh vào lớp trong một bước */
const createStudentAndEnroll = async (classId, studentData, options = {}) => {
  const { full_name, email, phone, password } = studentData || {};
  if (!full_name?.trim()) {
    throw { statusCode: 400, message: 'Họ tên học sinh không được để trống' };
  }
  if (!email?.trim() && !phone?.trim()) {
    throw { statusCode: 400, message: 'Cần ít nhất email hoặc số điện thoại' };
  }

  let student;
  try {
    student = await studentsService.create({
      full_name: full_name.trim(),
      email: email?.trim() || null,
      phone: phone?.trim() || null,
      password: password || 'changeme123',
    });
  } catch (err) {
    if (err.code === '23505' || /duplicate|unique/i.test(err.message || '')) {
      throw { statusCode: 409, message: 'Email đã được sử dụng bởi tài khoản khác' };
    }
    throw err;
  }

  const enrollment = await addStudent(classId, student.id, options);
  return { student, enrollment };
};

const removeStudentsBatch = async (classId, studentIds) => {
  const { data, error } = await supabase
    .from('class_students')
    .delete()
    .eq('class_id', classId)
    .in('student_id', studentIds)
    .select();

  if (error) throw error;

  return { removed: (data || []).length };
};

const endClass = async (classId, currentUser) => {
  const { data: cls, error } = await supabase
    .from('classes')
    .select('id, teacher_id')
    .eq('id', classId)
    .single();
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  if (!cls) return null;

  if (currentUser.role !== 'admin' && cls.teacher_id !== currentUser.id) {
    throw { statusCode: 403, message: 'Chỉ admin hoặc giáo viên chủ nhiệm mới kết thúc lớp' };
  }

  const today = new Date().toISOString().slice(0, 10);
  return update(classId, { end_date: today, status: 'completed' });
};

module.exports = {
  getEnrolledClassIds,
  getAll, getById, getOverview, create, update, remove,
  getStudents, addStudent, addStudentsBatch, createStudentAndEnroll,
  removeStudent, removeStudentsBatch,
  endClass,
};
