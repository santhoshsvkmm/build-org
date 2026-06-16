const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);

router.get('/summary',                    ctrl.getSummaryReport);
router.get('/project/:projectId',         ctrl.getProjectReport);
router.get('/schedule-variance',          ctrl.getScheduleVariance);

module.exports = router;
