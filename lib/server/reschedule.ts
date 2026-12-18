import "server-only";
import { and, eq, or, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { batches, batchStudents, centres, holidays, messages, sessions, students } from "@/db/schema";
import { planParentMessages } from "@/lib/messaging";
import { renderMessage } from "@/lib/templates";
import { dayOfWeekOf, formatHM, formatShortDate, todayIST } from "@/lib/time";
import type { RescheduleInput } from "@/lib/types";
import { UserError } from "./accounts";
import { toBatch, toCentre, toStudent } from "./data";
import { getOrCreateSession } from "./attendance";
import { alreadyTold, onePerChat, retractNotice, sendCorrection } from "./notices";
import { messageRows, recipientsFor } from "./recipients";

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_DAYS_AHEAD = 366;

async function loadBatch(centreId: string, batchId: string) {
  const [[batchRow], [centreRow]] = await Promise.all([
    db.select().from(batches).where(and(eq(batches.id, batchId), eq(batches.centreId, centreId), eq(batches.archived, false))),
    db.select().from(centres).where(eq(centres.id, centreId)),
  ]);
  if (!batchRow || !centreRow) throw new UserError("Batch not found");
  return { batch: toBatch(batchRow), centre: toCentre(centreRow) };
}

/** Moves one day's class of a batch to another time, and (optionally) tells the parents of everyone in it. */
export async function rescheduleClass(centreId: string, input: RescheduleInput): Promise<string> {
  const today = todayIST();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date))) throw new UserError("Choose a date");
  if (input.date < today) throw new UserError("Choose today or a later date");
  if (Date.parse(input.date) - Date.parse(today) > MAX_DAYS_AHEAD * 86_400_000) throw new UserError("Choose a date within the next year");
  if (!HM.test(input.start) || !HM.test(input.end) || input.end <= input.start) throw new UserError("End time must be after start time");

  const { batch, centre } = await loadBatch(centreId, input.batchId);
  const when = formatShortDate(input.date);
  if (!batch.days.includes(dayOfWeekOf(input.date))) throw new UserError(`This batch has no class on ${when}`);
  const [holiday] = await db
    .select({ id: holidays.id })
    .from(holidays)
    .where(and(eq(holidays.centreId, centreId), eq(holidays.date, input.date), or(isNull(holidays.batchId), eq(holidays.batchId, batch.id))));
  if (holiday) throw new UserError(`${when} is a holiday for this batch`);

  const session = await getOrCreateSession(batch.id, input.date);
  if (session.status !== "scheduled") throw new UserError(`This class is already ${session.status === "ended" ? "ended" : "cancelled"}`);
  const usual = input.start === batch.start && input.end === batch.end;
  if (usual) {
    if (session.startTime) return undoReschedule(centreId, batch.id, input.date);
    throw new UserError("That's already the usual time");
  }
  if (session.startTime?.slice(0, 5) === input.start && session.endTime?.slice(0, 5) === input.end) throw new UserError("The class is already at that time");

  // Changed again before parents heard about the last change: drop those messages (the new one replaces them).
  if (session.rescheduledAt) await retractNotice(centreId, "rescheduled", session.rescheduledAt);

  const now = new Date();
  await db.update(sessions).set({ startTime: input.start, endTime: input.end, rescheduledAt: now }).where(eq(sessions.id, session.id));
  const time = `${formatHM(input.start)}–${formatHM(input.end)}`;
  const label = `Class moved to ${time} on ${when}`;
  if (!input.notifyParents) return `${label}. Parents weren't told`;

  const rows = await db
    .select({ s: students })
    .from(batchStudents)
    .innerJoin(students, eq(students.id, batchStudents.studentId))
    .where(and(eq(batchStudents.batchId, batch.id), eq(students.archived, false)));
  const recipients = await recipientsFor(rows.map((r) => r.s.id));
  const planned = onePerChat(
    rows.flatMap((r) =>
      planParentMessages(centre, "rescheduled", toStudent(r.s), { date: when, subject: batch.subject, time, start: formatHM(batch.start) }, recipients.get(r.s.id) ?? []),
    ),
  );
  if (!planned.length) return `${label}. No connected parents to tell`;
  await db.insert(messages).values(messageRows(centreId, centre.language, planned, now));
  return `${label}. ${planned.length === 1 ? "1 parent" : `${planned.length} parents`} will be told in 2 minutes. Undo before then if it was a mistake`;
}

/** Puts one day's class back to the batch's usual time. */
export async function undoReschedule(centreId: string, batchId: string, date: string): Promise<string> {
  const { batch, centre } = await loadBatch(centreId, batchId);
  const [session] = await db.select().from(sessions).where(and(eq(sessions.batchId, batch.id), eq(sessions.date, date)));
  if (!session?.startTime) throw new UserError("This class is already at its usual time");
  if (date < todayIST()) throw new UserError("Past classes can't be changed");

  await db.update(sessions).set({ startTime: null, endTime: null, rescheduledAt: null }).where(eq(sessions.id, session.id));
  const label = `Back to the usual time (${formatHM(batch.start)})`;
  if (!session.rescheduledAt) return label;
  const { told } = await retractNotice(centreId, "rescheduled", session.rescheduledAt);
  if (!told.length) return `${label}. Parents weren't told about the change`;

  const body = renderMessage("reschedule_undone", centre.language, {
    centre: centre.name,
    subject: batch.subject,
    date: formatShortDate(date),
    start: formatHM(batch.start),
  });
  const n = await sendCorrection(centreId, centre.language, told, "reschedule_undone", body);
  return `${label}. ${alreadyTold(n)}`;
}
