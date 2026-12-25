const crypto = require('crypto');
const { supabase } = require('../config/database');
const { parsePagination, buildPaginationResponse } = require('../utils/pagination');
const { normalizePhone, isValidPhone } = require('../utils/phone');
const coursesService = require('./courses.service');
const fetchAll = require('../utils/fetchAll');
const classesService = require('./classes.service');
const studentsService = require('./students.service');
const financesService = require('./finances.service');

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const CLAIM_TTL_MS = 5 * 60 * 1000;
// Bỏ 0/O, 1/I/L: khách phải gõ tay mã này vào nội dung chuyển khoản
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// Cấm cả ký tự đại diện của ilike (% *) vì email này còn dùng để dò tài khoản
const EMAIL = /^[^\s@%*,()"\\]+@[^\s@%*,()"\\]+\.[^\s@%*,()"\\]+$/;

const CUSTOMER_COLUMNS = 'code, access_token, amount, status, created_at, course:courses(slug, title, cover_url)';
const ADMIN_COLUMNS = 'id, code, full_name, phone, email, note, amount, status, created_at, paid_at, admin_note, '
  + 'course:courses(id, slug, title)';

const randomString = (length) => Array.from(
  { length }, () => ALPHABET[crypto.randomInt(ALPHABET.length)],
).join('');

const buildPayment = (amount, code) => {
  const bankId = process.env.COURSE_BANK_ID?.trim();
  const accountNo = process.env.COURSE_BANK_ACCOUNT_NO?.trim();
  const accountName = process.env.COURSE_BANK_ACCOUNT_NAME?.trim();
  if (!amount || !bankId || !accountNo || !accountName) return null;
  const image = `${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png`;
  return {
    bank_id: bankId,
    account_no: accountNo,
    account_name: accountName,
    amount,
    content: code,
    qr_url: `https://img.vietqr.io/image/${image}?${new URLSearchParams({ amount, addInfo: code })}`,
  };
};

const toCustomerOrder = ({ code, access_token, amount, status, created_at, course }) => ({
  code,
  access_token,
  amount,
  status,
  created_at,
  course: { slug: course.slug, title: course.title, cover_url: course.cover_url },
  payment: buildPayment(amount, code),
});

const parseCustomer = (body) => {
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  const customer = {
    full_name: text(body.full_name),
    phone: normalizePhone(body.phone),
    email: text(body.email).toLowerCase(),
    note: text(body.note) || null,
  };
  // Dạng "<trường> <lý do>" như middleware validate, để form gắn lỗi vào đúng ô
  const errors = [];
  if (!customer.full_name || customer.full_name.length > 120) errors.push('full_name cần nhập, tối đa 120 ký tự');
  if (!isValidPhone(customer.phone)) errors.push('phone không hợp lệ');
  if (!EMAIL.test(customer.email) || customer.email.length > 254) errors.push('email không hợp lệ');
  if (customer.note?.length > 1000) errors.push('note tối đa 1000 ký tự');
  if (errors.length) throw { statusCode: 400, message: 'Vui lòng kiểm tra lại thông tin', errors };
  return customer;
};

// -------------------------------------------------------------- khách hàng

const create = async (slug, body, user) => {
  const customer = parseCustomer(body);
  const course = await coursesService.findPublished(slug);
  const studentId = user?.role === 'student' ? user.id : null;

  // Vấp unique (trùng mã, hoặc bấm đặt hai lần cùng lúc) thì thử lại từ đầu
  for (let attempt = 0; attempt < 5; attempt += 1) {
    // Chỉ trả lại đơn cũ cho chính học viên đã đăng nhập. Khách vãng lai gõ
    // trùng email/SĐT không chứng minh được gì nên luôn nhận đơn mới.
    if (studentId) {
      const { data, error } = await supabase
        .from('course_orders')
        .update({ ...customer, updated_at: new Date().toISOString() })
        .eq('course_id', course.id)
        .eq('student_id', studentId)
        .eq('status', 'pending')
        .select(CUSTOMER_COLUMNS)
        .maybeSingle();
      if (error) throw error;
      if (data) return toCustomerOrder(data);
    }

    if (attempt === 0) {
      const [{ seats_left }] = await coursesService.toPublic([course]);
      if (seats_left === 0) throw { statusCode: 409, message: 'Khóa học đã đủ học viên' };
    }

    const { data, error } = await supabase
      .from('course_orders')
      .insert({
        ...customer,
        code: `KH${randomString(6)}`,
        access_token: crypto.randomBytes(32).toString('hex'),
        course_id: course.id,
        student_id: studentId,
        amount: course.price,
      })
      .select(CUSTOMER_COLUMNS)
      .single();
    if (!error) return toCustomerOrder(data);
    if (error.code !== '23505') throw error;
  }
  throw { statusCode: 503, message: 'Chưa tạo được đơn, vui lòng thử lại' };
};

const track = async (code, accessToken) => {
  const { data, error } = accessToken
    ? await supabase
      .from('course_orders')
      .select(CUSTOMER_COLUMNS)
      .eq('code', code)
      .eq('access_token', accessToken)
      .maybeSingle()
    : {};
  if (error) throw error;
  if (!data) throw { statusCode: 404, message: 'Không tìm thấy đơn' };
  return toCustomerOrder(data);
};

const listMine = async (studentId) => {
  const { data, error } = await supabase
    .from('course_orders')
    .select(CUSTOMER_COLUMNS)
    .eq('student_id', studentId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(toCustomerOrder);
};

// ------------------------------------------------------------------- admin

const list = async (queryParams) => {
  const { page, limit, offset, search } = parsePagination(queryParams);
  let query = supabase.from('course_orders').select(ADMIN_COLUMNS, { count: 'exact' });
  if (queryParams.status) query = query.eq('status', queryParams.status);
  // Dấu phẩy, ngoặc là cú pháp của .or(), để lọt vào thì hỏng câu lọc
  const term = String(search).replace(/[,()"\\%*]/g, ' ').trim();
  if (term) {
    query = query.or(['code', 'full_name', 'phone', 'email'].map((c) => `${c}.ilike.%${term}%`).join(','));
  }
  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { data, pagination: buildPaginationResponse(count || 0, page, limit) };
};

const countRows = async (table, status) => {
  const { count, error } = await supabase
    .from(table).select('id', { count: 'exact', head: true }).eq('status', status);
  if (error) throw error;
  return count || 0;
};

const getSummary = async () => {
  const vnNow = new Date(Date.now() + VN_OFFSET_MS);
  const monthStart = Date.UTC(vnNow.getUTCFullYear(), vnNow.getUTCMonth(), 1) - VN_OFFSET_MS;
  const [pending, published, paid] = await Promise.all([
    countRows('course_orders', 'pending'),
    countRows('courses', 'published'),
    fetchAll(() => supabase
      .from('course_orders').select('id, amount, paid_at').eq('status', 'paid')),
  ]);
  const sum = (rows) => rows.reduce((total, row) => total + row.amount, 0);
  return {
    pending_orders: pending,
    paid_orders: paid.length,
    revenue_month: sum(paid.filter((o) => Date.parse(o.paid_at) >= monthStart)),
    revenue_total: sum(paid),
    published_courses: published,
  };
};

const getOrder = async (id) => {
  const { data, error } = await supabase
    .from('course_orders')
    .select(`${ADMIN_COLUMNS}, student_id, course_id`)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw { statusCode: 404, message: 'Không tìm thấy đơn' };
  return data;
};

const toAdminOrder = ({ student_id, course_id, ...order }) => order;

/**
 * Sửa đơn chỉ khi nó còn pending và không ai đang xác nhận. Điều kiện nằm trong
 * chính câu UPDATE nên hai người bấm cùng lúc thì Postgres chỉ cho một người qua.
 */
const updateIdlePending = async (id, fields) => {
  const staleBefore = new Date(Date.now() - CLAIM_TTL_MS).toISOString();
  const { data, error } = await supabase
    .from('course_orders')
    .update(fields)
    .eq('id', id)
    .eq('status', 'pending')
    .or(`confirming_at.is.null,confirming_at.lt."${staleBefore}"`)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (data) return;

  const { status } = await getOrder(id);
  throw {
    statusCode: 409,
    message: {
      pending: 'Đơn đang được xác nhận, vui lòng tải lại sau ít giây',
      paid: 'Đơn đã được xác nhận trước đó',
      cancelled: 'Đơn đã bị hủy',
    }[status],
  };
};

const findStudent = async (order) => {
  const columns = 'id, full_name, email, role, is_active';
  if (order.student_id) {
    const { data, error } = await supabase
      .from('profiles').select(columns).eq('id', order.student_id).eq('role', 'student').maybeSingle();
    if (error) throw error;
    if (data) return data;
  }
  // ilike vì tài khoản cũ có thể lưu email viết hoa; "_" là ký tự đại diện nên lọc lại
  const { data, error } = await supabase
    .from('profiles').select(columns).ilike('email', order.email);
  if (error) throw error;
  const matches = data.filter((p) => p.email.toLowerCase() === order.email);
  if (matches.some((p) => p.role !== 'student')) {
    throw { statusCode: 409, message: 'Email của đơn đang thuộc tài khoản không phải học sinh' };
  }
  return matches[0] || null;
};

const createStudent = async (order, password) => {
  try {
    return await studentsService.create({
      full_name: order.full_name, phone: order.phone, email: order.email, password,
    });
  } catch (err) {
    if (err.code === '23505') {
      throw { statusCode: 409, message: 'Email này vừa được tạo tài khoản, vui lòng bấm xác nhận lại' };
    }
    throw err;
  }
};

/** Trả true nếu chính lần gọi này thêm học viên vào lớp, false nếu đã ở trong lớp. */
const enroll = async (classId, studentId) => {
  try {
    await classesService.addStudent(classId, studentId);
    return true;
  } catch (err) {
    if (err.statusCode === 409) return false;
    if (err.statusCode === 400) {
      throw { statusCode: 409, message: 'Lớp của khóa học đã đầy. Hãy tăng sĩ số lớp rồi xác nhận lại.' };
    }
    throw err;
  }
};

/** Trả khoản thu vừa ghi, null nếu lần xác nhận hỏng trước đó đã ghi rồi. */
const recordIncome = async (order, adminId) => {
  try {
    return await financesService.create({
      type: 'income',
      category: 'Khóa học',
      amount: order.amount,
      description: `Đơn ${order.code} - ${order.course.title}`,
      reference_type: 'course_order',
      reference_id: order.id,
      payment_date: new Date(Date.now() + VN_OFFSET_MS).toISOString().slice(0, 10),
      payment_method: 'bank_transfer',
      created_by: adminId,
    });
  } catch (err) {
    if (err.code === '23505') return null;
    throw err;
  }
};

/**
 * Xác nhận đã nhận tiền: tìm/tạo tài khoản -> ghi danh -> ghi khoản thu -> paid.
 *
 * supabase-js không có transaction, nên: giành khóa confirming_at trước để chỉ một
 * lần bấm được chạy, đổi sang paid SAU CÙNG, và lỗi ở bước nào thì gỡ các bước trước.
 */
const confirm = async (id, adminId, adminNote) => {
  const claimedAt = new Date().toISOString();
  await updateIdlePending(id, { confirming_at: claimedAt });

  const undo = [];
  try {
    const order = await getOrder(id);
    const { class_id: classId } = await coursesService.getById(order.course_id);
    if (!classId) throw { statusCode: 409, message: 'Khóa học chưa gắn với lớp nào' };

    let student = await findStudent(order);
    let tempPassword = null;
    if (student && student.is_active === false) {
      throw { statusCode: 409, message: 'Tài khoản học viên đang bị khóa. Hãy mở khóa rồi xác nhận lại.' };
    }
    if (!student) {
      tempPassword = randomString(10);
      student = await createStudent(order, tempPassword);
      undo.push(() => studentsService.remove(student.id));
    }

    if (await enroll(classId, student.id)) {
      undo.push(() => classesService.removeStudent(classId, student.id));
    }

    // Khóa miễn phí không có tiền vào nên không ghi sổ thu
    if (order.amount > 0) {
      const income = await recordIncome(order, adminId);
      if (income) undo.push(() => financesService.remove(income.id));
    }

    const now = new Date().toISOString();
    const { error } = await supabase
      .from('course_orders')
      .update({
        status: 'paid',
        paid_at: now,
        confirmed_by: adminId,
        student_id: student.id,
        confirming_at: null,
        updated_at: now,
        ...(adminNote !== undefined && { admin_note: adminNote || null }),
      })
      .eq('id', id)
      .eq('status', 'pending')
      .eq('confirming_at', claimedAt);

    // Đọc lại thay vì tin vào error: mạng rớt sau khi DB đã ghi thì đơn vẫn là
    // paid, lúc đó gỡ ghi danh là sai.
    const saved = await getOrder(id);
    if (saved.status !== 'paid') {
      throw error || { statusCode: 409, message: 'Đơn vừa bị thay đổi, vui lòng tải lại' };
    }
    return {
      order: toAdminOrder(saved),
      student: { id: student.id, full_name: student.full_name, email: student.email },
      temp_password: tempPassword,
    };
  } catch (err) {
    for (const step of undo.reverse()) {
      try {
        await step();
      } catch (undoErr) {
        console.error(`[course-orders] Không gỡ được một bước của đơn ${id}:`, undoErr.message);
      }
    }
    await supabase
      .from('course_orders')
      .update({ confirming_at: null })
      .eq('id', id)
      .eq('confirming_at', claimedAt);
    throw err;
  }
};

const cancel = async (id, adminNote) => {
  await updateIdlePending(id, {
    status: 'cancelled',
    updated_at: new Date().toISOString(),
    ...(adminNote !== undefined && { admin_note: adminNote || null }),
  });
  return toAdminOrder(await getOrder(id));
};

module.exports = { create, track, listMine, list, getSummary, confirm, cancel };
