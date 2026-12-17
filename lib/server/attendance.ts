import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { attendanceEvents, batches, batchStudents, centres, messages, sessions, students } from "@/db/schema";
import { canUndo, classEndedRecipients, notArrivedDue, studentMark } from "@/lib/attendance";
import { planParentMessages, sentNote, type PlannedMessage } from "@/lib/messaging";
import { dayOfWeekIST, formatClock, formatHM, minutesNowIST, todayIST } from "@/lib/time";
import type { AttendanceEvent, Centre } from "@/lib/types";
import type { TemplateVars } from "@/lib/templates";
import { toBatch, toCentre, toStudent } from "./data";
import { UserError } from "./accounts";
import { messageRows, recipientsFor } from "./recipients";

async function getOrCreateSession(batchId: string, date: string) {
  await db.insert(sessions).values({ batchId, date }).onConflictDoNothing({ target: [sessions.batchId, sessions.date] });
  const [s] = await db.select().from(sessions).where(and(eq(sessions.batchId, batchId), eq(sessions.date, date)));
  return s;
}

async function sessionEvents(sessionId: string): Promise<AttendanceEvent[]> {
  const rows = await db.select().from(attendanceEvents).where(eq(attendanceEvents.sessionId, sessionId)).orderBy(attendanceEvents.recordedAt);
  return rows.map((e) => ({ id: e.id, studentId: e.studentId, type: e.type, at: e.eventTime.toISOString(), messageSent: e.messageSent }));
}

/** Loads the centre, batch, student and today's session, checking they all belong to this centre. */
async function context(centreId: string, batchId: string, studentId?: string) {
  const [[centreRow], [batchRow], studentRows] = await Promise.all([
    db.select().from(centres).where(eq(centres.id, centreId)),
    db.select().from(batches).where(and(eq(batches.id, batchId), eq(batches.centreId, centreId))),
    studentId
      ? db.select().from(students).where(and(eq(students.id, studentId), eq(students.centreId, centreId)))
      : Promise.resolve([]),
  ]);
  if (!centreRow || !batchRow) throw new UserError("Batch not found");
  if (studentId && !studentRows[0]) throw new UserError("Student not found");
  const session = await getOrCreateSession(batchRow.id, todayIST());
  const [events, recipients] = await Promise.all([
    sessionEvents(session.id),
    studentId ? recipientsFor([studentId]).then((m) => m.get(studentId) ?? []) : Promise.resolve([]),
  ]);
  return {
    recipients,
    centre: toCentre(centreRow),
    batch: toBatch(batchRow),
    student: studentRows[0] ? toStudent(studentRows[0]) : null,
    session,
    events,
  };
}

async function recordEvent(
  centreId: string,
  sessionId: string,
  studentId: string,
  userId: string,
  type: AttendanceEvent["type"],
  planned: PlannedMessage[],
  language: string,
) {
  const now = new Date();
  const insertEvent = db.insert(attendanceEvents).values({
    sessionId,
    studentId,
    type,
    eventTime: now,
    recordedBy: userId,
    clientEventId: crypto.randomUUID(),
    messageSent: planned.length > 0 && type !== "undo",
  });
  if (planned.length) await db.batch([insertEvent, db.insert(messages).values(messageRows(centreId, language, planned))]);
  else await insertEvent;
}

export async function markIn(centreId: string, userId: string, batchId: string, studentId: string): Promise<string | undefined> {
  const { centre, batch, student, session, events, recipients } = await context(centreId, batchId, studentId);
  if (session.status !== "scheduled") throw new UserError("This class is closed for today");
  if (studentMark(events, studentId).status !== "none") return undefined; // already marked (e.g. double tap)
  const planned = planParentMessages(centre, "arrived", student!, { subject: batch.subject, time: formatClock(new Date()) }, recipients);
  await recordEvent(centreId, session.id, studentId, userId, "in", planned, centre.language);
  return sentNote(planned, "arrived", centre, student!);
}

export async function markOutEarly(centreId: string, userId: string, batchId: string, studentId: string): Promise<string | undefined> {
  const { centre, batch, student, session, events, recipients } = await context(centreId, batchId, studentId);
  if (session.status !== "scheduled") throw new UserError("This class is closed for today");
  if (studentMark(events, studentId).status !== "in") return undefined;
  const planned = planParentMessages(centre, "left_early", student!, { subject: batch.subject, time: formatClock(new Date()) }, recipients);
  await recordEvent(centreId, session.id, studentId, userId, "out_early", planned, centre.language);
  return sentNote(planned, "left_early", centre, student!);
}

export async function undo(centreId: string, userId: string, batchId: string, studentId: string): Promise<string> {
  const { centre, student, session, events, recipients } = await context(centreId, batchId, studentId);
  const mark = studentMark(events, studentId);
  if (session.status !== "scheduled") throw new UserError("This class is closed for today");
  if (!canUndo(mark, new Date())) throw new UserError("Undo is only possible within 10 minutes");
  // A correction goes out only if the original message actually went.
  const planned = mark.event?.messageSent ? planParentMessages(centre, "correction", student!, {}, recipients) : [];
  await recordEvent(centreId, session.id, studentId, userId, "undo", planned, centre.language);
  return planned.length ? `Undone. ${sentNote(planned, "correction", centre, student!)}` : "Undone";
}

export async function endClass(centreId: string, batchId: string): Promise<string> {
  const { centre, batch, session, events } = await context(centreId, batchId);
  const now = new Date();
  const closed = await db
    .update(sessions)
    .set({ status: "ended", endedAt: now })
    .where(and(eq(sessions.id, session.id), eq(sessions.status, "scheduled")))
    .returning({ id: sessions.id });
  if (!closed.length) throw new UserError("This class is already closed");

  const roster = await batchRoster(batch.id);
  const ids = new Set(classEndedRecipients(events, roster.map((s) => s.id)));
  const n = await notifyParents(centreId, centre, roster.filter((s) => ids.has(s.id)), "class_ended", {
    subject: batch.subject,
    time: formatClock(now),
  });
  return `Class ended. ${notified(n)}`;
}

/** Cancels today's class and tells the parents of every student in the batch. */
export async function cancelClass(centreId: string, batchId: string): Promise<string> {
  const { centre, batch, session } = await context(centreId, batchId);
  const closed = await db
    .update(sessions)
    .set({ status: "cancelled" })
    .where(and(eq(sessions.id, session.id), eq(sessions.status, "scheduled")))
    .returning({ id: sessions.id });
  if (!closed.length) throw new UserError("This class is already closed");

  const roster = await batchRoster(batch.id);
  const n = await notifyParents(centreId, centre, roster, "class_cancelled", { subject: batch.subject, start: formatHM(batch.start) });
  return `Today's class cancelled. ${notified(n)}`;
}

/** Active (not archived) students in a batch. */
async function batchRoster(batchId: string) {
  const rows = await db
    .select({ s: students })
    .from(batchStudents)
    .innerJoin(students, eq(students.id, batchStudents.studentId))
    .where(and(eq(batchStudents.batchId, batchId), eq(students.archived, false)));
  return rows.map((r) => r.s);
}

/** Queues a batch-wide message for these students' connected parents; returns how many students' parents were messaged. */
async function notifyParents(
  centreId: string,
  centre: Centre,
  roster: (typeof students.$inferSelect)[],
  template: "class_ended" | "class_cancelled",
  vars: Omit<TemplateVars, "centre" | "student">,
): Promise<number> {
  const recipients = await recipientsFor(roster.map((s) => s.id));
  const planned = roster.flatMap((s) => planParentMessages(centre, template, toStudent(s), vars, recipients.get(s.id) ?? []));
  if (planned.length) await db.insert(messages).values(messageRows(centreId, centre.language, planned));
  return new Set(planned.map((p) => p.studentId)).size;
}

const notified = (n: number) => `${n} parent${n === 1 ? "" : "s"} notified`;

/**
 * Sends "Not arrived" for batches that started `delay` minutes ago. Safe to run as often as you like:
 * the conditional update means each session's alert goes out at most once, even if two runs overlap.
 * Pass a centreId to check one centre (used while the app is open), or none to check all (the scheduled job).
 */
export async function runNotArrived(centreId?: string): Promise<number> {
  const now = new Date();
  const date = todayIST(now);
  const dow = dayOfWeekIST(now);
  const mins = minutesNowIST(now);

  const rows = await db
    .select({ b: batches, c: centres })
    .from(batches)
    .innerJoin(centres, eq(centres.id, batches.centreId))
    .where(
      and(
        eq(batches.archived, false),
        eq(centres.status, "active"),
        ...(centreId ? [eq(batches.centreId, centreId)] : []),
      ),
    );

  let sent = 0;
  for (const { b, c } of rows) {
    const batch = toBatch(b);
    const centre = toCentre(c);
    if (!batch.days.includes(dow) || !centre.alerts.not_arrived) continue;
    if (!notArrivedDue(undefined, batch, centre.notArrivedDelayMin, mins)) continue;

    const session = await getOrCreateSession(batch.id, date);
    const claimed = await db
      .update(sessions)
      .set({ notArrivedSent: true })
      .where(and(eq(sessions.id, session.id), eq(sessions.status, "scheduled"), eq(sessions.notArrivedSent, false)))
      .returning({ id: sessions.id });
    if (!claimed.length) continue;

    const [events, roster] = await Promise.all([
      sessionEvents(session.id),
      db
        .select({ s: students })
        .from(batchStudents)
        .innerJoin(students, eq(students.id, batchStudents.studentId))
        .where(and(eq(batchStudents.batchId, batch.id), eq(students.archived, false))),
    ]);
    const absent = roster.filter((r) => studentMark(events, r.s.id).status === "none");
    const recipients = await recipientsFor(absent.map((r) => r.s.id));
    const planned = absent.flatMap((r) =>
      planParentMessages(centre, "not_arrived", toStudent(r.s), { subject: batch.subject, start: formatHM(batch.start) }, recipients.get(r.s.id) ?? []),
    );
    if (planned.length) await db.insert(messages).values(messageRows(c.id, centre.language, planned));
    sent += new Set(planned.map((p) => p.studentId)).size;
  }
  return sent;
}
