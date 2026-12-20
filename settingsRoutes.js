const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { validateSettingsUpdate } = require('../validators/settingsValidators');
const { validateBranding } = require('../validators/brandingValidators');
const { getSettings, updateSettings } = require('../controllers/settingsController');
const { updateBranding } = require('../controllers/brandingController');

const router = express.Router();

router.use(tenantResolution, authenticate); // protected

router.get('/', getSettings);
router.put('/', authorize('Admin'), validate(validateSettingsUpdate), updateSettings);
router.put('/branding', authorize('Admin'), validate(validateBranding), updateBranding); // Week 2

module.exports = router;
