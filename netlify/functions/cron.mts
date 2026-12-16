import { createHmac } from "node:crypto";

/**
 * Netlify scheduled function: every minute, asks the app to send due "Not arrived" alerts,
 * retry queued messages and keep the Telegram webhook registered (see app/api/cron/route.ts).
 * Scheduled functions only run on the published production deploy.
 */
const cron = async () => {
  const site = process.env.URL;
  const secret =
    process.env.CRON_SECRET ||
    (process.env.AUTH_SECRET && createHmac("sha256", process.env.AUTH_SECRET).update("present-teacher:cron").digest("hex"));
  if (!site || !secret) {
    console.error("[cron] URL or AUTH_SECRET is not set");
    return;
  }
  const res = await fetch(`${site}/api/cron`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(25_000),
  });
  const body = await res.text();
  if (!res.ok) console.error(`[cron] ${res.status}: ${body.slice(0, 300)}`);
  else console.log(`[cron] ${body.slice(0, 300)}`);
};

export default cron;

export const config = { schedule: "* * * * *" };
