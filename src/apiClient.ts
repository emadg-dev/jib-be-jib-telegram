import type { Env } from "./types";

/**
 * Thin client for jib-be-jib-api. This Worker holds no business logic and
 * no direct D1 access — every command handler ends up calling one of these
 * functions, which just does an authenticated fetch and returns typed JSON.
 *
 * ASSUMPTION: jib-be-jib-api exposes a route namespace keyed by Telegram
 * chat id, e.g. `/telegram/:chatId/balance`, and resolves that chat id to a
 * trip/group internally (via a link table you'd maintain on the API side,
 * populated e.g. by a `/link <trip-code>` command). Adjust `endpointFor`
 * below to match your actual API routes if they differ.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface BalanceEntry {
  memberName: string;
  amount: number; // positive = owed to them, negative = they owe
}

export interface ExpenseEntry {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  date: string;
}

export interface MemberEntry {
  id: string;
  name: string;
}

export interface SummaryData {
  tripName: string;
  totalExpenses: number;
  memberCount: number;
  settlements: { from: string; to: string; amount: number }[];
}

async function callApi<T>(env: Env, path: string, chatId: number): Promise<T> {
  const url = `${env.API_URL}${path}`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      // Shared-secret auth for service-to-service calls. jib-be-jib-api
      // must reject any request to internal routes that doesn't present
      // this exact header/value.
      Authorization: `Bearer ${env.API_SECRET}`,
      "X-Telegram-Chat-Id": String(chatId),
      Accept: "application/json",
    },
  });

  if (res.status === 401 || res.status === 403) {
    throw new ApiError("Not authorized to call jib-be-jib-api.", res.status);
  }
  if (res.status === 404) {
    throw new ApiError("This chat isn't linked to a trip yet.", 404);
  }
  if (!res.ok) {
    throw new ApiError(`jib-be-jib-api returned ${res.status}.`, res.status);
  }

  return (await res.json()) as T;
}

export function getBalance(env: Env, chatId: number) {
  return callApi<BalanceEntry[]>(env, `/telegram/${chatId}/balance`, chatId);
}

export function getExpenses(env: Env, chatId: number) {
  return callApi<ExpenseEntry[]>(env, `/telegram/${chatId}/expenses`, chatId);
}

export function getMembers(env: Env, chatId: number) {
  return callApi<MemberEntry[]>(env, `/telegram/${chatId}/members`, chatId);
}

export function getSummary(env: Env, chatId: number) {
  return callApi<SummaryData>(env, `/telegram/${chatId}/summary`, chatId);
}
