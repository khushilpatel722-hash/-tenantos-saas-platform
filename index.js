/**
 * models/tenant/index.js
 * -------------------------------------------------------------
 * getTenantModels(connection) returns the models bound to ONE
 * tenant's database connection.
 *
 * connection.models acts as a cache: the model is compiled only the
 * first time for that connection and reused afterwards.
 *
 * SECURITY NOTE: tenant models are NEVER registered on the default
 * mongoose connection (the master database). The only way to get a
 * `User` or `Project` model is through a specific tenant connection,
 * which is what makes cross-tenant reads structurally impossible.
 */
const userSchema = require('./userSchema');
const tenantSettingsSchema = require('./tenantSettingsSchema');
const projectSchema = require('./projectSchema');
const roleSchema = require('./roleSchema');

function getTenantModels(connection) {
  if (!connection) throw new Error('getTenantModels() requires a tenant connection');
  return {
    User: connection.models.User || connection.model('User', userSchema),
    TenantSettings:
      connection.models.TenantSettings || connection.model('TenantSettings', tenantSettingsSchema),
    Project: connection.models.Project || connection.model('Project', projectSchema),
    Role: connection.models.Role || connection.model('Role', roleSchema),
  };
}

module.exports = { getTenantModels };
