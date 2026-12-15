/**
 * Runs once when the server starts. In local development it starts the Telegram listener
 * (online, Telegram will call /api/telegram/webhook instead). Set TELEGRAM_POLLING=off to disable,
 * or TELEGRAM_POLLING=on to force it outside development.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.TELEGRAM_BOT_TOKEN) return;
  const mode = process.env.TELEGRAM_POLLING;
  if (mode === "off") return;
  if (process.env.NODE_ENV !== "development" && mode !== "on") return;
  const { startTelegramPolling } = await import("./lib/server/telegramPolling");
  startTelegramPolling();
}
