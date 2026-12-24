const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { loginLimiter } = require('../middleware/rateLimiters');
const { validateLogin, validateProfileUpdate, validatePasswordChange } = require('../validators/authValidators');
const { validateAcceptInvite, validateInviteLookup } = require('../validators/accessValidators');
const { login, logout, me, updateMe, changePassword, inviteInfo, acceptInvite } = require('../controllers/authController');

const router = express.Router();

// Every auth route belongs to exactly one tenant -> resolve it first.
router.use(tenantResolution);

router.post('/login', loginLimiter, validate(validateLogin), login);
router.post('/invite-info', loginLimiter, validate(validateInviteLookup), inviteInfo);
router.post('/accept-invite', loginLimiter, validate(validateAcceptInvite), acceptInvite);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, me);
router.patch('/me', authenticate, validate(validateProfileUpdate), updateMe);
router.patch('/password', authenticate, validate(validatePasswordChange), changePassword);

module.exports = router;
