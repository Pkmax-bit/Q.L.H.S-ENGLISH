const { Router } = require('express');
const controller = require('../controllers/courses.controller');
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');

const router = Router();

router.get('/mine', auth, authorize('student'), controller.listMyOrders);
router.get('/track/:code', controller.trackOrder);

module.exports = router;
