/**
 * services/tenantConnectionManager.js
 * -------------------------------------------------------------
 * Opens, caches, reuses and closes ONE Mongoose connection per
 * tenant database.
 *
 *   TechNova request   -> getTenantConnection('tenant_technova')
 *   BlueOrbit request  -> getTenantConnection('tenant_blueorbit')
 *
 * Key ideas (easy to explain in a review):
 *  1. CACHE      - a Map(dbName -> connection). The 2nd request for the
 *                  same tenant reuses the already-open connection.
 *  2. NO DUPES   - if two requests ask for the same tenant at the same
 *                  time, both await the SAME pending promise, so only one
 *                  connection is opened.
 *  3. POOLING    - each connection has its own pool (maxPoolSize sockets)
 *                  so many requests for one tenant share a few sockets.
 *  4. LIMITS     - at most MAX_TENANT_CONNECTIONS are kept open; the least
 *                  recently used one is closed when the limit is reached,
 *                  and idle connections are closed by a periodic cleanup.
 *  5. HEALTH     - a cached connection that is no longer "connected" is
 *                  discarded and reopened on the next request.
 *  6. SHUTDOWN   - closeAllTenantConnections() is called on SIGINT/SIGTERM.
 *
 * Connection strings stay on the server. Nothing here is ever sent
 * to the browser.
 */
const mongoose = require('mongoose');
const config = require('../config/env');
const logger = require('../utils/logger');
const AppError = require('../utils/AppError');

const DB_NAME_REGEX = /^[a-z0-9_-]{1,63}$/;

/** dbName -> { connection, createdAt, lastUsedAt } */
const connections = new Map();
/** dbName -> Promise<Connection> (connections currently being opened) */
const pending = new Map();

/** Simple counters that prove pooling works (exposed by /api/health). */
const metrics = { opened: 0, reused: 0, evicted: 0, closedIdle: 0 };

let cleanupTimer = null;
let shuttingDown = false;

function assertValidTenantDbName(dbName) {
  if (
    typeof dbName !== 'string' ||
    !DB_NAME_REGEX.test(dbName) ||
    !dbName.startsWith(config.mongo.tenantDbPrefix) ||
    dbName === config.mongo.masterDbName
  ) {
    // Defensive check: a tenant connection can never point at the master
    // database or at an arbitrary database name.
    throw new AppError('Invalid tenant database configuration.', 500, 'INVALID_TENANT_DATABASE');
  }
}

async function openConnection(dbName) {
  const connection = mongoose.createConnection(config.mongo.uri, {
    dbName,
    maxPoolSize: config.mongo.tenantMaxPoolSize,
    minPoolSize: config.mongo.tenantMinPoolSize,
    maxIdleTimeMS: 60_000, // close idle sockets inside the pool
    serverSelectionTimeoutMS: config.mongo.serverSelectionTimeoutMS,
    autoIndex: true,
  });

  connection.on('disconnected', () => logger.warn('Tenant database disconnected', { dbName }));
  connection.on('reconnected', () => logger.info('Tenant database reconnected', { dbName }));
  connection.on('error', (err) => logger.error('Tenant database error', { dbName, error: err.message }));
  connection.on('close', () => {
    // Remove from cache only if the cached entry is THIS connection.
    const entry = connections.get(dbName);
    if (entry && entry.connection === connection) connections.delete(dbName);
  });

  try {
    await connection.asPromise();
  } catch (err) {
    connection.close(true).catch(() => {});
    logger.error('Could not connect to tenant database', { dbName, error: err.message });
    throw new AppError(
      'The organization database is temporarily unavailable. Please try again shortly.',
      503,
      'TENANT_DB_UNAVAILABLE'
    );
  }

  // ISOLATION GUARD #1: the driver must really be bound to the database we asked for.
  if (connection.db && connection.db.databaseName !== dbName) {
    connection.close(true).catch(() => {});
    throw new AppError('Tenant database binding mismatch.', 500, 'TENANT_ISOLATION_VIOLATION');
  }
  metrics.opened += 1;

  logger.info('Tenant database connection opened', {
    dbName,
    maxPoolSize: config.mongo.tenantMaxPoolSize,
    openConnections: connections.size + 1,
  });
  return connection;
}

async function evictLeastRecentlyUsedIfFull() {
  if (connections.size < config.mongo.maxTenantConnections) return;
  let oldestName = null;
  let oldestTime = Infinity;
  for (const [name, entry] of connections) {
    if (entry.lastUsedAt < oldestTime) {
      oldestTime = entry.lastUsedAt;
      oldestName = name;
    }
  }
  if (oldestName) {
    logger.info('Connection cache full - closing least recently used tenant connection', { dbName: oldestName });
    metrics.evicted += 1;
    await closeTenantConnection(oldestName);
  }
}

/**
 * Get (or open) the connection for a tenant database.
 * @param {string} dbName e.g. "tenant_technova"
 * @returns {Promise<mongoose.Connection>}
 */
async function getTenantConnection(dbName) {
  assertValidTenantDbName(dbName);
  if (shuttingDown) {
    throw new AppError('Server is shutting down.', 503, 'SERVER_SHUTTING_DOWN');
  }

  const cached = connections.get(dbName);
  if (cached) {
    if (cached.connection.readyState === 1) {
      cached.lastUsedAt = Date.now();
      metrics.reused += 1;
      return cached.connection; // reuse
    }
    // Stale / disconnected connection -> discard and reopen below.
    logger.warn('Discarding stale tenant connection', { dbName, readyState: cached.connection.readyState });
    connections.delete(dbName);
    cached.connection.close(true).catch(() => {});
  }

  // Someone else is already opening this exact connection -> wait for it.
  if (pending.has(dbName)) return pending.get(dbName);

  const opening = (async () => {
    try {
      await evictLeastRecentlyUsedIfFull();
      const connection = await openConnection(dbName);
      const now = Date.now();
      connections.set(dbName, { connection, createdAt: now, lastUsedAt: now });
      return connection;
    } finally {
      pending.delete(dbName);
    }
  })();

  pending.set(dbName, opening);
  return opening;
}

async function closeTenantConnection(dbName) {
  const entry = connections.get(dbName);
  if (!entry) return false;
  connections.delete(dbName);
  try {
    await entry.connection.close();
    logger.info('Tenant database connection closed', { dbName });
  } catch (err) {
    logger.warn('Error while closing tenant connection', { dbName, error: err.message });
  }
  return true;
}

async function closeAllTenantConnections() {
  shuttingDown = true;
  stopIdleCleanup();
  // wait for connections that are still opening, ignore their errors
  await Promise.allSettled([...pending.values()]);
  const names = [...connections.keys()];
  await Promise.allSettled(names.map((name) => closeTenantConnection(name)));
  logger.info('All tenant connections closed', { count: names.length });
  shuttingDown = false; // allow reuse (tests reopen connections)
}

/**
 * Drop a tenant database completely. Used ONLY to roll back a failed
 * registration and by the development seed "--reset" option.
 */
async function dropTenantDatabase(dbName) {
  assertValidTenantDbName(dbName);
  const connection = await getTenantConnection(dbName);
  await connection.dropDatabase();
  await closeTenantConnection(dbName);
  logger.warn('Tenant database dropped', { dbName });
}

function closeIdleConnections() {
  const now = Date.now();
  for (const [name, entry] of connections) {
    if (now - entry.lastUsedAt > config.mongo.tenantIdleTimeoutMs) {
      metrics.closedIdle += 1;
      closeTenantConnection(name);
    }
  }
}

function startIdleCleanup(intervalMs = 60_000) {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(closeIdleConnections, intervalMs);
  cleanupTimer.unref(); // never keeps the Node process alive by itself
}

function stopIdleCleanup() {
  if (cleanupTimer) clearInterval(cleanupTimer);
  cleanupTimer = null;
}

function getConnectionStats() {
  return {
    open: connections.size,
    opening: pending.size,
    maxConnections: config.mongo.maxTenantConnections,
    maxPoolSizePerTenant: config.mongo.tenantMaxPoolSize,
    metrics: { ...metrics },
    tenants: [...connections.entries()].map(([dbName, entry]) => ({
      dbName,
      readyState: entry.connection.readyState,
      lastUsedAt: new Date(entry.lastUsedAt).toISOString(),
    })),
  };
}

module.exports = {
  getTenantConnection,
  closeTenantConnection,
  closeAllTenantConnections,
  dropTenantDatabase,
  startIdleCleanup,
  stopIdleCleanup,
  closeIdleConnections,
  getConnectionStats,
  assertValidTenantDbName,
};
