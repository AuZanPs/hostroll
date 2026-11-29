import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { effectivePlan, workspaceInput, type Workspace } from '@sorot/shared';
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

export default app;
