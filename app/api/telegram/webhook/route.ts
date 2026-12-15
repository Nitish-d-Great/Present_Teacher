import { timingSafeEqual } from "node:crypto";
import { handleTelegramUpdate, type TelegramUpdate } from "@/lib/server/telegramUpdates";

/**
 * Telegram calls this for every message a parent sends to the bot (once the app is online and the
 * webhook is registered with secret_token = TELEGRAM_WEBHOOK_SECRET). Anything without the secret is refused.
 */
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const given = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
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
