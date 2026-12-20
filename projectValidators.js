/**
 * validators/projectValidators.js - POST /api/projects
 * Only name, description and status are accepted. Any other field a client
 * sends (tenantId, databaseName, createdBy ...) is dropped.
 */
const { PROJECT_STATUSES } = require('../utils/constants');
const { isString, clean, checkName } = require('./common');

function validateProject(body) {
  const errors = {};
  const nameError = checkName(body.name, 'Project name', { min: 2, max: 100 });
  if (nameError) errors.name = nameError;

  const description = clean(body.description);
  if (isString(body.description) && description.length > 500) errors.description = 'Description must be at most 500 characters.';

  const status = isString(body.status) && body.status ? body.status.trim() : 'planning';
  if (!PROJECT_STATUSES.includes(status)) errors.status = 'Status must be planning, active or completed.';

  return { value: { name: clean(body.name), description, status }, errors };
}

module.exports = { validateProject };
