import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import type { Payslip } from '@sorot/shared';
import { schema } from '../db';
import type { AppContext } from '../types';

const app = new Hono<AppContext>();

/** A host's payslip by its share token. No account, no shop data beyond the slip. */
app.get('/payslip/:token', async (c) => {
  const token = c.req.param('token');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return c.json({ error: 'not_found' }, 404);
  const [row] = await c.var.db
    .select({ slip: schema.payslips, shopName: schema.workspaces.name })
    .from(schema.payslips)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.payslips.workspaceId))
    .where(eq(schema.payslips.token, token))
    .limit(1);
  if (!row) return c.json({ error: 'not_found' }, 404);
  const payslip: Payslip = {
    id: row.slip.id,
    token: row.slip.token,
    shopName: row.shopName,
    hostName: row.slip.hostName,
    month: row.slip.month,
    breakdown: row.slip.breakdown,
    scheme: row.slip.scheme,
    issuedAt: row.slip.issuedAt,
  };
  c.header('Cache-Control', 'private, no-store');
  c.header('X-Robots-Tag', 'noindex');
  return c.json({ payslip });
});

export default app;
