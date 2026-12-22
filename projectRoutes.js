const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission, requireFeature } = require('../middleware/permissionMiddleware');
const validate = require('../middleware/validate');
const { validateProject } = require('../validators/projectValidators');
const { listProjects, getProject, createProject, deleteProject } = require('../controllers/projectController');

const router = express.Router();

router.use(tenantResolution, authenticate); // protected: tenant + JWT must match
router.use(requireFeature('projects')); // Week 3: the whole module can be switched off per tenant

router.get('/', requirePermission('projects:view'), listProjects);
router.get('/:id', requirePermission('projects:view'), getProject);
router.post('/', requirePermission('projects:create'), validate(validateProject), createProject);
router.delete('/:id', requirePermission('projects:delete'), deleteProject);

module.exports = router;
