const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Ngày YYYY-MM-DD theo giờ Việt Nam; máy chủ chạy UTC nên trước 7h sáng ngày UTC vẫn là hôm qua. */
const vnDate = (value = Date.now()) => new Date(new Date(value).getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

/** Lúc 0h giờ Việt Nam của ngày YYYY-MM-DD, cộng thêm `days` ngày. */
const vnDayStart = (date, days = 0) => new Date(
  Date.parse(`${date}T00:00:00.000Z`) - VN_OFFSET_MS + days * 24 * 60 * 60 * 1000,
).toISOString();

module.exports = { vnDate, vnDayStart };
