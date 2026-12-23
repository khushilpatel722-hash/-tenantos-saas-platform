const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/permissionMiddleware');
const validate = require('../middleware/validate');
const { validateFeatureFlags } = require('../validators/accessValidators');
const { getFeatures, updateFeatures } = require('../controllers/featuresController');

const router = express.Router();
router.use(tenantResolution, authenticate);

router.get('/', getFeatures);
router.put('/', requirePermission('features:manage'), validate(validateFeatureFlags), updateFeatures);

module.exports = router;
