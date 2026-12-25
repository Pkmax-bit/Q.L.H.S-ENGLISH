/** Đăng nhập dò email viết thường, nên lưu cũng phải viết thường. */
const normalizeEmail = (email) => String(email || '').trim().toLowerCase() || null;

module.exports = { normalizeEmail };
