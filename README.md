# jib-be-jib-telegram

Telegram bot gateway for jib-be-jib. Receives Telegram webhook updates,
routes slash commands, calls **jib-be-jib-api** for data, and formats the
reply. No business logic and no D1 access here — that all stays in
jib-be-jib-api.

```
Telegram → jib-be-jib-telegram (this Worker) → jib-be-jib-api → D1
```

## Layout

```
src/
  index.ts      Worker entrypoint: routes + webhook endpoint
  telegram.ts   webhook secret verification, update parsing, sendMessage
  commands.ts   command router + reply formatting
  apiClient.ts  authenticated fetch wrapper around jib-be-jib-api
  types.ts      Env bindings + minimal Telegram types
scripts/
  set-webhook.mjs      registers the webhook URL + secret with Telegram
  delete-webhook.mjs   unregisters it (useful for local dev)
```

## Commands

`/balance` `/expenses` `/members` `/summary` `/help`

## Setup

1. Install deps:
   ```
   npm install
   ```

2. Create the bot with [@BotFather](https://t.me/BotFather) and grab the
   token.

3. Set secrets (do this per environment, never put these in wrangler.toml):
   ```
   wrangler secret put TELEGRAM_BOT_TOKEN
   wrangler secret put TELEGRAM_WEBHOOK_SECRET   # any long random string you generate
   wrangler secret put API_SECRET                # must match what jib-be-jib-api expects
   ```

4. Set `API_URL` in `wrangler.toml` to your deployed jib-be-jib-api URL.

5. Deploy:
   ```
   npm run deploy
   ```

6. Register the webhook (run once, after deploying):
   ```
   TELEGRAM_BOT_TOKEN=<token> \
   TELEGRAM_WEBHOOK_SECRET=<same value as the secret> \
   WEBHOOK_URL=https://jib-be-jib-telegram.<your-subdomain>.workers.dev/telegram/webhook \
   npm run set-webhook
   ```

## Security model

- **Inbound (Telegram → this Worker):** Telegram's `setWebhook` accepts a
  `secret_token`, which it then sends back on every update in the
  `X-Telegram-Bot-Api-Secret-Token` header. `verifyWebhookSecret` checks
  that header with a constant-time comparison before the body is even
  parsed. Requests without a matching header get a 401 and are never
  processed.
- **Outbound (this Worker → jib-be-jib-api):** every API call sends
  `Authorization: Bearer <API_SECRET>`. **jib-be-jib-api must be updated to
  require and check this header on the `/telegram/*` routes** — this Worker
  only sends it, it can't enforce anything on the other side.
- **Secrets:** bot token, webhook secret, and API secret are all Worker
  secrets (`wrangler secret put`), never vars/env in source control.
  `sendMessage` deliberately avoids ever echoing Telegram's raw error body
  back to the user or into a thrown error, since that body can include the
  request URL, which embeds the bot token.
- Webhook handling acks Telegram with `200 OK` immediately and does the
  actual API call + reply in the background via `ctx.waitUntil`, so a slow
  or failing jib-be-jib-api call can't cause Telegram to retry-storm the
  webhook.

## API contract assumption

`apiClient.ts` assumes jib-be-jib-api exposes:

```
GET /telegram/:chatId/balance
GET /telegram/:chatId/expenses
GET /telegram/:chatId/members
GET /telegram/:chatId/summary
```

...each resolving the Telegram chat id to a trip via a link table you
maintain on the API side (e.g. populate it with a future `/link <trip-code>`
command). If jib-be-jib-api's actual routes differ, only `apiClient.ts`
needs to change — nothing in `commands.ts` or `index.ts` depends on the
exact URLs.

## Local development

```
cp .dev.vars.example .dev.vars   # fill in real values, this file is gitignored
npm run dev
```

Webhooks need a public HTTPS URL, so local testing typically means either
tunneling `wrangler dev` (e.g. with `cloudflared` or `ngrok`) and pointing
`set-webhook` at that URL, or writing small unit tests around
`commands.ts`/`telegram.ts` directly.
