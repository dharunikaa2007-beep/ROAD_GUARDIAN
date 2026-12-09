const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/dashboard.controller');

const router = express.Router();

router.get('/summary', requireAuth, asyncHandler(ctrl.summary));
router.get('/categories', requireAuth, asyncHandler(ctrl.categoryBreakdown));
router.get('/response-times', requireAuth, requireRole('officer', 'admin'), asyncHandler(ctrl.responseTimes));

module.exports = router;
