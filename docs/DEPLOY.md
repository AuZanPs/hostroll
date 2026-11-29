# Deploy to Cloudflare

One Worker serves both the API and the web build.

1. Create the database and paste its id into `apps/api/wrangler.toml` under `[[env.production.d1_databases]]`:

   ```bash
   pnpm -F @sorot/api exec wrangler d1 create sorot
   ```

2. Set the secrets:

   ```bash
   cd apps/api
   pnpm exec wrangler secret put BETTER_AUTH_SECRET --env production   # 32+ random characters
   pnpm exec wrangler secret put MIDTRANS_SERVER_KEY --env production  # sandbox key first
   ```

3. Set the production origin in `[env.production.vars]` (`BETTER_AUTH_URL`, `CORS_ORIGINS`) to the real domain.

4. Apply migrations and deploy:

   ```bash
   pnpm -F @sorot/api db:migrate:prod
   pnpm deploy
   ```

5. In the Midtrans dashboard (Settings, Payment, Notification URL) set
   `https://<your-domain>/api/billing/midtrans/notify`, and the finish redirect to `https://<your-domain>/app/langganan`.

6. Test a sandbox payment end to end, then switch `MIDTRANS_IS_PRODUCTION` to `"true"` and replace the secret with the production server key once Midtrans approves the merchant account.

`APP_ENV` must stay `"production"` in production: the simulated checkout and the test settle button only exist when it is `"development"` and no Midtrans key is set.
