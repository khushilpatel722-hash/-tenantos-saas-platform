const U = require('../../utils/usage');
const P = require('../../utils/plans');

describe('usage helpers (Week 4)', () => {
  test('hourStart / dayStart / monthRange use UTC', () => {
    const d = new Date('2026-12-24T13:47:22.500Z');
    expect(U.hourStart(d).toISOString()).toBe('2026-12-24T13:00:00.000Z');
    expect(U.dayStart(d).toISOString()).toBe('2026-12-24T00:00:00.000Z');
    const m = U.monthRange(d);
    expect(m.start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(m.end.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  test('eventIdentifier is stable for the same range and different for another range or tenant', () => {
    const bucket = new Date('2026-12-24T13:00:00Z');
    const a = U.eventIdentifier('t1', 'api_calls', bucket, 0, 10);
    expect(U.eventIdentifier('t1', 'api_calls', bucket, 0, 10)).toBe(a);
    expect(U.eventIdentifier('t1', 'api_calls', bucket, 10, 15)).not.toBe(a);
    expect(U.eventIdentifier('t2', 'api_calls', bucket, 0, 10)).not.toBe(a);
    expect(a).toMatch(/^tos_[0-9a-f]{40}$/);
  });

  test('eventTimestamp: normal, clamped to subscription start, never in the future, null when too old', () => {
    const now = new Date('2026-12-24T13:30:00Z');
    const bucket = new Date('2026-12-24T13:00:00Z');
    expect(U.eventTimestamp({ bucket, now })).toBe(Math.floor(bucket.getTime() / 1000));

    const started = new Date('2026-12-24T13:20:00Z');
    expect(U.eventTimestamp({ bucket, meteringStartedAt: started, now })).toBe(Math.floor(started.getTime() / 1000));

    const future = new Date('2026-12-24T14:00:00Z');
    expect(U.eventTimestamp({ bucket: future, now })).toBe(Math.floor(now.getTime() / 1000));

    const old = new Date(now.getTime() - 35 * U.DAY_MS);
    expect(U.eventTimestamp({ bucket: old, now })).toBeNull();
    const ok = new Date(now.getTime() - 33 * U.DAY_MS);
    expect(U.eventTimestamp({ bucket: ok, now })).not.toBeNull();
  });

  test('fillDailySeries returns a gap-free, oldest-first list', () => {
    const now = new Date('2026-12-24T10:00:00Z');
    const out = U.fillDailySeries([{ _id: '2026-12-22', count: 5 }, { _id: '2026-12-24', count: 2 }], 4, now);
    expect(out).toEqual([
      { date: '2026-12-21', count: 0 },
      { date: '2026-12-22', count: 5 },
      { date: '2026-12-23', count: 0 },
      { date: '2026-12-24', count: 2 },
    ]);
  });
});

describe('plan allowances (Week 4)', () => {
  test('levels: ok, warning at 80 %, exceeded at 100 %, unlimited', () => {
    expect(P.usageLevel(10, 1000)).toBe('ok');
    expect(P.usageLevel(799, 1000)).toBe('ok');
    expect(P.usageLevel(800, 1000)).toBe('warning');
    expect(P.usageLevel(1000, 1000)).toBe('exceeded');
    expect(P.usageLevel(5, null)).toBe('unlimited');
  });
  test('percent is capped at 100 and unknown plans fall back to the free allowance', () => {
    expect(P.usagePercent(500, 1000)).toBe(50);
    expect(P.usagePercent(5000, 1000)).toBe(100);
    expect(P.usagePercent(5, null)).toBe(0);
    expect(P.allowanceFor('nope')).toBe(P.PLAN_ALLOWANCE.free);
    expect(P.allowanceFor('enterprise')).toBeNull();
  });
});
