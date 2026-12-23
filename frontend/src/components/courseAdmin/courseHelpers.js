/** Dữ liệu từ server → giá trị cho các ô nhập (ô nhập không nhận null). */
export function toForm(course) {
  return {
    title: course?.title ?? '',
    slug: course?.slug ?? '',
    subtitle: course?.subtitle ?? '',
    description: course?.description ?? '',
    cover_url: course?.cover_url ?? '',
    level: course?.level ?? '',
    category: course?.category ?? '',
    price: course?.price == null ? '' : String(course.price),
    compare_at_price: course?.compare_at_price ? String(course.compare_at_price) : '',
    class_id: course?.class_id ?? '',
    preview_lesson_ids: course?.preview_lesson_ids ?? [],
    outcomes: course?.outcomes ?? [],
    status: course?.status ?? 'draft',
    sort_order: String(course?.sort_order ?? 0),
  }
}

export function toPayload(form) {
  const text = (value) => value.trim() || null
  return {
    title: form.title.trim(),
    slug: slugify(form.slug),
    subtitle: text(form.subtitle),
    description: isBlankHtml(form.description) ? null : form.description,
    cover_url: text(form.cover_url),
    level: text(form.level),
    category: text(form.category),
    price: Number(form.price) || 0,
    compare_at_price: Number(form.compare_at_price) || null,
    class_id: form.class_id || null,
    preview_lesson_ids: form.preview_lesson_ids,
    outcomes: form.outcomes.map((line) => line.trim()).filter(Boolean),
    status: form.status,
    sort_order: Number(form.sort_order) || 0,
  }
}

function isBlankHtml(html) {
  return !/<(img|iframe|video)/i.test(html) && !html.replace(/<[^>]*>|&nbsp;/g, '').trim()
}

export function slugify(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Lỗi theo từng ô. Bản nháp chỉ cần tên; đăng bán cần thêm giá và lớp. */
export function validateCourse(form, publishing) {
  const errors = {}
  if (!form.title.trim()) errors.title = 'Hãy nhập tên khóa học'
  if (publishing && form.price === '') errors.price = 'Hãy nhập giá bán (nhập 0 nếu miễn phí)'
  if (publishing && !form.class_id) errors.class_id = 'Hãy chọn lớp mà học viên sẽ vào học'
  if (form.compare_at_price && Number(form.compare_at_price) <= Number(form.price)) {
    errors.compare_at_price = 'Giá gốc phải lớn hơn giá bán, hoặc để trống'
  }
  if (form.cover_url.trim() && !/^(https?:\/\/|\/uploads\/)/i.test(form.cover_url.trim())) {
    errors.cover_url = 'Link ảnh phải bắt đầu bằng https://'
  }
  return errors
}

/** Việc cần làm trước khi đăng bán: `required` là bắt buộc, còn lại là nên có. */
export function publishChecklist(form) {
  const isFree = form.price !== '' && Number(form.price) === 0
  return [
    { label: 'Tên khóa học', required: true, done: !!form.title.trim() },
    { label: 'Giá bán', required: true, done: form.price !== '' },
    { label: 'Lớp học liên kết', required: true, done: !!form.class_id },
    ...(isFree ? [{ label: 'Giá lớn hơn 0đ, vì khóa đang để miễn phí', done: false }] : []),
    { label: 'Ảnh bìa', done: !!form.cover_url.trim() },
    { label: 'Mô tả khóa học', done: !isBlankHtml(form.description) },
    { label: 'Kết quả đạt được', done: form.outcomes.some((line) => line.trim()) },
    { label: 'Bài học thử', done: form.preview_lesson_ids.length > 0 },
  ]
}

export function errorMessage(err) {
  if (err.response) return err.response.data?.message || 'Máy chủ đang gặp lỗi. Hãy thử lại sau ít phút.'
  return 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.'
}

export function studentMessage({ student, tempPassword, courseTitle, loginUrl }) {
  const account = tempPassword
    ? [
        `Email đăng nhập: ${student.email}`,
        `Mật khẩu tạm: ${tempPassword}`,
        'Bạn nhớ đổi mật khẩu sau lần đăng nhập đầu tiên nhé.',
      ]
    : [`Bạn dùng tài khoản sẵn có với email ${student.email} và mật khẩu đang dùng.`]
  return [
    `Chào ${student.full_name}, trung tâm đã nhận được học phí khóa "${courseTitle}".`,
    `Bạn vào học tại: ${loginUrl}`,
    ...account,
  ].join('\n')
}
