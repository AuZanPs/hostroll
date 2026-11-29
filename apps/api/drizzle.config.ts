import { defineConfig } from 'drizzle-kit';

// Drizzle Kit writes the SQL; `wrangler d1 migrations apply` runs it.
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  strict: true,
});
