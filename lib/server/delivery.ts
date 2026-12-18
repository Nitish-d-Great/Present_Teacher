import "server-only";
import { and, asc, eq, lt, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { messages, parentLinks, students } from "@/db/schema";
import { CLOSE_NOTICE_DELAY_MS, HELD_TEMPLATES } from "@/lib/attendance";
import { sendTelegram, telegramConfigured, TelegramError } from "./telegram";

const MAX_ATTEMPTS = 3;

/**
 * Sends queued Telegram messages. Safe to call from several places at once: each message is
 * "claimed" by bumping its attempt counter with a conditional update, so it's only sent once.
 * Failures are retried on later runs, up to MAX_ATTEMPTS.
 */
export async function deliverQueued(opts: { centreId?: string; limit?: number } = {}): Promise<{ sent: number; failed: number }> {
  if (!telegramConfigured()) return { sent: 0, failed: 0 };
  const queued = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.channel, "telegram"),
        eq(messages.status, "queued"),
        lt(messages.attempts, MAX_ATTEMPTS),
        // "Class ended/cancelled" wait a couple of minutes, in case the class is reopened (then they're deleted).
        or(
          notInArray(messages.template, [...HELD_TEMPLATES]),
          lt(messages.createdAt, new Date(Date.now() - CLOSE_NOTICE_DELAY_MS)),
        ),
        ...(opts.centreId ? [eq(messages.centreId, opts.centreId)] : []),
      ),
    )
    .orderBy(asc(messages.createdAt))
    .limit(opts.limit ?? 100);

  let sent = 0;
  let failed = 0;
  await Promise.all(
    queued.map(async (m) => {
      const claimed = await db
        .update(messages)
        .set({ attempts: m.attempts + 1 })
        .where(and(eq(messages.id, m.id), eq(messages.status, "queued"), eq(messages.attempts, m.attempts)))
        .returning({ id: messages.id });
      if (!claimed.length || !m.toChatId) return;

      try {
        const id = await sendTelegram(m.toChatId, m.body);
        await db.update(messages).set({ status: "sent", providerMessageId: id, error: null }).where(eq(messages.id, m.id));
        sent++;
      } catch (e) {
        const err = e instanceof Error ? e.message : String(e);
        // 403 = the parent blocked the bot or deleted the chat: stop trying and treat it like /stop.
        const blocked = e instanceof TelegramError && e.code === 403;
        const final = blocked || m.attempts + 1 >= MAX_ATTEMPTS;
        await db.update(messages).set({ status: final ? "failed" : "queued", error: err }).where(eq(messages.id, m.id));
        if (blocked) await deactivateChat(m.toChatId);
        if (final) failed++;
      }
    }),
  );
  return { sent, failed };
}

/** Turns off every link for a Telegram chat; students left with no connected parent become "opted out". */
export async function deactivateChat(chatId: string): Promise<string[]> {
  const affected = await db
    .update(parentLinks)
    .set({ active: false })
    .where(and(eq(parentLinks.chatId, chatId), eq(parentLinks.active, true)))
    .returning({ studentId: parentLinks.studentId });
  for (const { studentId } of affected) {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(parentLinks)
      .where(and(eq(parentLinks.studentId, studentId), eq(parentLinks.active, true)));
    if (!row?.n) await db.update(students).set({ optInStatus: "opted_out" }).where(eq(students.id, studentId));
  }
  return affected.map((a) => a.studentId);
}
