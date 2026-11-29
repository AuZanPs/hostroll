import { Hono } from 'hono';
import { eq, inArray } from 'drizzle-orm';
import {
  accountDeleteInput,
  confirmsDeletion,
  effectivePlan,
  workspaceInput,
  type Workspace,
} from '@hostroll/shared';
import { schema } from '../db';
import { requireUser } from '../lib/session';
import { body } from '../lib/validate';
import type { AppContext } from '../types';

// Mounted at /api, so the guard goes on each route rather than on '*'
// (a '*' here would also cover /api/public and the payment notification).
const app = new Hono<AppContext>();

function toWorkspace(row: typeof schema.workspaces.$inferSelect): Workspace {
  return {
    id: row.id,
    name: row.name,
    plan: row.plan,
    planUntil: row.planUntil,
    effectivePlan: effectivePlan(row.plan, row.planUntil),
  };
}

/** The signed-in owner and their shop (null until onboarding names it). */
app.get('/me', requireUser, async (c) => {
  const [ws] = await c.var.db
    .select()
    .from(schema.workspaces)
    .where(eq(schema.workspaces.ownerId, c.var.user.id))
    .limit(1);
  return c.json({ user: c.var.user, workspace: ws ? toWorkspace(ws) : null });
});

app.post('/workspace', requireUser, body(workspaceInput), async (c) => {
  const { name } = c.req.valid('json');
  const [existing] = await c.var.db
    .select()
    .from(schema.workspaces)
    .where(eq(schema.workspaces.ownerId, c.var.user.id))
    .limit(1);
  if (existing) return c.json({ workspace: toWorkspace(existing) });
  const [created] = await c.var.db
    .insert(schema.workspaces)
    .values({ ownerId: c.var.user.id, name })
    .onConflictDoNothing()
    .returning();
  if (!created) {
    const [row] = await c.var.db
      .select()
      .from(schema.workspaces)
      .where(eq(schema.workspaces.ownerId, c.var.user.id))
      .limit(1);
    return c.json({ workspace: row ? toWorkspace(row) : null });
  }
  return c.json({ workspace: toWorkspace(created) }, 201);
});

app.patch('/workspace', requireUser, body(workspaceInput), async (c) => {
  const { name } = c.req.valid('json');
  const [row] = await c.var.db
    .update(schema.workspaces)
    .set({ name })
    .where(eq(schema.workspaces.ownerId, c.var.user.id))
    .returning();
  if (!row) return c.json({ error: 'no_workspace' }, 409);
  return c.json({ workspace: toWorkspace(row) });
});

/**
 * Delete the owner's account and everything in it: the shop, its hosts,
 * schedule, payslips (their share links stop working) and payment records,
 * and every sign-in session. One D1 batch, so it all goes or nothing does.
 * `confirm` must be the shop name, or the email when no shop was named.
 */
app.delete('/account', requireUser, body(accountDeleteInput), async (c) => {
  const db = c.var.db;
  const user = c.var.user;
  const [ws] = await db
    .select({ id: schema.workspaces.id, name: schema.workspaces.name })
    .from(schema.workspaces)
    .where(eq(schema.workspaces.ownerId, user.id))
    .limit(1);
  if (!confirmsDeletion(c.req.valid('json').confirm, ws?.name ?? null, user.email)) {
    return c.json({ error: 'confirm_mismatch' }, 400);
  }
  const owned = db
    .select({ id: schema.workspaces.id })
    .from(schema.workspaces)
    .where(eq(schema.workspaces.ownerId, user.id));
  await db.batch([
    db.delete(schema.payslips).where(inArray(schema.payslips.workspaceId, owned)),
    db.delete(schema.liveSessions).where(inArray(schema.liveSessions.workspaceId, owned)),
    db.delete(schema.payments).where(inArray(schema.payments.workspaceId, owned)),
    db.delete(schema.hosts).where(inArray(schema.hosts.workspaceId, owned)),
    db.delete(schema.workspaces).where(eq(schema.workspaces.ownerId, user.id)),
    db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id)),
    db.delete(schema.accounts).where(eq(schema.accounts.userId, user.id)),
    db.delete(schema.verifications).where(eq(schema.verifications.identifier, user.email)),
    db.delete(schema.users).where(eq(schema.users.id, user.id)),
  ]);
  // The session row is gone; this only clears the cookies in the browser.
  try {
    const out = await c.var.auth.api.signOut({ headers: c.req.raw.headers, returnHeaders: true });
    for (const cookie of out.headers.getSetCookie()) c.header('Set-Cookie', cookie, { append: true });
  } catch {
    /* the account is already deleted; a stale cookie fails every check */
  }
  return c.json({ ok: true });
});

export default app;
