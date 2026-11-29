import { zValidator } from '@hono/zod-validator';
import type { ZodType } from 'zod';

/** zod validation with one error shape: `{ error: 'invalid', issues }`. */
export const body = <T extends ZodType>(schema: T) =>
  zValidator('json', schema, (result, c) => {
    if (!result.success) {
      return c.json(
        {
          error: 'invalid',
          issues: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
        400,
      );
    }
  });
