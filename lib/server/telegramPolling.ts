import "server-only";
import { tg } from "./telegram";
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
  // Polling and a webhook can't both be active; while developing locally we use polling.
  await tg("deleteWebhook", { drop_pending_updates: false }).catch((e) => console.error("[telegram] deleteWebhook:", e.message));
  console.log("[telegram] listening for parent messages (polling)");
  let offset = 0;
  for (;;) {
    try {
      const updates = await tg<TelegramUpdate[]>("getUpdates", { offset, timeout: 20, allowed_updates: ["message"] }, 30_000);
      for (const u of updates) {
        offset = u.update_id + 1;
        await handleTelegramUpdate(u).catch((e) => console.error("[telegram] update failed:", e));
      }
      await runNotArrived().catch((e) => console.error("[telegram] not-arrived check failed:", e));
      await deliverQueued().catch((e) => console.error("[telegram] delivery failed:", e));
    } catch (e) {
      console.error("[telegram] polling error, retrying in 5s:", e instanceof Error ? e.message : e);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
