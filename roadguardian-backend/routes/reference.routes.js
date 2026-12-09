const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const ctrl = require('../controllers/reference.controller');

const router = express.Router();

router.get('/categories', requireAuth, asyncHandler(ctrl.listCategories));
router.get('/statuses', requireAuth, asyncHandler(ctrl.listStatuses));
router.get('/departments', requireAuth, asyncHandler(ctrl.listDepartments));
router.get('/officers', requireAuth, asyncHandler(ctrl.listOfficers));

module.exports = router;
