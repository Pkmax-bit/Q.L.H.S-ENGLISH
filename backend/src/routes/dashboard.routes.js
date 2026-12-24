const { Router } = require('express');
const dashboardController = require('../controllers/dashboard.controller');
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');

const router = Router();

router.get('/stats', auth, authorize('admin', 'teacher'), dashboardController.getStats);
router.get('/recent-activity', auth, authorize('admin', 'teacher'), dashboardController.getRecentActivity);
router.get('/teacher', auth, dashboardController.getTeacherDashboard);
router.get('/student', auth, dashboardController.getStudentDashboard);

module.exports = router;
