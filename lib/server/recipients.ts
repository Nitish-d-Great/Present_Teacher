import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { parentLinks } from "@/db/schema";
import type { PlannedMessage, Recipient } from "@/lib/messaging";

/** Active (not stopped) Telegram links for these students. */
export async function recipientsFor(studentIds: string[]): Promise<Map<string, Recipient[]>> {
  const map = new Map<string, Recipient[]>();
  if (!studentIds.length) return map;
  const rows = await db
    .select()
    .from(parentLinks)
    .where(and(inArray(parentLinks.studentId, studentIds), eq(parentLinks.active, true), eq(parentLinks.channel, "telegram")));
  for (const r of rows) {
    map.set(r.studentId, [...(map.get(r.studentId) ?? []), { channel: "telegram", chatId: r.chatId, label: r.name }]);
  }
  return map;
}

/** Rows for the messages table; they start as "queued" and the delivery step sends them. */
export function messageRows(centreId: string, language: string, planned: PlannedMessage[], createdAt?: Date) {
  return planned.map((m) => ({
    ...(createdAt ? { createdAt } : {}),
    centreId,
    studentId: m.studentId,
    template: m.template,
    language,
    channel: m.recipient.channel,
    toChatId: m.recipient.chatId,
    toLabel: m.recipient.label,
    body: m.body,
  }));
}
