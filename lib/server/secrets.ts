import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Secrets for machine-to-machine calls (the every-minute job, Telegram's webhook calls).
 * Each can be set on its own; otherwise it's derived from AUTH_SECRET so hosting needs fewer settings.
 */
function derived(envName: string, purpose: string): string | null {
  const own = process.env[envName];
  if (own) return own;
  const base = process.env.AUTH_SECRET;
  if (!base) return null;
  // Hex only: Telegram allows just A-Z a-z 0-9 _ - in webhook secrets.
  return createHmac("sha256", base).update(purpose).digest("hex");
}

export const cronSecret = () => derived("CRON_SECRET", "present-teacher:cron");
export const telegramWebhookSecret = () => derived("TELEGRAM_WEBHOOK_SECRET", "present-teacher:telegram-webhook");

/** Constant-time comparison; false if the secret isn't configured. */
export function secretMatches(given: string | null | undefined, secret: string | null): boolean {
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
