import type { MiddlewareHandler } from 'hono';
import { eq } from 'drizzle-orm';
import { schema } from '../db';
import type { AppContext } from '../types';

/** 401 unless signed in; sets `user`. */
export const requireUser: MiddlewareHandler<AppContext> = async (c, next) => {
  const session = await c.var.auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: 'unauthorized' }, 401);
  c.set('user', {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name ?? null,
  });
  await next();
};

/**
 * 409 `no_workspace` until the owner has named their shop (onboarding);
 * sets `workspaceId`. Every shop route runs behind this, and every query
 * filters by that id, so one shop can never read another's rows.
 */
export const requireWorkspace: MiddlewareHandler<AppContext> = async (c, next) => {
  const [ws] = await c.var.db
    .select({ id: schema.workspaces.id })
    .from(schema.workspaces)
    .where(eq(schema.workspaces.ownerId, c.var.user.id))
    .limit(1);
  if (!ws) return c.json({ error: 'no_workspace' }, 409);
  c.set('workspaceId', ws.id);
  await next();
};
