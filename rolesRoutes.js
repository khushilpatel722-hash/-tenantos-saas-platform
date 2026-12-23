const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission, requireAnyPermission } = require('../middleware/permissionMiddleware');
const validate = require('../middleware/validate');
const { validateRole, validateRoleUpdate } = require('../validators/accessValidators');
const { list, create, update, remove } = require('../controllers/rolesController');

const router = express.Router();
router.use(tenantResolution, authenticate);

// Anyone who can see or manage members or roles needs the role list (e.g. for the invite dropdown).
router.get('/', requireAnyPermission('roles:view', 'users:invite', 'users:update', 'roles:manage'), list);
router.post('/', requirePermission('roles:manage'), validate(validateRole), create);
router.put('/:id', requirePermission('roles:manage'), validate(validateRoleUpdate), update);
router.delete('/:id', requirePermission('roles:manage'), remove);

module.exports = router;
