const { supabase } = require('../config/database');
const { enrichClassRows } = require('../utils/enrichClassRows');

const CLASS_EMBED = 'class:classes(id, name, start_date, max_students, teacher_id)';
const PAGE = 1000;
const MAX_VND = 2_000_000_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** PostgREST trả tối đa 1000 dòng một lần, cộng tiền hay đếm mà thiếu trang là sai số. */
const fetchAll = async (buildQuery) => {
  const rows = [];
  for (;;) {
    const { data, error } = await buildQuery().order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
};

const countBy = (rows, key) => {
  const counts = {};
  for (const row of rows) counts[row[key]] = (counts[row[key]] || 0) + 1;
  return counts;
};

const slugify = (text) => String(text ?? '')
  .toLowerCase()
  .replace(/đ/g, 'd')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .slice(0, 80)
  .replace(/^-+|-+$/g, '');

const countLessons = async (classIds) => countBy(
  await fetchAll(() => supabase
    .from('lessons').select('id, class_id').in('class_id', classIds).eq('is_published', true)),
  'class_id',
);

const countStudents = async (classIds) => countBy(
  await fetchAll(() => supabase.from('class_students').select('id, class_id').in('class_id', classIds)),
  'class_id',
);

// ---------------------------------------------------------------- công khai

const toPublic = async (courses) => {
  const classIds = courses.map((c) => c.class_id);
  const [lessons, students] = classIds.length
    ? await Promise.all([countLessons(classIds), countStudents(classIds)])
    : [{}, {}];

  return courses.map((c) => {
    const max = c.class?.max_students ?? null;
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      cover_url: c.cover_url,
      level: c.level,
      category: c.category,
      price: c.price,
      compare_at_price: c.compare_at_price,
      lesson_count: lessons[c.class_id] || 0,
      start_date: c.class?.start_date || null,
      seats_left: max === null ? null : Math.max(0, max - (students[c.class_id] || 0)),
    };
  });
};

const listPublished = async () => {
  const { data, error } = await supabase
    .from('courses')
    .select(`*, ${CLASS_EMBED}`)
    .eq('status', 'published')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return toPublic(data);
};

const findPublished = async (slug) => {
  const { data, error } = await supabase
    .from('courses')
    .select(`*, ${CLASS_EMBED}`)
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw { statusCode: 404, message: 'Không tìm thấy khóa học' };
  return data;
};

const getPublished = async (slug) => {
  const course = await findPublished(slug);
  const [[summary], [cls], { data: lessons, error }] = await Promise.all([
    toPublic([course]),
    enrichClassRows([course.class]),
    supabase
      .from('lessons')
      .select('id, title')
      .eq('class_id', course.class_id)
      .eq('is_published', true)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);
  if (error) throw error;

  return {
    ...summary,
    description: course.description,
    outcomes: course.outcomes,
    teacher_name: cls.teacher_name,
    lessons: lessons.map(({ id, title }) => ({
      id,
      title,
      is_preview: course.preview_lesson_ids.includes(id),
    })),
  };
};

const getPreviewLesson = async (slug, lessonId) => {
  const course = await findPublished(slug);
  const notFound = { statusCode: 404, message: 'Không tìm thấy bài học thử' };
  if (!course.preview_lesson_ids.includes(lessonId)) throw notFound;

  const { data, error } = await supabase
    .from('lessons')
    .select('id, title, content, content_type, youtube_url, drive_url, file_url')
    .eq('id', lessonId)
    .eq('class_id', course.class_id)
    .eq('is_published', true)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw notFound;
  return data;
};

// ------------------------------------------------------------------- admin

const toAdmin = async (courses) => {
  const classIds = courses.map((c) => c.class_id).filter(Boolean);
  const [lessons, paid] = await Promise.all([
    classIds.length ? countLessons(classIds) : {},
    courses.length
      ? fetchAll(() => supabase
        .from('course_orders')
        .select('id, course_id')
        .in('course_id', courses.map((c) => c.id))
        .eq('status', 'paid')).then((rows) => countBy(rows, 'course_id'))
      : {},
  ]);
  return courses.map(({ class: cls, ...c }) => ({
    ...c,
    class_name: cls?.name || null,
    lesson_count: lessons[c.class_id] || 0,
    paid_count: paid[c.id] || 0,
  }));
};

const listAll = async () => {
  const { data, error } = await supabase
    .from('courses')
    .select(`*, ${CLASS_EMBED}`)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return toAdmin(data);
};

const getById = async (id) => {
  const { data, error } = await supabase
    .from('courses').select(`*, ${CLASS_EMBED}`).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw { statusCode: 404, message: 'Không tìm thấy khóa học' };
  const [course] = await toAdmin([data]);
  return course;
};

const badRequest = (message) => ({ statusCode: 400, message });

const parseVnd = (value, label) => {
  const n = Number(value);
  if (value === '' || value === null || !Number.isInteger(n) || n < 0 || n > MAX_VND) {
    throw badRequest(`${label} phải là số nguyên từ 0 trở lên`);
  }
  return n;
};

/** Chỉ nhặt trường có trong body; `current` là bản đang lưu khi sửa, {} khi tạo mới. */
const buildFields = (body, current = {}) => {
  const fields = {};
  if (body.title !== undefined || !current.id) {
    fields.title = String(body.title ?? '').trim();
    if (!fields.title) throw badRequest('Tên khóa học không được để trống');
  }
  if (body.slug !== undefined || !current.id) {
    fields.slug = slugify(body.slug) || slugify(fields.title ?? current.title);
    if (!fields.slug) throw badRequest('Không tạo được đường dẫn từ tên khóa học, vui lòng nhập slug');
  }
  for (const key of ['subtitle', 'description', 'cover_url', 'level', 'category', 'class_id']) {
    if (body[key] !== undefined) fields[key] = body[key] || null;
  }
  if (body.price !== undefined) fields.price = parseVnd(body.price, 'Giá');
  if (body.compare_at_price !== undefined) {
    fields.compare_at_price = body.compare_at_price === null || body.compare_at_price === ''
      ? null
      : parseVnd(body.compare_at_price, 'Giá gốc');
  }
  if (body.preview_lesson_ids !== undefined) {
    const ids = body.preview_lesson_ids || [];
    if (!Array.isArray(ids) || !ids.every((id) => UUID.test(id))) {
      throw badRequest('Danh sách bài học thử không hợp lệ');
    }
    fields.preview_lesson_ids = ids;
  }
  if (body.outcomes !== undefined) {
    if (body.outcomes && !Array.isArray(body.outcomes)) throw badRequest('Kết quả đạt được phải là danh sách');
    fields.outcomes = (body.outcomes || []).map((s) => String(s ?? '').trim()).filter(Boolean);
  }
  if (body.sort_order !== undefined) {
    fields.sort_order = Number(body.sort_order);
    if (!Number.isInteger(fields.sort_order)) throw badRequest('Thứ tự phải là số nguyên');
  }
  if (body.status !== undefined) {
    if (!['draft', 'published'].includes(body.status)) throw badRequest('Trạng thái không hợp lệ');
    fields.status = body.status;
  }

  const next = { ...current, ...fields };
  if (next.status === 'published' && !next.class_id) {
    throw badRequest('Cần chọn lớp học trước khi đăng bán khóa học');
  }
  return fields;
};

const throwWriteError = (error) => {
  if (error.code === '23505') {
    throw { statusCode: 409, message: 'Đường dẫn (slug) này đã được dùng cho khóa học khác' };
  }
  throw error;
};

const create = async (body) => {
  const { data, error } = await supabase
    .from('courses').insert(buildFields(body)).select('id').single();
  if (error) throwWriteError(error);
  return getById(data.id);
};

const update = async (id, body) => {
  const current = await getById(id);
  const { error } = await supabase
    .from('courses')
    .update({ ...buildFields(body, current), updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throwWriteError(error);
  return getById(id);
};

const remove = async (id) => {
  const { data, error } = await supabase
    .from('courses').delete().eq('id', id).select('id').maybeSingle();
  if (error?.code === '23503') {
    throw { statusCode: 409, message: 'Khóa học đã có đơn nên không xóa được. Hãy chuyển về nháp để ngừng bán.' };
  }
  if (error) throw error;
  if (!data) throw { statusCode: 404, message: 'Không tìm thấy khóa học' };
};

module.exports = {
  fetchAll, slugify,
  listPublished, getPublished, getPreviewLesson, findPublished, toPublic,
  listAll, getById, create, update, remove,
};
