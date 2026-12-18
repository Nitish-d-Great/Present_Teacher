import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { messages } from "@/db/schema";
import type { TemplateName } from "@/lib/types";

/**
 * Notices to many parents at once (class ended or cancelled, holiday, time change) are held for a couple of
 * minutes and stamped with the moment the change was made, so the change can be taken back.
 */

/** Keeps one message per parent chat, so a parent with two children in the same notice hears once. */
export function onePerChat<T extends { recipient: { chatId: string } }>(planned: T[]): T[] {
  const seen = new Set<string>();
  return planned.filter((p) => !seen.has(p.recipient.chatId) && seen.add(p.recipient.chatId));
}

export type Retracted = {
  /** Messages that may have reached parents (sent, or a send under way): they need a "please ignore". */
  told: (typeof messages.$inferSelect)[];
};

/**
 * Takes back the notice sent for a change made at `stampedAt`: messages not picked up for sending yet are
 * deleted (those parents never hear about it); the rest are returned so a correction can go to them.
 */
export async function retractNotice(centreId: string, template: TemplateName, stampedAt: Date): Promise<Retracted> {
  const same = and(eq(messages.centreId, centreId), eq(messages.template, template), eq(messages.createdAt, stampedAt));
  // attempts > 0 means a send may be under way, so treat those as sent.
  await db.delete(messages).where(and(same, eq(messages.status, "queued"), eq(messages.attempts, 0)));
  const told = await db.select().from(messages).where(and(same, inArray(messages.status, ["queued", "sent", "delivered", "read"])));
  return { told };
}

/** Queues one correction per parent chat that was told. Returns how many parents get it. */
export async function sendCorrection(
  centreId: string,
  language: string,
  told: Retracted["told"],
  template: TemplateName,
  body: string,
): Promise<number> {
  const seen = new Set<string>();
  const fixes = told.filter((m) => m.toChatId && !seen.has(m.toChatId) && seen.add(m.toChatId));
  if (!fixes.length) return 0;
  await db.insert(messages).values(
    fixes.map((m) => ({ centreId, studentId: m.studentId, template, language, channel: m.channel, toChatId: m.toChatId, toLabel: m.toLabel, body })),
  );
  return fixes.length;
}

/** "1 parent who was" / "3 parents who were" … already told. */
export const alreadyTold = (n: number) =>
  `${n === 1 ? "1 parent who was" : `${n} parents who were`} already told will get a "please ignore" message`;
