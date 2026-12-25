const { supabase } = require('../config/database');
const response = require('../utils/response');

const find = async (table, columns, id) => {
  const { data, error } = await supabase.from(table).select(columns).eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
};

const FIND = {
  class: async (id) => ({ class_id: id }),
  lesson: (id) => find('lessons', 'class_id, created_by', id),
  assignment: (id) => find('assignments', 'class_id, created_by', id),
  question: async (id) => {
    const row = await find('assignment_questions', 'assignment_id', id);
    return row && FIND.assignment(row.assignment_id);
  },
  submission: async (id) => {
    const row = await find('submissions', 'assignment_id', id);
    return row && FIND.assignment(row.assignment_id);
  },
};

/**
 * Giáo viên chỉ đụng được vào lớp mình dạy, hoặc bài tự soạn chưa gắn lớp. Lớp gửi trong body
 * cũng phải là lớp của mình. Vai trò khác đi tiếp; không tìm thấy thì để controller trả 404.
 */
const ownClass = (kind, param = 'id') => async (req, res, next) => {
  if (req.user.role !== 'teacher') return next();
  try {
    const teaches = async (classId) => (await find('classes', 'teacher_id', classId))?.teacher_id === req.user.id;
    const item = kind && await FIND[kind](req.params[param]);
    const itemOk = !item || (item.class_id ? await teaches(item.class_id) : item.created_by === req.user.id);
    if (itemOk && (!req.body?.class_id || await teaches(req.body.class_id))) return next();
    return response.forbidden(res, 'Bạn không phụ trách lớp này');
  } catch (error) {
    return next(error);
  }
};

module.exports = ownClass;
