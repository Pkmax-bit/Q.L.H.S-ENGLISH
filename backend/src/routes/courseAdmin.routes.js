const { Router } = require('express');
const controller = require('../controllers/courses.controller');
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');

const router = Router();

router.use(auth, authorize('admin'));

router.get('/summary', controller.adminSummary);

router.get('/courses', controller.adminList);
router.post('/courses', controller.adminCreate);
router.get('/courses/:id', controller.adminGet);
router.put('/courses/:id', controller.adminUpdate);
router.delete('/courses/:id', controller.adminRemove);

router.get('/orders', controller.adminListOrders);
router.post('/orders/:id/confirm', controller.adminConfirmOrder);
router.post('/orders/:id/cancel', controller.adminCancelOrder);

module.exports = router;
