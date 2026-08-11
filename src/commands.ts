import { ApiError, getBalance, getExpenses, getMembers, getSummary } from "./apiClient";
import { escapeHtml } from "./telegram";
import type { CommandContext } from "./types";

const HELP_TEXT = `<b>Jib-be-Jib bot</b>
/balance — who owes what
/expenses — recent expenses
/members — trip members
/summary — totals + settlement plan
/help — this message`;

type Handler = (ctx: CommandContext) => Promise<string>;

const handlers: Record<string, Handler> = {
  help: async () => HELP_TEXT,
  start: async () => HELP_TEXT,

  balance: async (ctx) => {
    const balances = await getBalance(ctx.env, ctx.chat.id);
    if (balances.length === 0) return "No balances to show yet.";

    const lines = balances.map((b) => {
      const name = escapeHtml(b.memberName);
      const amount = formatAmount(b.amount);
      const verb = b.amount >= 0 ? "is owed" : "owes";
      return `• ${name} ${verb} ${amount}`;
    });
    return `<b>Balances</b>\n${lines.join("\n")}`;
  },

  expenses: async (ctx) => {
    const expenses = await getExpenses(ctx.env, ctx.chat.id);
    if (expenses.length === 0) return "No expenses recorded yet.";

    const lines = expenses
      .slice(0, 15)
      .map((e) => `• ${escapeHtml(e.description)} — ${formatAmount(e.amount)} (${escapeHtml(e.paidBy)}, ${e.date})`);
    const suffix = expenses.length > 15 ? `\n…and ${expenses.length - 15} more` : "";
    return `<b>Recent expenses</b>\n${lines.join("\n")}${suffix}`;
  },

  members: async (ctx) => {
    const members = await getMembers(ctx.env, ctx.chat.id);
    if (members.length === 0) return "No members on this trip yet.";
    const lines = members.map((m) => `• ${escapeHtml(m.name)}`);
    return `<b>Members</b>\n${lines.join("\n")}`;
  },

  summary: async (ctx) => {
    const summary = await getSummary(ctx.env, ctx.chat.id);
    const settlementLines =
      summary.settlements.length > 0
        ? summary.settlements
            .map((s) => `• ${escapeHtml(s.from)} → ${escapeHtml(s.to)}: ${formatAmount(s.amount)}`)
            .join("\n")
        : "Everyone is settled up.";

    return [
      `<b>${escapeHtml(summary.tripName)}</b>`,
      `Total expenses: ${formatAmount(summary.totalExpenses)}`,
      `Members: ${summary.memberCount}`,
      "",
      "<b>Suggested settlements</b>",
      settlementLines,
    ].join("\n");
  },
};

/** Routes a parsed command to its handler and returns the reply text. */
export async function handleCommand(ctx: CommandContext): Promise<string> {
  const handler = handlers[ctx.command.name];
  if (!handler) {
    return `Unknown command /${escapeHtml(ctx.command.name)}. Try /help.`;
  }

  try {
    return await handler(ctx);
  } catch (err) {
    if (err instanceof ApiError) {
      return errorReply(err);
    }
    console.error("Unhandled command error:", err);
    return "Something went wrong handling that command. Please try again shortly.";
  }
}

function errorReply(err: ApiError): string {
  if (err.status === 404) {
    return "This chat isn't linked to a jib-be-jib trip yet.";
  }
  if (err.status === 401 || err.status === 403) {
    return "The bot isn't authorized to reach jib-be-jib-api right now.";
  }
  return "jib-be-jib-api is unavailable right now. Please try again shortly.";
}

function formatAmount(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}$${Math.abs(amount).toFixed(2)}`;
}
