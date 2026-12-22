const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission, requireFeature } = require('../middleware/permissionMiddleware');
const validate = require('../middleware/validate');
const { validateSettingsUpdate } = require('../validators/settingsValidators');
const { validateBranding } = require('../validators/brandingValidators');
const { getSettings, updateSettings } = require('../controllers/settingsController');
const { updateBranding } = require('../controllers/brandingController');

const router = express.Router();

router.use(tenantResolution, authenticate); // protected

router.get('/', requirePermission('settings:view'), getSettings);
router.put('/', requirePermission('settings:update'), validate(validateSettingsUpdate), updateSettings);
router.put('/branding', requirePermission('branding:update'), requireFeature('customBranding'), validate(validateBranding), updateBranding);

module.exports = router;
