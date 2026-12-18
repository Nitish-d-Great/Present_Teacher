import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { batches, batchStudents, centres, holidays, messages, students } from "@/db/schema";
import { planParentMessages, type PlannedMessage } from "@/lib/messaging";
import { renderMessage } from "@/lib/templates";
import { dayOfWeekOf, formatShortDate, todayIST } from "@/lib/time";
import type { HolidayInput } from "@/lib/types";
import { UserError } from "./accounts";
import { toBatch, toCentre, toStudent } from "./data";
import { messageRows, recipientsFor } from "./recipients";

const MAX_DAYS_AHEAD = 366;

/** Keeps one message per parent chat: a parent with two children in the closed batches hears once. */
function onePerChat(planned: PlannedMessage[]): PlannedMessage[] {
  const seen = new Set<string>();
  return planned.filter((p) => !seen.has(p.recipient.chatId) && seen.add(p.recipient.chatId));
}

const parents = (n: number) => (n === 1 ? "1 parent" : `${n} parents`);

/** Marks a day off for one batch or the whole centre, and (optionally) tells the parents of students who'd have had class. */
export async function addHoliday(centreId: string, userId: string, input: HolidayInput): Promise<string> {
  const today = todayIST();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date))) throw new UserError("Choose a date");
  if (input.date < today) throw new UserError("Choose today or a later date");
  if (Date.parse(input.date) - Date.parse(today) > MAX_DAYS_AHEAD * 86_400_000) throw new UserError("Choose a date within the next year");
  const reason = input.reason.trim().replace(/\s+/g, " ").slice(0, 40) || null;

  const [[centreRow], batchRows, existing] = await Promise.all([
    db.select().from(centres).where(eq(centres.id, centreId)),
    db.select().from(batches).where(and(eq(batches.centreId, centreId), eq(batches.archived, false))),
    db.select().from(holidays).where(and(eq(holidays.centreId, centreId), eq(holidays.date, input.date))),
  ]);
  if (!centreRow) throw new UserError("Centre not found");
  const all = batchRows.map(toBatch);
  const chosen = input.batchId ? all.filter((b) => b.id === input.batchId) : all;
  if (input.batchId && !chosen.length) throw new UserError("Batch not found");

  const when = formatShortDate(input.date);
  if (existing.some((h) => h.batchId === null)) throw new UserError(`${when} is already a holiday for the whole centre`);
  if (input.batchId && existing.some((h) => h.batchId === input.batchId)) throw new UserError(`${when} is already a holiday for this batch`);

  const dow = dayOfWeekOf(input.date);
  const affected = chosen.filter((b) => b.days.includes(dow));
  if (!affected.length) {
    throw new UserError(input.batchId ? `This batch has no class on ${when}` : `No batch has class on ${when}`);
  }

  const createdAt = new Date();
  await db.insert(holidays).values({ centreId, date: input.date, batchId: input.batchId, reason, createdBy: userId, createdAt });
  const label = input.batchId ? "Holiday added for this batch" : "Holiday added for the whole centre";
  if (!input.notifyParents) return `${label}. Parents weren't told`;

  const centre = toCentre(centreRow);
  const rows = await db
    .select({ s: students, batchId: batchStudents.batchId })
    .from(batchStudents)
    .innerJoin(students, eq(students.id, batchStudents.studentId))
    .where(and(inArray(batchStudents.batchId, affected.map((b) => b.id)), eq(students.archived, false)));
  const recipients = await recipientsFor([...new Set(rows.map((r) => r.s.id))]);
  const subject = input.batchId ? affected[0].subject : undefined;
  const planned = onePerChat(
    rows.flatMap((r) => planParentMessages(centre, "holiday", toStudent(r.s), { date: when, reason: reason ?? undefined, subject }, recipients.get(r.s.id) ?? [])),
  );
  if (!planned.length) return `${label}. No connected parents to tell`;
  // Stamped with the holiday's created time, so removing it can find exactly these messages.
  await db.insert(messages).values(messageRows(centreId, centre.language, planned, createdAt));
  return `${label}. ${parents(planned.length)} will be told in 2 minutes. Remove it before then if it was a mistake`;
}

/** Removes an upcoming holiday. Messages not sent yet are deleted; parents already told get a "please ignore". */
export async function removeHoliday(centreId: string, holidayId: string): Promise<string> {
  const [h] = await db.select().from(holidays).where(and(eq(holidays.id, holidayId), eq(holidays.centreId, centreId)));
  if (!h) throw new UserError("Holiday not found");
  if (h.date < todayIST()) throw new UserError("Past holidays can't be removed");

  const sameAdd = and(eq(messages.centreId, centreId), eq(messages.template, "holiday"), eq(messages.createdAt, h.createdAt));
  // attempts > 0 means a send may be under way, so treat those as sent.
  await db.delete(messages).where(and(sameAdd, eq(messages.status, "queued"), eq(messages.attempts, 0)));
  const told = await db.select().from(messages).where(and(sameAdd, inArray(messages.status, ["queued", "sent", "delivered", "read"])));
  await db.delete(holidays).where(eq(holidays.id, h.id));
  if (!told.length) return "Holiday removed. Parents weren't told about it";

  const [[centreRow], [batchRow]] = await Promise.all([
    db.select().from(centres).where(eq(centres.id, centreId)),
    h.batchId ? db.select().from(batches).where(eq(batches.id, h.batchId)) : Promise.resolve([]),
  ]);
  const centre = toCentre(centreRow);
  const body = renderMessage("holiday_undone", centre.language, { centre: centre.name, date: formatShortDate(h.date), subject: batchRow?.subject });
  const seen = new Set<string>();
  const fixes = told.filter((m) => m.toChatId && !seen.has(m.toChatId) && seen.add(m.toChatId));
  await db.insert(messages).values(
    fixes.map((m) => ({
      centreId,
      studentId: m.studentId,
      template: "holiday_undone",
      language: centre.language,
      channel: m.channel,
      toChatId: m.toChatId,
      toLabel: m.toLabel,
      body,
    })),
  );
  return `Holiday removed. ${fixes.length === 1 ? "1 parent who was" : `${fixes.length} parents who were`} already told will get a "please ignore" message`;
}
