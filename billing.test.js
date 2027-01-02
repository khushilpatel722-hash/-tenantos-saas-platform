/**
 * Week 4 - usage metering, Stripe billing and permission gating (real MongoDB + a FAKE Stripe client).
 * No request ever leaves the machine: Stripe's API methods are replaced by jest mocks, and the
 * webhook is signed offline with Stripe's own test-signature helper.
 * Skipped automatically when MongoDB is not running.
 */
const Stripe = require('stripe');
const { describeIfMongo, setupTwoTenants, teardown, api, request, app, host } = require('../helpers/testEnv');
const Tenant = require('../../models/Tenant');
const UsageRecord = require('../../models/UsageRecord');
const StripeEvent = require('../../models/StripeEvent');
const stripeService = require('../../services/stripeService');
const tracker = require('../../services/usageTracker');

describeIfMongo('Week 4 - usage metering and Stripe billing', () => {
  let t;
  let tenantA;
  let viewerToken;
  let managerToken;
  const stripe = new Stripe('sk_test_integration_fake');
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  const acceptInvite = async (slug, adminToken, name, email, role, password) => {
    const inv = await api('post', '/api/users/invite', slug, adminToken).send({ name, email, role });
    const res = await api('post', '/api/auth/accept-invite', slug).send({ token: inv.body.data.invite.token, password, confirmPassword: password });
    return res.body.data.token;
  };

  const sendWebhook = (event) => {
    const payload = JSON.stringify(event);
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    return request(app).post('/api/billing/webhook').set('Content-Type', 'application/json').set('Stripe-Signature', header).send(payload);
  };
  const subscriptionEvent = (id, type, status, customer = 'cus_fake1') => ({
    id, object: 'event', type,
    data: { object: { id: 'sub_fake1', object: 'subscription', customer, status, cancel_at_period_end: false, metadata: { tenantId: String(tenantA._id) }, current_period_start: 1766000000, current_period_end: 1768600000 } },
  });

  const usageUsed = async (slug, token) => (await api('get', '/api/billing/overview', slug, token)).body.data.usage.used;

  beforeAll(async () => {
    t = await setupTwoTenants();
    await Promise.all([UsageRecord.createIndexes(), StripeEvent.createIndexes()]);
    tenantA = await Tenant.findOne({ slug: 'tenanta' });
    tracker.resetForTests();

    stripe.customers.create = jest.fn(async () => ({ id: 'cus_fake1' }));
    stripe.checkout.sessions.create = jest.fn(async () => ({ url: 'https://checkout.stripe.test/session/1' }));
    stripe.billingPortal.sessions.create = jest.fn(async () => ({ url: 'https://billing.stripe.test/portal/1' }));
    stripe.billing.meterEvents.create = jest.fn(async () => ({}));

    viewerToken = await acceptInvite('tenanta', t.a, 'Vera Viewer', 'vera@alpha.test', 'Viewer', 'Vera@2026pass');
    managerToken = await acceptInvite('tenanta', t.a, 'Mo Manager', 'mo@alpha.test', 'Manager', 'Mo@2026passw');
  });
  afterAll(async () => {
    stripeService.setStripeClientForTests(null);
    await teardown();
  });
  afterEach(() => stripeService.setStripeClientForTests(null));

  describe('usage tracking per tenant', () => {
    test('authenticated calls are counted for the right tenant only; billing calls are free', async () => {
      const baseA = await usageUsed('tenanta', t.a);
      const baseB = await usageUsed('tenantb', t.b);

      for (let i = 0; i < 3; i += 1) await api('get', '/api/projects', 'tenanta', t.a);
      for (let i = 0; i < 2; i += 1) await api('get', '/api/projects', 'tenantb', t.b);
      await api('get', '/api/health', 'tenanta');                // public
      await api('get', '/api/projects', 'tenanta');              // not logged in -> 401, not counted
      await api('get', '/api/billing/usage', 'tenanta', t.a);    // billing is free

      expect((await usageUsed('tenanta', t.a)) - baseA).toBe(3);
      expect((await usageUsed('tenantb', t.b)) - baseB).toBe(2);
    });

    test('daily series has 30 gap-free days and today contains the calls', async () => {
      const res = await api('get', '/api/billing/overview', 'tenanta', t.a);
      expect(res.body.data.daily).toHaveLength(30);
      expect(res.body.data.daily[29].count).toBeGreaterThanOrEqual(3);
      const usage = await api('get', '/api/billing/usage?days=7', 'tenanta', t.a);
      expect(usage.body.data.daily).toHaveLength(7);
    });
  });

  describe('RBAC on billing', () => {
    test('Viewer has no billing access at all', async () => {
      expect((await api('get', '/api/billing/overview', 'tenanta', viewerToken)).status).toBe(403);
      expect((await api('post', '/api/billing/checkout-session', 'tenanta', viewerToken)).status).toBe(403);
    });
    test('Manager can view billing but not manage it', async () => {
      expect((await api('get', '/api/billing/overview', 'tenanta', managerToken)).status).toBe(200);
      for (const path of ['checkout-session', 'portal-session', 'sync-now']) {
        const res = await api('post', `/api/billing/${path}`, 'tenanta', managerToken);
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    });
    test('no token -> 401, token of tenant A on tenant B -> 403 TENANT_MISMATCH', async () => {
      expect((await api('get', '/api/billing/overview', 'tenanta')).status).toBe(401);
      const res = await api('get', '/api/billing/overview', 'tenantb', t.a);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('TENANT_MISMATCH');
    });
  });

  describe('dashboard only returns what the role may see', () => {
    test('Admin gets team data and the usage card', async () => {
      const res = await api('get', '/api/dashboard/summary', 'tenanta', t.a);
      expect(Array.isArray(res.body.data.recentUsers)).toBe(true);
      expect(res.body.data.usage).toMatchObject({ planLabel: 'Free' });
      expect(res.body.data.usage.daily).toHaveLength(14);
    });
    test('Viewer gets neither team data nor usage', async () => {
      const res = await api('get', '/api/dashboard/summary', 'tenanta', viewerToken);
      expect(res.status).toBe(200);
      expect(res.body.data.recentUsers).toBeNull();
      expect(res.body.data.usage).toBeNull();
      expect(res.body.data.stats.roles).toEqual([]);
    });
  });

  describe('without Stripe keys (default)', () => {
    test('overview says "not configured"; checkout and portal answer 503 BILLING_NOT_CONFIGURED', async () => {
      const ov = await api('get', '/api/billing/overview', 'tenanta', t.a);
      expect(ov.body.data.stripe).toMatchObject({ configured: false });
      expect(ov.body.data.plan.key).toBe('free');
      expect(ov.body.data.subscription.status).toBe('none');
      expect((await api('post', '/api/billing/checkout-session', 'tenanta', t.a)).body.error.code).toBe('BILLING_NOT_CONFIGURED');
      expect((await api('post', '/api/billing/portal-session', 'tenanta', t.a)).body.error.code).toBe('BILLING_NOT_CONFIGURED');
    });
    test('sync-now is refused while there is no subscription', async () => {
      const res = await api('post', '/api/billing/sync-now', 'tenanta', t.a);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('NOT_SUBSCRIBED');
    });
  });

  describe('full subscription flow with a fake Stripe client', () => {
    beforeEach(() => stripeService.setStripeClientForTests(stripe));

    test('checkout creates ONE customer, links the tenant and redirects to the tenant app', async () => {
      const res = await api('post', '/api/billing/checkout-session', 'tenanta', t.a);
      expect(res.status).toBe(200);
      expect(res.body.data.url).toBe('https://checkout.stripe.test/session/1');

      const args = stripe.checkout.sessions.create.mock.calls[0][0];
      expect(args).toMatchObject({ mode: 'subscription', customer: 'cus_fake1', client_reference_id: String(tenantA._id) });
      expect(args.line_items).toEqual([{ price: 'price_test_unit' }]);
      expect(args.success_url).toBe('http://tenanta.localhost:5173/app/billing?checkout=success');
      expect(args.subscription_data.metadata.tenantId).toBe(String(tenantA._id));

      await api('post', '/api/billing/checkout-session', 'tenanta', t.a);
      expect(stripe.customers.create).toHaveBeenCalledTimes(1); // customer reused
      expect((await Tenant.findById(tenantA._id).lean()).billing.stripeCustomerId).toBe('cus_fake1');
    });

    test('portal needs a billing account (tenant B has none)', async () => {
      const b = await api('post', '/api/billing/portal-session', 'tenantb', t.b);
      expect(b.status).toBe(409);
      expect(b.body.error.code).toBe('NO_BILLING_ACCOUNT');
      const a = await api('post', '/api/billing/portal-session', 'tenanta', t.a);
      expect(a.body.data.url).toBe('https://billing.stripe.test/portal/1');
    });

    test('a signed "subscription created" webhook upgrades the plan; a repeat delivery is ignored', async () => {
      const first = await sendWebhook(subscriptionEvent('evt_int_1', 'customer.subscription.created', 'active'));
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ received: true, handled: true, duplicate: false });
      const tenant = await Tenant.findById(tenantA._id).lean();
      expect(tenant.plan).toBe('professional');
      expect(tenant.billing).toMatchObject({ subscriptionStatus: 'active', stripeSubscriptionId: 'sub_fake1' });
      expect(tenant.billing.meteringStartedAt).toBeTruthy();

      const again = await sendWebhook(subscriptionEvent('evt_int_1', 'customer.subscription.created', 'active'));
      expect(again.body).toMatchObject({ received: true, duplicate: true });

      const current = await api('get', '/api/tenants/current', 'tenanta', t.a);
      expect(current.body.data.tenant.plan).toBe('professional');
      expect(JSON.stringify(current.body)).not.toMatch(/cus_fake1/); // Stripe ids are not exposed there
    });

    test('a webhook with a bad signature changes nothing', async () => {
      const payload = JSON.stringify(subscriptionEvent('evt_int_bad', 'customer.subscription.deleted', 'canceled'));
      const res = await request(app).post('/api/billing/webhook').set('Content-Type', 'application/json').set('Stripe-Signature', 't=1,v1=deadbeef').send(payload);
      expect(res.status).toBe(400);
      expect((await Tenant.findById(tenantA._id).lean()).plan).toBe('professional');
    });

    test('already subscribed: checkout is refused with 409 ALREADY_SUBSCRIBED', async () => {
      const res = await api('post', '/api/billing/checkout-session', 'tenanta', t.a);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ALREADY_SUBSCRIBED');
    });

    test('sync-now reports only the unsynced difference, exactly once', async () => {
      for (let i = 0; i < 4; i += 1) await api('get', '/api/projects', 'tenanta', t.a);
      const sumOfEvents = () => stripe.billing.meterEvents.create.mock.calls.reduce((s, c) => s + Number(c[0].payload.value), 0);

      const first = await api('post', '/api/billing/sync-now', 'tenanta', t.a);
      expect(first.status).toBe(200);
      expect(first.body.data).toMatchObject({ dryRun: false, failed: false });
      expect(first.body.data.unitsSent).toBeGreaterThanOrEqual(4);
      expect(sumOfEvents()).toBe(first.body.data.unitsSent);
      const call = stripe.billing.meterEvents.create.mock.calls[0][0];
      expect(call).toMatchObject({ event_name: 'api_calls' });
      expect(call.payload.stripe_customer_id).toBe('cus_fake1');
      expect(call.identifier).toMatch(/^tos_[0-9a-f]{40}$/);

      const eventsAfterFirst = stripe.billing.meterEvents.create.mock.calls.length;
      const second = await api('post', '/api/billing/sync-now', 'tenanta', t.a);
      expect(second.body.data.unitsSent).toBe(0);
      expect(stripe.billing.meterEvents.create.mock.calls.length).toBe(eventsAfterFirst);

      await api('get', '/api/projects', 'tenanta', t.a);
      await api('get', '/api/projects', 'tenanta', t.a);
      const third = await api('post', '/api/billing/sync-now', 'tenanta', t.a);
      expect(third.body.data.unitsSent).toBe(2);

      const ov = await api('get', '/api/billing/overview', 'tenanta', t.a);
      expect(ov.body.data.usage.pendingSync).toBe(0);
      expect(ov.body.data.usage.syncedToStripe).toBe(ov.body.data.usage.used);
      expect(ov.body.data.usage.lastSyncAt).toBeTruthy();
    });

    test('tenant B (not subscribed) is never reported to Stripe', async () => {
      await api('get', '/api/projects', 'tenantb', t.b);
      stripe.billing.meterEvents.create.mockClear();
      await api('post', '/api/billing/sync-now', 'tenanta', t.a);
      const customers = stripe.billing.meterEvents.create.mock.calls.map((c) => c[0].payload.stripe_customer_id);
      customers.forEach((c) => expect(c).toBe('cus_fake1'));
    });

    test('a Stripe outage is stored as an error and the usage stays pending for the next run', async () => {
      await api('get', '/api/projects', 'tenanta', t.a);
      stripe.billing.meterEvents.create.mockRejectedValueOnce(new Error('Stripe is down'));
      const res = await api('post', '/api/billing/sync-now', 'tenanta', t.a);
      expect(res.body.data.failed).toBe(true);
      const ov = await api('get', '/api/billing/overview', 'tenanta', t.a);
      expect(ov.body.data.usage.pendingSync).toBeGreaterThanOrEqual(1);
      expect(ov.body.data.usage.lastSyncError).toMatch(/Stripe is down/);

      await api('post', '/api/billing/sync-now', 'tenanta', t.a); // next run succeeds
      const after = await api('get', '/api/billing/overview', 'tenanta', t.a);
      expect(after.body.data.usage.pendingSync).toBe(0);
      expect(after.body.data.usage.lastSyncError).toBeNull();
    });

    test('subscription deleted: back to the free plan and syncing stops', async () => {
      const res = await sendWebhook(subscriptionEvent('evt_int_2', 'customer.subscription.deleted', 'canceled'));
      expect(res.body.handled).toBe(true);
      const tenant = await Tenant.findById(tenantA._id).lean();
      expect(tenant.plan).toBe('free');
      expect(tenant.billing.subscriptionStatus).toBe('canceled');
      expect(tenant.billing.meteringStartedAt).toBeUndefined();
      expect((await api('post', '/api/billing/sync-now', 'tenanta', t.a)).body.error.code).toBe('NOT_SUBSCRIBED');
    });
  });

  test('the host header decides the tenant: tenant B can never read tenant A usage rows', async () => {
    const rowsA = await UsageRecord.countDocuments({ tenantId: tenantA._id });
    expect(rowsA).toBeGreaterThan(0);
    const bOverview = await api('get', '/api/billing/overview', 'tenantb', t.b);
    const tenantB = await Tenant.findOne({ slug: 'tenantb' });
    const bTotal = (await UsageRecord.aggregate([{ $match: { tenantId: tenantB._id } }, { $group: { _id: null, n: { $sum: '$count' } } }]))[0].n;
    expect(bOverview.body.data.usage.used).toBe(bTotal);
    expect(host('tenantb')).toBe('tenantb.localhost');
  });
});
