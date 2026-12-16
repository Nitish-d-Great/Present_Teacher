import { handleTelegramUpdate, type TelegramUpdate } from "@/lib/server/telegramUpdates";
import { secretMatches, telegramWebhookSecret } from "@/lib/server/secrets";

/**
 * Telegram calls this for every message a parent sends to the bot, once the app is hosted
 * (the every-minute job registers it). Anything without the secret header is refused.
 */
export async function POST(req: Request) {
  if (!secretMatches(req.headers.get("x-telegram-bot-api-secret-token"), telegramWebhookSecret())) {
    return new Response("Forbidden", { status: 403 });
  }
  try {
    await handleTelegramUpdate((await req.json()) as TelegramUpdate);
  } catch (e) {
    // Answer 200 anyway so Telegram doesn't keep retrying a message we can't handle.
    console.error("[telegram] webhook update failed:", e);
  }
  return Response.json({ ok: true });
}
