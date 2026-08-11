#!/usr/bin/env node
// Removes the currently registered webhook. Handy before local dev/testing.
//
// Usage: TELEGRAM_BOT_TOKEN=... node scripts/delete-webhook.mjs

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("Missing required env var: TELEGRAM_BOT_TOKEN");
  process.exit(1);
}

const res = await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`, {
  method: "POST",
});
const data = await res.json();
console.log(JSON.stringify(data, null, 2));
process.exit(data.ok ? 0 : 1);
