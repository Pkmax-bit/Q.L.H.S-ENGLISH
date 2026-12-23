const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const controller = require('../controllers/courses.controller');
const auth = require('../middleware/auth');

const router = Router();

// Cả nhà hoặc cả lớp chung một wifi là cùng IP, nên ngưỡng để rộng tay
const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn gửi quá nhiều đơn, vui lòng đợi ít phút.', data: null },
});

// Có token thì phải hợp lệ: token hết hạn trả 401 để frontend làm mới rồi gửi lại,
// chứ lẳng lặng coi là khách thì đơn không gắn vào tài khoản học viên.
const optionalAuth = (req, res, next) => (req.headers.authorization ? auth(req, res, next) : next());

router.get('/', controller.listPublished);
router.get('/:slug', controller.getPublished);
router.get('/:slug/preview/:lessonId', controller.getPreviewLesson);
router.post('/:slug/orders', orderLimiter, optionalAuth, controller.createOrder);

module.exports = router;
