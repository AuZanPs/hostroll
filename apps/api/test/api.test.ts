import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DAY_MS,
  MAX_HOSTS_PER_WORKSPACE,
  MAX_SESSIONS_PER_WEEK,
  addDays,
  weekStart,
  wibDate,
  wibToMs,
} from '@hostroll/shared';
import { client, startApi, type Api } from './harness';

let api: Api;
beforeAll(async () => {
  api = await startApi();
}, 60_000);
afterAll(async () => {
  await api?.dispose();
});

// A day a little ahead, so every slot is in the future and in one month.
const today = wibDate(Date.now());
const base = (() => {
  const d = addDays(today, 2);
  return d.slice(0, 7) === addDays(d, 1).slice(0, 7) ? d : addDays(d, 2);
})();
const month = base.slice(0, 7);

const host = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  phone: '0812 3456',
  hourlyRate: 25_000,
  commissionBps: 100,
  tiers: [{ minGmv: 10_000_000, bps: 200 }],
  attendanceBonus: 500_000,
  noShowPenalty: 100_000,
  active: true,
  ...extra,
});
const slot = (hostId: string | null, start: string, end: string, date = base) => ({
  hostId,
  platform: 'tiktok',
  channel: 'Main',
  date,
  start,
  end,
  notes: '',
});

async function ownerWithShop(email: string, shop: string) {
  const c = client(api);
  await c.signUp(email);
  const ws = await c.post('/api/workspace', { name: shop });
  expect(ws.status).toBe(201);
  return c;
}

async function buyPass(c: ReturnType<typeof client>, plan: 'shop' | 'studio' = 'shop') {
  const order = await c.post('/api/billing/checkout', { plan });
  expect(order.status).toBe(200);
  expect(order.json.simulated).toBe(true);
  const settled = await c.post(`/api/billing/dev/settle/${order.json.orderId}`);
  expect(settled.status).toBe(200);
  return order.json.orderId as string;
}

describe('without a session', () => {
  it.each([
    ['GET', '/api/me'],
    ['POST', '/api/workspace'],
    ['DELETE', '/api/account'],
    ['GET', '/api/hosts'],
    ['GET', `/api/sessions?from=${base}&to=${base}`],
    ['GET', '/api/dashboard'],
    ['GET', `/api/payroll?month=${month}`],
    ['GET', '/api/billing'],
    ['POST', '/api/billing/checkout'],
  ])('%s %s is 401', async (method, path) => {
    const r = await client(api).raw(method, path, method === 'GET' ? undefined : {});
    expect(r.status).toBe(401);
    expect(r.json).toEqual({ error: 'unauthorized' });
  });

  it('answers unknown API paths with a JSON 404', async () => {
    const r = await client(api).get('/api/nope');
    expect(r.status).toBe(404);
    expect(r.json).toEqual({ error: 'not_found' });
  });
});

describe('API hygiene', () => {
  it('sends strict headers and no-store on API answers', async () => {
    const r = await client(api).get('/api/health');
    expect(r.json).toEqual({ ok: true });
    expect(r.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  it('gives CORS headers to configured origins only', async () => {
    const c = client(api);
    const good = await c.raw('OPTIONS', '/api/me', undefined, {
      origin: 'http://localhost:5173',
      'access-control-request-method': 'GET',
    });
    expect(good.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(good.headers.get('access-control-allow-credentials')).toBe('true');
    const bad = await c.raw('OPTIONS', '/api/me', undefined, {
      origin: 'https://evil.example',
      'access-control-request-method': 'GET',
    });
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('keeps auth errors free of internals', async () => {
    const c = client(api);
    await c.signUp('hygiene@hostroll.test');
    const wrong = await client(api).post('/api/auth/sign-in/email', {
      email: 'hygiene@hostroll.test',
      password: 'not-the-password',
    });
    expect(wrong.status).toBe(401);
    expect(wrong.text).not.toMatch(/stack|at .*\.(ts|js|mjs):\d+/);
    const broken = await client(api).raw('POST', '/api/auth/sign-up/email', '{"email":', {
      'content-type': 'application/json',
    });
    expect(broken.status).toBeGreaterThanOrEqual(400);
    expect(broken.status).toBeLessThan(500);
    expect(broken.text).not.toMatch(/stack|node_modules/);
  });

  it('rate limits sign-in when the binding says so', async () => {
    const denied = { limit: async () => ({ success: false }) } as unknown as RateLimit;
    const r = await client(api, { AUTH_LIMIT: denied }).post('/api/auth/sign-in/email', {
      email: 'a@b.co',
      password: 'whatever-123',
    });
    expect(r.status).toBe(429);
    expect(r.json).toEqual({ error: 'rate_limited' });
  });

  it('rate limits payslip lookups and the Midtrans notification', async () => {
    const denied = { limit: async () => ({ success: false }) } as unknown as RateLimit;
    const c = client(api, { PUBLIC_LIMIT: denied });
    expect((await c.get('/api/public/payslip/abcdefghijklmnopqrstuvwxyz')).status).toBe(429);
    expect((await c.post('/api/billing/midtrans/notify', {})).status).toBe(429);
    // A limiter that throws lets traffic through rather than failing it.
    const broken = { limit: async () => { throw new Error('down'); } } as unknown as RateLimit;
    expect((await client(api, { PUBLIC_LIMIT: broken }).get('/api/public/payslip/abcdefghijklmnopqrstuvwxyz')).status).toBe(404);
  });
});

describe('one shop, end to end', () => {
  let a: ReturnType<typeof client>;
  let b: ReturnType<typeof client>;
  let rara = '';
  let bima = '';
  let raraSession = '';
  let overnight = '';
  let firstOrder = '';

  it('signs up and sees no shop yet', async () => {
    a = client(api);
    await a.signUp('owner-a@hostroll.test');
    const me = await a.get('/api/me');
    expect(me.status).toBe(200);
    expect(me.json.user.email).toBe('owner-a@hostroll.test');
    expect(me.json.workspace).toBeNull();
    expect((await a.get('/api/hosts')).json).toEqual({ error: 'no_workspace' });
  });

  it('names the shop once; a second create returns the same shop', async () => {
    const first = await a.post('/api/workspace', { name: 'Rara Store' });
    expect(first.status).toBe(201);
    expect(first.json.workspace.effectivePlan).toBe('free');
    const again = await a.post('/api/workspace', { name: 'Other name' });
    expect(again.status).toBe(200);
    expect(again.json.workspace.id).toBe(first.json.workspace.id);
    expect(again.json.workspace.name).toBe('Rara Store');
  });

  it('rejects malformed JSON and invalid bodies with 400 invalid', async () => {
    const broken = await a.raw('POST', '/api/hosts', '{"name":', { 'content-type': 'application/json' });
    expect(broken.status).toBe(400);
    expect(broken.json.error).toBe('invalid');
    const empty = await a.post('/api/hosts', { name: '' });
    expect(empty.status).toBe(400);
    expect(empty.json.error).toBe('invalid');
    expect(Array.isArray(empty.json.issues)).toBe(true);
    const rich = await a.post('/api/hosts', host('Too rich', { hourlyRate: 50_000_000 }));
    expect(rich.status).toBe(400);
    expect(rich.json.issues[0].path).toBe('hourlyRate');
  });

  it('adds hosts, drops tiers on Free, and keeps names unique per shop', async () => {
    const r = await a.post('/api/hosts', host('  Rara   Putri '));
    expect(r.status).toBe(201);
    expect(r.json.host.name).toBe('Rara Putri');
    expect(r.json.host.tiers).toEqual([]);
    rara = r.json.host.id;

    const dup = await a.post('/api/hosts', host('rara putri'));
    expect(dup.status).toBe(409);
    expect(dup.json).toEqual({ error: 'host_name_taken' });

    const bm = await a.post('/api/hosts', host('Bima'));
    expect(bm.status).toBe(201);
    bima = bm.json.host.id;

    const third = await a.post('/api/hosts', host('Citra'));
    expect(third.status).toBe(402);
    expect(third.json).toMatchObject({ error: 'host_limit', limit: 2, plan: 'free' });

    const benched = await a.post('/api/hosts', host('Citra', { active: false }));
    expect(benched.status).toBe(201);
    const turnOn = await a.patch(`/api/hosts/${benched.json.host.id}`, host('Citra', { active: true }));
    expect(turnOn.status).toBe(402);

    const rename = await a.patch(`/api/hosts/${bima}`, host('RARA PUTRI'));
    expect(rename.status).toBe(409);
    expect(rename.json.error).toBe('host_name_taken');
    const keep = await a.patch(`/api/hosts/${bima}`, host('bima', { hourlyRate: 30_000 }));
    expect(keep.status).toBe(200);
    expect(keep.json.host.name).toBe('bima');

    const list = await a.get('/api/hosts');
    expect(list.json.hosts.map((h: { name: string }) => h.name)).toEqual(['bima', 'Citra', 'Rara Putri']);
  });

  it('schedules lives, catches clashes, and handles overnight slots', async () => {
    const s = await a.post('/api/sessions', slot(rara, '19:00', '21:00'));
    expect(s.status).toBe(201);
    raraSession = s.json.session.id;
    expect(s.json.session.startsAt).toBe(wibToMs(base, '19:00'));

    const clash = await a.post('/api/sessions', slot(rara, '20:00', '22:00'));
    expect(clash.status).toBe(409);
    expect(clash.json.error).toBe('host_clash');
    expect(clash.json.clash.id).toBe(raraSession);

    const night = await a.post('/api/sessions', slot(bima, '22:00', '02:00'));
    expect(night.status).toBe(201);
    overnight = night.json.session.id;
    expect(night.json.session.endsAt - night.json.session.startsAt).toBe(4 * 60 * 60_000);
    expect(night.json.session.endsAt).toBe(wibToMs(addDays(base, 1), '02:00'));

    // Bima is still on air at 01:00 the next day.
    const after = await a.post('/api/sessions', slot(bima, '01:00', '03:00', addDays(base, 1)));
    expect(after.status).toBe(409);

    const open = await a.post('/api/sessions', slot(null, '10:00', '12:00'));
    expect(open.status).toBe(201);
  });

  it('refuses lives over 12 hours, impossible days and far-off dates', async () => {
    const long = await a.post('/api/sessions', slot(rara, '08:00', '21:00'));
    expect(long.status).toBe(400);
    expect(long.json.issues.map((i: { path: string }) => i.path)).toContain('end');
    const longNight = await a.post('/api/sessions', slot(rara, '20:00', '09:00'));
    expect(longNight.status).toBe(400);
    const twelve = await a.post('/api/sessions', slot(rara, '07:00', '19:00'));
    expect(twelve.status).toBe(201);
    await a.del(`/api/sessions/${twelve.json.session.id}`);

    expect((await a.post('/api/sessions', slot(rara, '10:00', '11:00', '2026-02-31'))).status).toBe(400);
    const far = await a.post('/api/sessions', slot(rara, '10:00', '11:00', addDays(today, 401)));
    expect(far.status).toBe(400);
    expect(far.json.issues[0].path).toBe('date');
    const past = await a.post('/api/sessions', slot(rara, '10:00', '11:00', addDays(today, -401)));
    expect(past.status).toBe(400);

    expect((await a.get('/api/sessions?from=2026-13-01&to=2026-13-02')).json).toEqual({ error: 'invalid_range' });
    const list = await a.get(`/api/sessions?from=${base}&to=${base}`);
    expect(list.json.sessions).toHaveLength(3);
  });

  it('records results within sane caps', async () => {
    const tooBig = await a.post(`/api/sessions/${raraSession}/result`, { status: 'done', gmv: 20_000_000_000 });
    expect(tooBig.status).toBe(400);
    const done = await a.post(`/api/sessions/${raraSession}/result`, {
      status: 'done',
      gmv: 5_000_000,
      orders: 50,
      viewers: 1200,
    });
    expect(done.status).toBe(200);
    expect(done.json.session).toMatchObject({ status: 'done', gmv: 5_000_000, orders: 50 });
    const noShow = await a.post(`/api/sessions/${overnight}/result`, { status: 'no_show', gmv: 999 });
    expect(noShow.json.session).toMatchObject({ status: 'no_show', gmv: 0 });
  });

  it('computes the month of pay', async () => {
    const r = await a.get(`/api/payroll?month=${month}`);
    expect(r.status).toBe(200);
    const row = r.json.rows.find((x: { hostId: string }) => x.hostId === rara);
    // 2 h x 25,000 + 1% of 5,000,000 + attendance bonus 500,000.
    expect(row.breakdown).toMatchObject({
      doneSessions: 1,
      minutes: 120,
      gmv: 5_000_000,
      basePay: 50_000,
      appliedBps: 100,
      commission: 50_000,
      attendanceBonus: 500_000,
      penalty: 0,
      total: 600_000,
    });
    expect(row.gmvPerHour).toBe(2_500_000);
    const bm = r.json.rows.find((x: { hostId: string }) => x.hostId === bima);
    expect(bm.breakdown).toMatchObject({ noShows: 1, penalty: 100_000, attendanceBonus: 0, total: 0 });
    expect((await a.get('/api/payroll?month=2026-13')).json).toEqual({ error: 'invalid_month' });
  });

  it('keeps CSV export and payslip links behind a paid plan', async () => {
    const csv = await a.get(`/api/payroll/export.csv?month=${month}`);
    expect(csv.status).toBe(402);
    expect(csv.json).toEqual({ error: 'plan_required', plan: 'shop' });
    const slip = await a.post('/api/payroll/issue', { hostId: rara, month });
    expect(slip.status).toBe(402);
  });

  it('isolates a second shop completely', async () => {
    b = await ownerWithShop('owner-b@hostroll.test', 'Studio Bima');
    expect((await b.get('/api/hosts')).json.hosts).toEqual([]);
    expect((await b.get(`/api/sessions?from=${base}&to=${base}`)).json.sessions).toEqual([]);
    expect((await b.patch(`/api/hosts/${rara}`, host('Stolen'))).status).toBe(404);
    expect((await b.del(`/api/hosts/${rara}`)).status).toBe(404);
    expect((await b.patch(`/api/sessions/${raraSession}`, slot(null, '10:00', '11:00'))).status).toBe(404);
    expect((await b.post(`/api/sessions/${raraSession}/result`, { status: 'cancelled' })).status).toBe(404);
    expect((await b.del(`/api/sessions/${raraSession}`)).status).toBe(404);
    const attach = await b.post('/api/sessions', slot(rara, '09:00', '10:00'));
    expect(attach.status).toBe(400);
    expect(attach.json).toEqual({ error: 'host_not_found' });
    // Host names are unique per shop, not across shops.
    expect((await b.post('/api/hosts', host('Rara Putri'))).status).toBe(201);
    const pay = await b.get(`/api/payroll?month=${month}`);
    expect(pay.json.rows.every((r: { hostId: string }) => r.hostId !== rara)).toBe(true);
    // A's session is untouched.
    const still = await a.get(`/api/sessions?from=${base}&to=${base}`);
    expect(still.json.sessions.find((s: { id: string }) => s.id === raraSession).status).toBe('done');
  });

  it('buys a pass with the simulated checkout and settles it once', async () => {
    const info = await a.get('/api/billing');
    expect(info.json).toMatchObject({ checkoutOpen: false, devSettle: true, plan: 'free' });
    const order = await a.post('/api/billing/checkout', { plan: 'shop' });
    expect(order.json.simulated).toBe(true);
    expect(order.json.redirectUrl).toContain('/app/billing?order=');
    firstOrder = order.json.orderId;

    // Another shop cannot settle or sync this order.
    expect((await b.post(`/api/billing/dev/settle/${firstOrder}`)).status).toBe(404);
    expect((await b.post(`/api/billing/sync/${firstOrder}`)).status).toBe(404);

    const before = Date.now();
    expect((await a.post(`/api/billing/dev/settle/${firstOrder}`)).status).toBe(200);
    const me = await a.get('/api/me');
    expect(me.json.workspace.effectivePlan).toBe('shop');
    const until = me.json.workspace.planUntil as number;
    expect(until).toBeGreaterThanOrEqual(before + 30 * DAY_MS);
    expect(until).toBeLessThan(Date.now() + 30 * DAY_MS + 1000);

    expect((await a.post(`/api/billing/dev/settle/${firstOrder}`)).status).toBe(200);
    expect((await a.get('/api/me')).json.workspace.planUntil).toBe(until);

    await buyPass(a);
    expect((await a.get('/api/me')).json.workspace.planUntil).toBe(until + 30 * DAY_MS);
    const history = await a.get('/api/billing');
    expect(history.json.payments.filter((p: { status: string }) => p.status === 'paid')).toHaveLength(2);
  });

  it('unlocks tiers, CSV export and payslip links on Shop', async () => {
    const r = await a.patch(`/api/hosts/${rara}`, host('Rara Putri'));
    expect(r.json.host.tiers).toEqual([{ minGmv: 10_000_000, bps: 200 }]);

    const csv = await a.get(`/api/payroll/export.csv?month=${month}`);
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(csv.headers.get('content-disposition')).toContain(`host-payroll-${month}.csv`);
    expect(csv.text.replace(/^﻿/, '').split('\r\n')[0]).toBe(
      'host,sessions_done,no_shows,live_minutes,gmv,base_pay,commission_percent,commission,attendance_bonus,penalty,total',
    );

    const issued = await a.post('/api/payroll/issue', { hostId: rara, month });
    expect(issued.status).toBe(200);
    const token = issued.json.payslip.token as string;
    expect(issued.json.payslip.total).toBe(600_000);
    const again = await a.post('/api/payroll/issue', { hostId: rara, month });
    expect(again.json.payslip.token).toBe(token);

    const pub = await client(api).get(`/api/public/payslip/${token}`);
    expect(pub.status).toBe(200);
    expect(pub.json.payslip).toMatchObject({ shopName: 'Rara Store', hostName: 'Rara Putri', month });
    expect(pub.headers.get('cache-control')).toBe('private, no-store');
    expect((await client(api).get('/api/public/payslip/short')).status).toBe(404);
    expect((await client(api).get('/api/public/payslip/abcdefghijklmnopqrstuvwxyz012345')).json).toEqual({
      error: 'not_found',
    });

    // A host with history cannot be deleted, only deactivated.
    expect((await a.del(`/api/hosts/${rara}`)).json).toEqual({ error: 'host_has_history' });
  });

  it('copies a week once and skips what is already there', async () => {
    const monday = weekStart(base);
    const first = await a.post('/api/sessions/copy-week', { weekStart: monday });
    expect(first.status).toBe(200);
    expect(first.json.copied).toBeGreaterThanOrEqual(3);
    expect(first.json.full).toBe(false);
    const second = await a.post('/api/sessions/copy-week', { weekStart: monday });
    expect(second.json).toMatchObject({ copied: 0, skipped: first.json.copied, full: false });
    const next = await a.get(`/api/sessions?from=${addDays(base, 7)}&to=${addDays(base, 7)}`);
    expect(next.json.sessions.every((s: { status: string; gmv: number }) => s.status === 'scheduled' && s.gmv === 0)).toBe(true);
    expect((await a.post('/api/sessions/copy-week', { weekStart: '2026-02-30' })).status).toBe(400);
  });

  it('rejects a Midtrans notification that is not JSON or not signed', async () => {
    const anon = client(api);
    const notJson = await anon.raw('POST', '/api/billing/midtrans/notify', 'order_id=x', {
      'content-type': 'application/x-www-form-urlencoded',
    });
    expect(notJson.status).toBe(400);
    const unsigned = await anon.post('/api/billing/midtrans/notify', {
      order_id: firstOrder,
      status_code: '200',
      gross_amount: '149000.00',
      signature_key: 'nope',
    });
    expect(unsigned.status).toBe(401);
    expect(unsigned.json).toEqual({ error: 'bad_signature' });
  });
});

describe('limits', () => {
  it('caps hosts per shop and sessions per week', async () => {
    const c = await ownerWithShop('limits@hostroll.test', 'Big Shop');
    const ws = (await c.get('/api/me')).json.workspace.id as string;
    const rows = Array.from({ length: MAX_HOSTS_PER_WORKSPACE }, (_, i) => `('h${i}-${ws}', '${ws}', 'Host ${i}', 0)`);
    await api.db.prepare(`INSERT INTO hosts (id, workspace_id, name, active) VALUES ${rows.join(',')}`).run();
    const over = await c.post('/api/hosts', host('One more', { active: false }));
    expect(over.status).toBe(409);
    expect(over.json).toEqual({ error: 'too_many_hosts', limit: MAX_HOSTS_PER_WORKSPACE });

    const monday = weekStart(addDays(today, 14));
    const from = wibToMs(monday);
    const slots = Array.from(
      { length: MAX_SESSIONS_PER_WEEK },
      (_, i) => `('s${i}-${ws}', '${ws}', 'tiktok', ${from + i * 60_000}, ${from + i * 60_000 + 30_000})`,
    );
    for (let i = 0; i < slots.length; i += 250) {
      await api.db
        .prepare(`INSERT INTO live_sessions (id, workspace_id, platform, starts_at, ends_at) VALUES ${slots.slice(i, i + 250).join(',')}`)
        .run();
    }
    const full = await c.post('/api/sessions', slot(null, '20:00', '21:00', addDays(monday, 3)));
    expect(full.status).toBe(409);
    expect(full.json).toEqual({ error: 'week_full', limit: MAX_SESSIONS_PER_WEEK });
    const nextWeek = await c.post('/api/sessions', slot(null, '20:00', '21:00', addDays(monday, 7)));
    expect(nextWeek.status).toBe(201);
    // Copying the full week onto a week that already has one slot stops at the cap.
    const copy = await c.post('/api/sessions/copy-week', { weekStart: monday });
    expect(copy.json.copied).toBe(MAX_SESSIONS_PER_WEEK - 1);
    expect(copy.json.full).toBe(true);
  }, 30_000);
});

describe('DELETE /api/account', () => {
  it('needs the shop name and then removes everything', async () => {
    const c = await ownerWithShop('leaving@hostroll.test', 'Leaving Store');
    await buyPass(c);
    const h = await c.post('/api/hosts', host('Dewi'));
    const s = await c.post('/api/sessions', slot(h.json.host.id, '09:00', '10:00'));
    await c.post(`/api/sessions/${s.json.session.id}/result`, { status: 'done', gmv: 1_000_000 });
    const slip = await c.post('/api/payroll/issue', { hostId: h.json.host.id, month });
    const token = slip.json.payslip.token as string;
    const userId = (await c.get('/api/me')).json.user.id as string;
    const cookie = [...c.jar].map(([k, v]) => `${k}=${v}`).join('; ');

    expect((await c.del('/api/account')).json.error).toBe('invalid');
    expect((await c.del('/api/account', { confirm: 'Leaving Stor' })).json).toEqual({ error: 'confirm_mismatch' });
    const gone = await c.del('/api/account', { confirm: '  leaving STORE ' });
    expect(gone.status).toBe(200);
    expect(gone.json).toEqual({ ok: true });

    expect((await c.get('/api/me')).status).toBe(401);
    expect((await client(api).get('/api/me', { cookie })).status).toBe(401);
    expect((await client(api).get(`/api/public/payslip/${token}`)).status).toBe(404);
    for (const table of ['users', 'sessions', 'accounts']) {
      const col = table === 'users' ? 'id' : 'user_id';
      const r = await api.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = ?`).bind(userId).first<{ n: number }>();
      expect(r?.n).toBe(0);
    }
    const left = await api.db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM workspaces WHERE owner_id = ?1) + (SELECT COUNT(*) FROM payslips WHERE token = ?2) + (SELECT COUNT(*) FROM hosts WHERE name = 'Dewi') AS n`,
      )
      .bind(userId, token)
      .first<{ n: number }>();
    expect(left?.n).toBe(0);

    // The email can sign up afresh.
    await client(api).signUp('leaving@hostroll.test');
  });

  it('takes the email when no shop was named', async () => {
    const c = client(api);
    await c.signUp('noshop@hostroll.test');
    expect((await c.del('/api/account', { confirm: 'something' })).status).toBe(400);
    expect((await c.del('/api/account', { confirm: 'NoShop@Hostroll.test' })).status).toBe(200);
    expect((await c.get('/api/me')).status).toBe(401);
  });
});
