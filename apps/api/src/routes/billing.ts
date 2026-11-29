/**
 * Plans are bought as 30-day passes through a Midtrans Snap checkout
 * (QRIS, GoPay, ShopeePay, virtual accounts, cards). A notification from
 * Midtrans is trusted only after its signature checks out and a fresh status
 * read from Midtrans agrees.
 */
import { Hono } from 'hono';
import { and, desc, eq, sql } from 'drizzle-orm';
import { createId } from '@paralleldrive/cuid2';
import { DAY_MS, PASS_DAYS, PLANS, checkoutInput, effectivePlan, type PaidPlanId } from '@sorot/shared';
import { randomToken } from '../lib/crypto';
import type { Db } from '../db';
import { schema } from '../db';
import {
  createSnap,
  getStatus,
  isDead,
  isPaid,
  isReversed,
  midtransConfigured,
  verifyNotification,
  type MidtransStatus,
} from '../lib/midtrans';
import { requireUser, requireWorkspace } from '../lib/session';
import { body } from '../lib/validate';
import type { AppContext } from '../types';

const app = new Hono<AppContext>();

const PASS_MS = PASS_DAYS * DAY_MS;

/**
 * Mark a pending payment paid and extend the shop's pass, once, atomically.
 * Both writes run in one D1 batch (one transaction). The pass extension is
 * computed in SQL from the row as it is, so two orders settling together
 * both count, and it applies only if this call's settle_ref won the
 * payment row: a second notification for the same order changes nothing.
 * Same plan: the new pass starts when the current one ends. A different plan
 * starts now (an upgrade takes effect at once).
 */
export async function settle(db: Db, orderId: string, method: string | null, now = Date.now()) {
  const ref = randomToken();
  await db.batch([
    db
      .update(schema.payments)
      .set({ status: 'paid', paidAt: now, method, settleRef: ref })
      .where(and(eq(schema.payments.id, orderId), eq(schema.payments.status, 'pending'))),
    db
      .update(schema.workspaces)
      .set({
        plan: sql`(SELECT ${schema.payments.plan} FROM ${schema.payments} WHERE ${schema.payments.id} = ${orderId})`,
        planUntil: sql`(CASE WHEN ${schema.workspaces.plan} = (SELECT ${schema.payments.plan} FROM ${schema.payments} WHERE ${schema.payments.id} = ${orderId}) AND ${schema.workspaces.planUntil} > ${now} THEN ${schema.workspaces.planUntil} ELSE ${now} END) + ${PASS_MS}`,
      })
      .where(
        sql`${schema.workspaces.id} = (SELECT ${schema.payments.workspaceId} FROM ${schema.payments} WHERE ${schema.payments.id} = ${orderId} AND ${schema.payments.settleRef} = ${ref})`,
      ),
  ]);
  const [row] = await db
    .select({ ref: schema.payments.settleRef })
    .from(schema.payments)
    .where(eq(schema.payments.id, orderId))
    .limit(1);
  return row?.ref === ref;
}

/**
 * A refund or chargeback on a paid order takes its 30 days back off the pass
 * (never below now), once.
 */
async function reverse(db: Db, orderId: string, now = Date.now()) {
  const ref = randomToken();
  await db.batch([
    db
      .update(schema.payments)
      .set({ status: 'refunded', settleRef: ref })
      .where(and(eq(schema.payments.id, orderId), eq(schema.payments.status, 'paid'))),
    db
      .update(schema.workspaces)
      .set({ planUntil: sql`MAX(${now}, COALESCE(${schema.workspaces.planUntil}, ${now}) - ${PASS_MS})` })
      .where(
        sql`${schema.workspaces.id} = (SELECT ${schema.payments.workspaceId} FROM ${schema.payments} WHERE ${schema.payments.id} = ${orderId} AND ${schema.payments.settleRef} = ${ref})`,
      ),
  ]);
}

async function apply(db: Db, status: MidtransStatus) {
  if (isPaid(status)) return settle(db, status.order_id, status.payment_type ?? null);
  if (isReversed(status)) {
    await reverse(db, status.order_id);
    return false;
  }
  if (isDead(status)) {
    await db
      .update(schema.payments)
      .set({ status: status.transaction_status === 'expire' ? 'expired' : 'failed' })
      .where(and(eq(schema.payments.id, status.order_id), eq(schema.payments.status, 'pending')));
  }
  return false;
}

/**
 * Checkout is open with a key set. In production a sandbox key, or sandbox
 * mode, would hand out real passes for test payments, so it stays shut there
 * unless ALLOW_SANDBOX_CHECKOUT is "true" (a staging deploy for testing).
 */
function checkoutReady(env: AppContext['Bindings']) {
  if (!midtransConfigured(env)) return false;
  if (env.APP_ENV !== 'production') return true;
  const sandbox = env.MIDTRANS_IS_PRODUCTION !== 'true' || env.MIDTRANS_SERVER_KEY!.startsWith('SB-');
  return !sandbox || env.ALLOW_SANDBOX_CHECKOUT === 'true';
}

// ─── Midtrans HTTP notification (no session: Midtrans calls this) ────────
// Registered before the owner routes below on purpose: `owner.use('*')`
// guards every path after it, and Midtrans sends no session cookie.
app.post('/midtrans/notify', async (c) => {
  const payload = (await c.req.json().catch(() => null)) as Record<string, string> | null;
  if (!payload || !(await verifyNotification(c.env, payload))) {
    return c.json({ error: 'bad_signature' }, 401);
  }
  const [payment] = await c.var.db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.id, payload.order_id!))
    .limit(1);
  // Unknown orders get a 200 so Midtrans stops retrying them.
  if (!payment) return c.json({ ok: true });
  // Never trust the body's status: read it back from Midtrans.
  const status = await getStatus(c.env, payment.id);
  if (Number(status.gross_amount ?? 0) !== payment.amount) {
    return c.json({ error: 'amount_mismatch' }, 400);
  }
  await apply(c.var.db, status);
  return c.json({ ok: true });
});

// ─── Owner routes ─────────────────────────────────────────────────────────
const owner = new Hono<AppContext>();
owner.use('*', requireUser, requireWorkspace);

owner.get('/', async (c) => {
  const [ws] = await c.var.db
    .select()
    .from(schema.workspaces)
    .where(eq(schema.workspaces.id, c.var.workspaceId))
    .limit(1);
  const recent = await c.var.db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.workspaceId, c.var.workspaceId))
    .orderBy(desc(schema.payments.createdAt))
    .limit(10);
  return c.json({
    checkoutOpen: checkoutReady(c.env),
    sandbox: c.env.MIDTRANS_IS_PRODUCTION !== 'true',
    devSettle: c.env.APP_ENV === 'development',
    plan: ws ? effectivePlan(ws.plan, ws.planUntil) : 'gratis',
    planUntil: ws?.planUntil ?? null,
    payments: recent.map((p) => ({
      id: p.id,
      plan: p.plan,
      amount: p.amount,
      status: p.status,
      method: p.method,
      createdAt: p.createdAt,
      paidAt: p.paidAt,
    })),
  });
});

owner.post('/checkout', body(checkoutInput), async (c) => {
  const plan = PLANS[c.req.valid('json').plan as PaidPlanId];
  const orderId = `SRT-${createId().slice(0, 16).toUpperCase()}`;
  const finishUrl = new URL('/app/langganan', c.env.BETTER_AUTH_URL);
  finishUrl.searchParams.set('order', orderId);

  if (!midtransConfigured(c.env)) {
    // No keys yet: in local development, record the order so the flow can be
    // walked end to end with the dev settle button. Elsewhere, checkout is shut.
    if (c.env.APP_ENV !== 'development') return c.json({ error: 'checkout_closed' }, 503);
    await c.var.db.insert(schema.payments).values({
      id: orderId,
      workspaceId: c.var.workspaceId,
      plan: plan.id as PaidPlanId,
      amount: plan.priceIdr,
    });
    return c.json({ orderId, redirectUrl: finishUrl.toString(), simulated: true });
  }

  if (!checkoutReady(c.env)) return c.json({ error: 'checkout_closed' }, 503);
  const snap = await createSnap(c.env, {
    orderId,
    amount: plan.priceIdr,
    itemName: `Sorot ${plan.name} - ${PASS_DAYS} hari`,
    email: c.var.user.email,
    finishUrl: finishUrl.toString(),
  });
  await c.var.db.insert(schema.payments).values({
    id: orderId,
    workspaceId: c.var.workspaceId,
    plan: plan.id as PaidPlanId,
    amount: plan.priceIdr,
    redirectUrl: snap.redirect_url,
  });
  return c.json({ orderId, redirectUrl: snap.redirect_url, simulated: false });
});

/** Back from Snap: read the order's status now rather than wait for the notification. */
owner.post('/sync/:orderId', async (c) => {
  const [payment] = await c.var.db
    .select()
    .from(schema.payments)
    .where(
      and(
        eq(schema.payments.id, c.req.param('orderId')),
        eq(schema.payments.workspaceId, c.var.workspaceId),
      ),
    )
    .limit(1);
  if (!payment) return c.json({ error: 'not_found' }, 404);
  if (payment.status === 'pending' && midtransConfigured(c.env)) {
    try {
      const status = await getStatus(c.env, payment.id);
      if (Number(status.gross_amount ?? 0) === payment.amount) await apply(c.var.db, status);
    } catch {
      /* no transaction yet (the buyer has not picked a method) */
    }
  }
  const [fresh] = await c.var.db
    .select({ status: schema.payments.status })
    .from(schema.payments)
    .where(eq(schema.payments.id, payment.id))
    .limit(1);
  return c.json({ status: fresh?.status ?? payment.status });
});

/** Local development only: mark a simulated order paid. */
owner.post('/dev/settle/:orderId', async (c) => {
  if (c.env.APP_ENV !== 'development' || midtransConfigured(c.env)) {
    return c.json({ error: 'not_found' }, 404);
  }
  const [payment] = await c.var.db
    .select({ id: schema.payments.id })
    .from(schema.payments)
    .where(
      and(
        eq(schema.payments.id, c.req.param('orderId')),
        eq(schema.payments.workspaceId, c.var.workspaceId),
      ),
    )
    .limit(1);
  if (!payment) return c.json({ error: 'not_found' }, 404);
  await settle(c.var.db, payment.id, 'simulasi');
  return c.json({ ok: true });
});

app.route('/', owner);

export default app;
