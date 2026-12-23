const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission, requireFeature } = require('../middleware/permissionMiddleware');
const validate = require('../middleware/validate');
const { validateInvite, validateUserUpdate } = require('../validators/accessValidators');
const { listUsers, inviteUser, reissueInvite, updateUser, removeUser } = require('../controllers/usersController');

const router = express.Router();
router.use(tenantResolution, authenticate);

router.get('/', requirePermission('users:view'), listUsers);
router.post('/invite', requirePermission('users:invite'), requireFeature('userInvitations'), validate(validateInvite), inviteUser);
router.post('/:id/invite', requirePermission('users:invite'), requireFeature('userInvitations'), reissueInvite);
router.patch('/:id', requirePermission('users:update'), validate(validateUserUpdate), updateUser);
router.delete('/:id', requirePermission('users:remove'), removeUser);

module.exports = router;
