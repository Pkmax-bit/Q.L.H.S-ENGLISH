const response = require('../utils/response');

/** Học sinh chỉ xem được dữ liệu của chính mình; các vai trò khác đi tiếp như cũ. */
const ownStudent = (req, res, next) => {
  if (req.user.role === 'student' && req.params.studentId !== req.user.id) {
    return response.forbidden(res, 'Bạn chỉ xem được thông tin của chính mình');
  }
  return next();
};

module.exports = ownStudent;
