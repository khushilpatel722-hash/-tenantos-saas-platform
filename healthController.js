/**
 * controllers/healthController.js
 * GET /api/health - used by developers, Postman and (later) uptime
 * monitors / load balancers. Returns 200 when the master database is
 * connected, 503 otherwise. Never returns connection strings.
 */
const config = require('../config/env');
const { getMasterStatus } = require('../config/database');
const { getConnectionStats } = require('../services/tenantConnectionManager');

function getHealth(_req, res) {
  const master = getMasterStatus();
  const healthy = master.readyState === 1;
  const tenantConnections = getConnectionStats();

  res.status(healthy ? 200 : 503).json({
    success: healthy,
    message: healthy ? 'TenantOS API is healthy' : 'TenantOS API is running but the master database is not connected',
    data: {
      status: healthy ? 'ok' : 'degraded',
      service: 'tenantos-api',
      environment: config.env,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database: {
        master: { name: master.name, state: master.state },
        tenantConnections: {
          open: tenantConnections.open,
          maxConnections: tenantConnections.maxConnections,
          maxPoolSizePerTenant: tenantConnections.maxPoolSizePerTenant,
          metrics: tenantConnections.metrics,
        },
      },
    },
  });
}

module.exports = { getHealth };
