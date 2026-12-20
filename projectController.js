/**
 * controllers/projectController.js  (Week 2 - tenant-scoped business data)
 *  GET    /api/projects       list this tenant's projects
 *  GET    /api/projects/:id   one project (404 if it is not in THIS tenant's database)
 *  POST   /api/projects       create (Admin, Manager)
 *  DELETE /api/projects/:id   delete (Admin)
 *
 * There is no tenant filter in any query below, and none is needed:
 * req.tenantModels.Project is bound to the current tenant's database, so a
 * query physically cannot see another tenant's collection. That is the
 * whole point of database-per-tenant.
 */
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const meta = (req) => ({ tenant: req.tenant.slug, database: req.tenant.databaseName });

function assertObjectId(id) {
  if (!mongoose.isValidObjectId(id) || String(id).length !== 24) {
    throw new AppError('Invalid project id.', 400, 'INVALID_ID');
  }
}

const listProjects = asyncHandler(async (req, res) => {
  const { Project } = req.tenantModels;
  const projects = await Project.find().sort({ createdAt: -1 }).limit(100);
  sendSuccess(res, {
    message: 'Projects',
    data: { projects: projects.map((p) => p.toJSON()), total: projects.length, meta: meta(req) },
  });
});

const getProject = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const project = await req.tenantModels.Project.findById(req.params.id);
  if (!project) throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  sendSuccess(res, { message: 'Project', data: { project: project.toJSON(), meta: meta(req) } });
});

const createProject = asyncHandler(async (req, res) => {
  const project = await req.tenantModels.Project.create({
    ...req.validated,
    createdBy: req.auth.userId,
    createdByName: req.user.name,
  });
  sendSuccess(res, { statusCode: 201, message: 'Project created', data: { project: project.toJSON(), meta: meta(req) } });
});

const deleteProject = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const deleted = await req.tenantModels.Project.findByIdAndDelete(req.params.id);
  if (!deleted) throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  sendSuccess(res, { message: 'Project deleted' });
});

module.exports = { listProjects, getProject, createProject, deleteProject };
