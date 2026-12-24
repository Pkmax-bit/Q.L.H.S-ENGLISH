const GRACE_MS = 60 * 1000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Form chỉ chọn ngày nên hạn được lưu là 0h UTC: tính tới hết ngày đó theo giờ Việt Nam. */
const dueTime = (dueDate) => {
  if (!dueDate) return Infinity;
  const time = new Date(dueDate).getTime();
  return time % DAY_MS === 0 ? time + DAY_MS - VN_OFFSET_MS : time;
};

const isOverdue = (assignment, now = Date.now()) => now >= dueTime(assignment.due_date);

/** Bài có giới hạn phút tính từ lúc bắt đầu, bài còn lại tính theo hạn nộp; cho trễ 1 phút vì mạng chậm. */
const isLate = (assignment, { started_at, submitted_at }) => {
  if (!assignment || !submitted_at) return false;
  const deadline = assignment.time_limit_minutes
    ? new Date(started_at).getTime() + assignment.time_limit_minutes * 60 * 1000
    : dueTime(assignment.due_date);
  return new Date(submitted_at).getTime() > deadline + GRACE_MS;
};

module.exports = { dueTime, isOverdue, isLate };
