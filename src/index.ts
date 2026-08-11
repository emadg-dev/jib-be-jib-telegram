import { handleCommand } from "./commands";
import { parseCommand, parseUpdate, sendMessage, verifyWebhookSecret } from "./telegram";
import type { Env } from "./types";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("jib-be-jib-telegram: ok", { status: 200 });
    }

    if (request.method === "POST" && url.pathname === "/telegram/webhook") {
      return handleWebhook(request, env, ctx);
    }

    return new Response("Not found", { status: 404 });
  },
};

async function handleWebhook(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!verifyWebhookSecret(request, env)) {
    // Wrong or missing secret token: reject before touching the body at all.
    return new Response("Unauthorized", { status: 401 });
  }

  const update = await parseUpdate(request);
  if (!update) {
    return new Response("Bad request", { status: 400 });
  }

  const message = update.message;
  const command = parseCommand(message?.text);

  // Always ack Telegram immediately with 200 so it doesn't retry-storm the
  // webhook; do the actual work (which involves an outbound call to
  // jib-be-jib-api) in the background via waitUntil.
  if (message && command) {
    ctx.waitUntil(
      handleCommand({ env, chat: message.chat, user: message.from, command }).then((reply) =>
        sendMessage(env, message.chat.id, reply, { replyToMessageId: message.message_id })
      )
    );
  }

  return new Response("OK", { status: 200 });
}
