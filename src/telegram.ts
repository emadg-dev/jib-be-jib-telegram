import type { Env, ParsedCommand, TelegramUpdate } from "./types";

const TELEGRAM_API_BASE = "https://api.telegram.org";

/**
 * Verifies that an inbound webhook request really came from Telegram.
 *
 * Telegram supports a `secret_token` set when calling setWebhook; on every
 * update it echoes that value back in the `X-Telegram-Bot-Api-Secret-Token`
 * header. Comparing it here means an attacker who discovers the webhook URL
 * (which is not itself secret) still can't inject fake updates.
 *
 * Uses a constant-time comparison to avoid leaking the secret via timing.
 */
export function verifyWebhookSecret(request: Request, env: Env): boolean {
  const provided = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (!provided) return false;
  return timingSafeEqual(provided, env.TELEGRAM_WEBHOOK_SECRET);
}

function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  }
  return diff === 0;
}

/** Parses and validates the raw JSON body of a webhook request. */
export async function parseUpdate(request: Request): Promise<TelegramUpdate | null> {
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || !("update_id" in body)) return null;
    return body as TelegramUpdate;
  } catch {
    return null;
  }
}

/**
 * Extracts a slash command from message text, e.g. "/balance@jibbot foo bar"
 * -> { name: "balance", args: "foo bar" }. Returns null if the text isn't a
 * command.
 */
export function parseCommand(text: string | undefined): ParsedCommand | null {
  if (!text || !text.startsWith("/")) return null;
  const [rawCommand, ...rest] = text.trim().split(/\s+/);
  const name = (rawCommand ?? "").slice(1).split("@")[0]?.toLowerCase() ?? "";
  if (!name) return null;
  return { name, args: rest.join(" ").trim() };
}

/** Sends a text message to a chat via the Telegram Bot API. */
export async function sendMessage(
  env: Env,
  chatId: number,
  text: string,
  options: { replyToMessageId?: number } = {}
): Promise<void> {
  const url = `${TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      reply_to_message_id: options.replyToMessageId,
      allow_sending_without_reply: true,
    }),
  });

  if (!res.ok) {
    // Never throw the raw response body upstream (it can echo back the URL,
    // which embeds the bot token). Log a sanitized summary instead.
    console.error(`Telegram sendMessage failed: ${res.status} ${res.statusText}`);
  }
}

/** Escapes user-controlled text for safe inclusion in an HTML-mode message. */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
