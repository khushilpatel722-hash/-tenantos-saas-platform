const express = require('express');
const tenantResolution = require('../middleware/tenantResolution');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { validateProject } = require('../validators/projectValidators');
const { listProjects, getProject, createProject, deleteProject } = require('../controllers/projectController');

const router = express.Router();

router.use(tenantResolution, authenticate); // protected: tenant + JWT must match

router.get('/', listProjects);
router.get('/:id', getProject);
router.post('/', authorize('Admin', 'Manager'), validate(validateProject), createProject);
router.delete('/:id', authorize('Admin'), deleteProject);

module.exports = router;
