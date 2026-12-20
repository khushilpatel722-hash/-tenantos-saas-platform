const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { getBranding } = require('../controllers/brandingController');

const router = express.Router();

// GET /api/branding  (tenant from hostname, no login: used by the login screen)
router.get('/', tenantResolution, getBranding);

module.exports = router;
