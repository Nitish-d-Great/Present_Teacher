import "server-only";

/** Thin client for the Telegram Bot API. */

export class TelegramError extends Error {
  constructor(
    message: string,
    public code: number,
  ) {
    super(message);
  }
}

export function telegramConfigured(): boolean {
  return !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_BOT_USERNAME;
}

export async function tg<T>(method: string, body: Record<string, unknown> = {}, timeoutMs = 15_000): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new TelegramError("TELEGRAM_BOT_TOKEN is not set", 0);
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = (await res.json()) as { ok: boolean; result: T; description?: string; error_code?: number };
  if (!json.ok) throw new TelegramError(json.description ?? `Telegram ${method} failed`, json.error_code ?? res.status);
  return json.result;
}

export async function sendTelegram(chatId: string, text: string): Promise<string> {
  const msg = await tg<{ message_id: number }>("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true } });
  return String(msg.message_id);
}

/** The link a parent taps to connect: opens the bot and sends /start <code>. */
export function parentLinkUrl(code: string): string {
  return `https://t.me/${process.env.TELEGRAM_BOT_USERNAME}?start=${code}`;
}
