import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { DAY_MS } from '@hostroll/shared';
import { sha512Hex } from '../src/lib/crypto';
import { client, startApi, type Api } from './harness';

const KEY = 'SB-Mid-server-test';
let api: Api;
let owner: ReturnType<typeof client>;

// What the stubbed Midtrans answers next.
let snap: () => Response = () => Response.json({ token: 't', redirect_url: 'https://app.sandbox.midtrans.com/snap/x' });
let status: (orderId: string) => Response = () => new Response('no', { status: 500 });
const calls: string[] = [];

const realFetch = globalThis.fetch;
beforeAll(async () => {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('midtrans.com')) {
      calls.push(url);
      if (url.includes('/snap/v1/transactions')) return snap();
      const m = url.match(/\/v2\/([^/]+)\/status/);
      if (m) return status(decodeURIComponent(m[1]!));
      return new Response('unexpected', { status: 500 });
    }
    return realFetch(input, init);
  });
  api = await startApi({ MIDTRANS_SERVER_KEY: KEY });
  owner = client(api);
  await owner.signUp('payer@hostroll.test');
  await owner.post('/api/workspace', { name: 'Paying Store' });
}, 60_000);
afterEach(() => {
  calls.length = 0;
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await api?.dispose();
});

async function signed(orderId: string, gross = '149000.00', code = '200') {
  return {
    order_id: orderId,
    status_code: code,
    gross_amount: gross,
    transaction_status: 'settlement',
    signature_key: await sha512Hex(`${orderId}${code}${gross}${KEY}`),
  };
}
const notify = (b: unknown) => client(api).post('/api/billing/midtrans/notify', b);
const answer = (body: Record<string, string>) => () => Response.json(body);

async function newOrder() {
  const r = await owner.post('/api/billing/checkout', { plan: 'shop' });
  expect(r.status).toBe(200);
  expect(r.json.simulated).toBe(false);
  return r.json.orderId as string;
}
const planUntil = async () => (await owner.get('/api/me')).json.workspace.planUntil as number | null;

describe('Midtrans notification', () => {
  it('rejects bodies that are not a JSON notification', async () => {
    const c = client(api);
    expect((await c.raw('POST', '/api/billing/midtrans/notify', 'not json', { 'content-type': 'application/json' })).json).toEqual({
      error: 'invalid_body',
    });
    expect((await c.post('/api/billing/midtrans/notify', [1, 2])).status).toBe(400);
    expect((await c.post('/api/billing/midtrans/notify', { order_id: 'x', status_code: '200', gross_amount: '1' })).status).toBe(400);
    expect((await c.raw('POST', '/api/billing/midtrans/notify', 'x'.repeat(70_000))).status).toBe(400);
  });

  it('rejects a bad signature without calling Midtrans', async () => {
    const r = await notify({ ...(await signed('HRL-X')), signature_key: 'f'.repeat(128) });
    expect(r.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('acknowledges an unknown order with 200 and no status call', async () => {
    const r = await notify(await signed('HRL-UNKNOWN'));
    expect(r.status).toBe(200);
    expect(calls).toHaveLength(0);
  });

  it('settles a paid order once, from the status Midtrans reports', async () => {
    const id = await newOrder();
    status = answer({ order_id: id, transaction_status: 'settlement', gross_amount: '149000.00', payment_type: 'qris' });
    const before = Date.now();
    expect((await notify(await signed(id))).status).toBe(200);
    const until = await planUntil();
    expect(until).toBeGreaterThanOrEqual(before + 30 * DAY_MS);
    expect((await owner.get('/api/me')).json.workspace.effectivePlan).toBe('shop');
    expect((await notify(await signed(id))).status).toBe(200);
    expect(await planUntil()).toBe(until);
    const pay = (await owner.get('/api/billing')).json.payments.find((p: { id: string }) => p.id === id);
    expect(pay).toMatchObject({ status: 'paid', method: 'qris' });
  });

  it('answers 500 when Midtrans cannot be reached, so it retries', async () => {
    const id = await newOrder();
    status = () => new Response('down', { status: 503 });
    const r = await notify(await signed(id));
    expect(r.status).toBe(500);
    expect(r.json).toEqual({ error: 'status_unavailable' });
    const pay = (await owner.get('/api/billing')).json.payments.find((p: { id: string }) => p.id === id);
    expect(pay.status).toBe('pending');
  });

  it('refuses an amount or order that does not match the record', async () => {
    const id = await newOrder();
    status = answer({ order_id: id, transaction_status: 'settlement', gross_amount: '1000.00' });
    expect((await notify(await signed(id))).json).toEqual({ error: 'amount_mismatch' });
    status = answer({ order_id: 'HRL-OTHER', transaction_status: 'settlement', gross_amount: '149000.00' });
    expect((await notify(await signed(id))).status).toBe(400);
    const pay = (await owner.get('/api/billing')).json.payments.find((p: { id: string }) => p.id === id);
    expect(pay.status).toBe('pending');
  });

  it('marks an expired order and takes a refunded pass back', async () => {
    const dead = await newOrder();
    status = answer({ order_id: dead, transaction_status: 'expire', gross_amount: '149000.00' });
    expect((await notify(await signed(dead))).status).toBe(200);
    const payments = (await owner.get('/api/billing')).json.payments;
    expect(payments.find((p: { id: string }) => p.id === dead).status).toBe('expired');

    const id = await newOrder();
    status = answer({ order_id: id, transaction_status: 'settlement', gross_amount: '149000.00' });
    await notify(await signed(id));
    const paidUntil = (await planUntil())!;
    status = answer({ order_id: id, transaction_status: 'refund', gross_amount: '149000.00' });
    await notify(await signed(id));
    expect(await planUntil()).toBe(paidUntil - 30 * DAY_MS);
    await notify(await signed(id));
    expect(await planUntil()).toBe(paidUntil - 30 * DAY_MS);
  });

  it('answers 502 checkout_failed when Snap is down, and the dev settle stays shut', async () => {
    snap = () => new Response('down', { status: 500 });
    const r = await owner.post('/api/billing/checkout', { plan: 'studio' });
    expect(r.status).toBe(502);
    expect(r.json).toEqual({ error: 'checkout_failed' });
    expect((await owner.post('/api/billing/dev/settle/HRL-ANY')).status).toBe(404);
  });

  it('stops a shop from piling up open orders', async () => {
    snap = () => Response.json({ token: 't', redirect_url: 'https://app.sandbox.midtrans.com/snap/x' });
    let last = 200;
    for (let i = 0; i < 12 && last === 200; i += 1) last = (await owner.post('/api/billing/checkout', { plan: 'shop' })).status;
    expect(last).toBe(429);
  });
});
