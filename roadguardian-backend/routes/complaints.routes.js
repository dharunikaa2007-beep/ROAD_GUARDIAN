const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const ctrl = require('../controllers/complaints.controller');

const router = express.Router();

// Order matters: /my, /map, /repairs/recent must be declared before /:id, or
// Express will try to match them as an :id param instead.
router.get('/my', requireAuth, requireRole('user'), asyncHandler(ctrl.myComplaints));
router.get('/map', requireAuth, asyncHandler(ctrl.mapComplaints));
router.get('/repairs/recent', requireAuth, requireRole('officer', 'admin'), asyncHandler(ctrl.recentRepairs));
router.get('/allocations/recent', requireAuth, requireRole('officer', 'admin'), asyncHandler(ctrl.recentAllocations));

router.post('/', requireAuth, requireRole('user'), upload.single('image'), asyncHandler(ctrl.createComplaint));
router.get('/', requireAuth, requireRole('officer', 'admin'), asyncHandler(ctrl.listComplaints));

router.get('/:id', requireAuth, asyncHandler(ctrl.getComplaint));
router.get('/:id/history', requireAuth, asyncHandler(ctrl.getHistory));

router.post('/:id/assign', requireAuth, requireRole('admin'), asyncHandler(ctrl.assignComplaint));
router.patch('/:id/status', requireAuth, requireRole('officer', 'admin'), asyncHandler(ctrl.updateStatus));
router.post('/:id/repairs', requireAuth, requireRole('officer', 'admin'), asyncHandler(ctrl.addRepair));

module.exports = router;