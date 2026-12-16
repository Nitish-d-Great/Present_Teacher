import { cronSecret, secretMatches } from "@/lib/server/secrets";
import { runNotArrived } from "@/lib/server/attendance";
import { deliverQueued } from "@/lib/server/delivery";
import { telegramConfigured } from "@/lib/server/telegram";
import { ensureWebhook } from "@/lib/server/telegramWebhook";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The every-minute job when the app is hosted (Netlify calls it from netlify/functions/cron.mts):
 * sends due "Not arrived" alerts, retries queued messages, and keeps the Telegram webhook registered.
 * On a local machine the polling loop in telegramPolling.ts does the same work instead.
 */
export async function POST(req: Request) {
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!secretMatches(given, cronSecret())) return new Response("Forbidden", { status: 403 });

  const result: Record<string, unknown> = {};
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try {
      result[name] = await fn();
    } catch (e) {
      console.error(`[cron] ${name} failed:`, e);
      result[name] = { error: e instanceof Error ? e.message : String(e) };
    }
  };

  // Telegram only accepts https webhooks, so this step is skipped on a local http server.
  const siteUrl = process.env.URL ?? new URL(req.url).origin;
  if (telegramConfigured() && siteUrl.startsWith("https://")) {
    await step("webhook", () => ensureWebhook(siteUrl));
  }
  await step("notArrived", () => runNotArrived());
  await step("delivery", () => deliverQueued());
  return Response.json(result);
}
