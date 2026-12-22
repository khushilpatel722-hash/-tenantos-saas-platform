const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/permissionMiddleware');
const { getSummary } = require('../controllers/dashboardController');

const router = express.Router();

router.use(tenantResolution, authenticate); // protected

// GET /api/dashboard/summary
router.get('/summary', requirePermission('dashboard:view'), getSummary);

module.exports = router;
