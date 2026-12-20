/**
 * Shared setup for Week 2 integration tests (real MongoDB, test databases only).
 */
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../app');
const config = require('../../config/env');
const { connectMasterDB, disconnectMasterDB } = require('../../config/database');
const { closeAllTenantConnections } = require('../../services/tenantConnectionManager');

const describeIfMongo = process.env.TEST_MONGO_AVAILABLE === 'true' ? describe : describe.skip;

const ORGS = {
  a: { companyName: 'Alpha Corp', companySlug: 'tenanta', adminName: 'Alice Admin', adminEmail: 'admin@alpha.test', password: 'Alpha@2026x', confirmPassword: 'Alpha@2026x' },
  b: { companyName: 'Beta Corp', companySlug: 'tenantb', adminName: 'Bob Admin', adminEmail: 'admin@beta.test', password: 'Beta@2026xy', confirmPassword: 'Beta@2026xy' },
};
const host = (slug) => `${slug}.localhost`;

async function dropTestDatabases() {
  const { databases } = await mongoose.connection.db.admin().listDatabases();
  for (const db of databases) {
    if (db.name === config.mongo.masterDbName || db.name.startsWith(config.mongo.tenantDbPrefix)) {
      await mongoose.connection.useDb(db.name, { useCache: false }).dropDatabase();
    }
  }
}

/** Fresh master + two tenants (tenanta, tenantb), each logged in. Returns tokens. */
async function setupTwoTenants() {
  await connectMasterDB();
  await dropTestDatabases();
  await Promise.all(
    [require('../../models/Tenant'), require('../../models/PlatformAdmin'), require('../../models/PlatformSettings'), require('../../models/RevokedToken')].map((m) => m.createIndexes())
  );
  const tokens = {};
  for (const key of Object.keys(ORGS)) {
    const reg = await request(app).post('/api/tenants/register').set('Host', 'localhost').send(ORGS[key]);
    if (reg.status !== 201) throw new Error(`register ${key} failed: ${JSON.stringify(reg.body)}`);
    const login = await request(app).post('/api/auth/login').set('Host', host(ORGS[key].companySlug)).send({ email: ORGS[key].adminEmail, password: ORGS[key].password });
    tokens[key] = login.body.data.token;
  }
  return tokens;
}

async function teardown() {
  await closeAllTenantConnections();
  await dropTestDatabases();
  await disconnectMasterDB();
}

const api = (method, path, slug, token) => {
  const r = request(app)[method](path).set('Host', host(slug));
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

module.exports = { describeIfMongo, ORGS, host, setupTwoTenants, teardown, api, request, app };
