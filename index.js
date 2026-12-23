/**
 * routes/index.js - mounts every route group under /api
 *
 *  /api/health      public
 *  /api/tenants     register (public) + current (tenant)
 *  /api/branding    tenant (public brand data for the theme)            [Week 2]
 *  /api/auth        tenant + JWT
 *  /api/dashboard   tenant + JWT
 *  /api/settings    tenant + JWT (+ Admin for updates, incl. /branding)
 *  /api/projects    tenant + JWT (tenant-scoped data)                   [Week 2]
 *  /api/users       tenant + JWT + permission (team, invitations)       [Week 3]
 *  /api/roles       tenant + JWT + permission (custom roles)            [Week 3]
 *  /api/features    tenant + JWT (+ features:manage to change)          [Week 3]
 */
const express = require('express');

const router = express.Router();

router.use('/health', require('./healthRoutes'));
router.use('/tenants', require('./tenantRoutes'));
router.use('/branding', require('./brandingRoutes'));
router.use('/auth', require('./authRoutes'));
router.use('/dashboard', require('./dashboardRoutes'));
router.use('/settings', require('./settingsRoutes'));
router.use('/projects', require('./projectRoutes'));
router.use('/users', require('./usersRoutes'));
router.use('/roles', require('./rolesRoutes'));
router.use('/features', require('./featuresRoutes'));

module.exports = router;
