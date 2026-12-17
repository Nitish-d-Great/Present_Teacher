import "server-only";
import { BOT_UPDATES, tg } from "./telegram";
import { telegramWebhookSecret } from "./secrets";

type WebhookInfo = { url: string; pending_update_count: number; last_error_message?: string; allowed_updates?: string[] };

export const getWebhookInfo = () => tg<WebhookInfo>("getWebhookInfo");

/**
 * Makes sure Telegram sends parent messages to this site's webhook. Called by the every-minute job,
 * so the first run after hosting registers it and it fixes itself if anything changes it.
 */
export async function ensureWebhook(siteUrl: string): Promise<"ok" | "registered"> {
  const secret = telegramWebhookSecret();
  if (!secret) throw new Error("AUTH_SECRET is not set");
  const url = `${siteUrl.replace(/\/$/, "")}/api/telegram/webhook`;
  const info = await getWebhookInfo();
  // Re-register if the address changed, or if it was registered before the bot listened for button taps.
  if (info.url === url && BOT_UPDATES.every((u) => info.allowed_updates?.includes(u))) return "ok";
  await tg("setWebhook", { url, secret_token: secret, allowed_updates: BOT_UPDATES, drop_pending_updates: false });
  return "registered";
}
