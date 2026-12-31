/**
 * tests/setupEnv.js - runs before each test file.
 * Forces SAFE test settings so tests never touch your development data:
 *   master db  -> tenantos_test_master
 *   tenant dbs -> tenanttest_<slug>
 * These values are set BEFORE config/env.js loads, and dotenv never
 * overrides variables that already exist.
 */
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017';
process.env.MASTER_DB_NAME = 'tenantos_test_master';
process.env.TENANT_DB_PREFIX = 'tenanttest_';
process.env.JWT_SECRET = 'test-secret-that-is-only-used-by-automated-tests-0123456789';
process.env.JWT_EXPIRES_IN = '15m';
process.env.BCRYPT_SALT_ROUNDS = '4'; // fast hashing in tests only
process.env.ROOT_DOMAINS = 'tenantos.com,localhost';
process.env.ALLOW_DEV_TENANT_HEADER = 'true';
process.env.DB_SERVER_SELECTION_TIMEOUT_MS = '3000';
process.env.LOG_LEVEL = process.env.TEST_LOG_LEVEL || 'silent';

// Week 4: tests must NEVER use real Stripe keys from a developer's server/.env.
process.env.STRIPE_SECRET_KEY = '';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_unit_test_secret_0123456789';
process.env.STRIPE_PRICE_ID = 'price_test_unit';
process.env.STRIPE_METER_EVENT_NAME = 'api_calls';
process.env.USAGE_SYNC_ENABLED = 'false';
