import "server-only";
import { BOT_UPDATES, tg, TelegramError } from "./telegram";
import { getWebhookInfo } from "./telegramWebhook";
import { handleTelegramUpdate, type TelegramUpdate } from "./telegramUpdates";
import { deliverQueued } from "./delivery";
import { runNotArrived } from "./attendance";

const g = globalThis as unknown as { __telegramPolling?: boolean };

/**
 * Local-development stand-in for the webhook and the scheduled job: asks Telegram for new parent
 * messages (long polling), and on every round also sends Not arrived alerts and retries failed messages.
 * Runs once per server process.
 */
export function startTelegramPolling(): void {
  if (g.__telegramPolling) return;
  g.__telegramPolling = true;
  void loop();
}

async function loop() {
  // Polling and a webhook can't both be active. If the hosted app has registered its webhook, leave it
  // alone: the hosted app handles parents and alerts, and this machine just serves the screens.
  // (To test bot changes locally while the app is hosted, use a separate test bot token.)
  try {
    const info = await getWebhookInfo();
    if (info.url) {
      console.log(`[telegram] the hosted app is handling the bot (${new URL(info.url).host}); not polling here`);
      return;
    }
  } catch (e) {
    console.error("[telegram] getWebhookInfo:", e instanceof Error ? e.message : e);
  }
  console.log("[telegram] listening for parent messages (polling)");
  let offset = 0;
  for (;;) {
    try {
      const updates = await tg<TelegramUpdate[]>("getUpdates", { offset, timeout: 20, allowed_updates: BOT_UPDATES }, 30_000);
      for (const u of updates) {
        offset = u.update_id + 1;
        await handleTelegramUpdate(u).catch((e) => console.error("[telegram] update failed:", e));
      }
      await runNotArrived().catch((e) => console.error("[telegram] not-arrived check failed:", e));
      await deliverQueued().catch((e) => console.error("[telegram] delivery failed:", e));
    } catch (e) {
      // 409: the hosted app registered its webhook while this was running, so it now handles the bot.
      if (e instanceof TelegramError && e.code === 409) {
        console.log("[telegram] the hosted app has taken over the bot; stopped polling here");
        return;
      }
      console.error("[telegram] polling error, retrying in 5s:", e instanceof Error ? e.message : e);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
