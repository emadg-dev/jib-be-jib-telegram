export interface Env {
  // Vars (wrangler.toml [vars])
  API_URL: string;

  // Secrets (wrangler secret put)
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  API_SECRET: string;
}

// --- Minimal Telegram types (only the fields this Worker actually uses) ---

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

export interface TelegramMessage {
  message_id: number;
  date: number;
  text?: string;
  chat: TelegramChat;
  from?: TelegramUser;
}

export interface TelegramChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
  title?: string;
}

export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  username?: string;
}

// --- Command handling ---

export interface ParsedCommand {
  /** Command without leading slash or @bot-mention suffix, lowercased. e.g. "balance" */
  name: string;
  /** Raw text after the command, trimmed. */
  args: string;
}

export interface CommandContext {
  env: Env;
  chat: TelegramChat;
  user?: TelegramUser;
  command: ParsedCommand;
}
