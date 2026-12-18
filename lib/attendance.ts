import type { AttendanceEvent, Batch, Holiday, Session } from "./types";
import { toMinutes } from "./time";

export const UNDO_WINDOW_MS = 10 * 60 * 1000;

/**
 * "Class ended" and "Class cancelled" wait this long before going to parents,
 * so a wrong tap can be undone without parents ever knowing.
 */
export const CLOSE_NOTICE_DELAY_MS = 2 * 60 * 1000;
export const HELD_TEMPLATES = ["class_ended", "class_cancelled", "holiday", "rescheduled"] as const;

/** Milliseconds left before parents are told a class ended or was cancelled (0 once they have been, or if it's open). */
export function closeNoticeLeft(session: Pick<Session, "status" | "endedAt"> | undefined, now: Date): number {
  if (!session || session.status === "scheduled" || !session.endedAt) return 0;
  return Math.max(0, new Date(session.endedAt).getTime() + CLOSE_NOTICE_DELAY_MS - now.getTime());
}

export type StudentMark = {
  status: "none" | "in" | "out_early";
  event: AttendanceEvent | null; // the event that set the current status
};

/** Works out a student's current status: each Undo cancels the latest event still in effect. */
export function studentMark(events: AttendanceEvent[], studentId: string): StudentMark {
  const stack: AttendanceEvent[] = [];
  for (const e of events) {
    if (e.studentId !== studentId) continue;
    if (e.type === "undo") stack.pop();
    else stack.push(e);
  }
  const top = stack.at(-1) ?? null;
  return { status: top ? (top.type as "in" | "out_early") : "none", event: top };
}

export function canUndo(mark: StudentMark, now: Date): boolean {
  return !!mark.event && now.getTime() - Date.parse(mark.event.at) <= UNDO_WINDOW_MS;
}

/** Class ended goes only to students still In (not those who left early or never came). */
export function classEndedRecipients(events: AttendanceEvent[], studentIds: string[]): string[] {
  return studentIds.filter((id) => studentMark(events, id).status === "in");
}

/** Not arrived is due once, after start + delay, before the class ends, and never on a cancelled or ended day. */
export function notArrivedDue(
  session: Session | undefined,
  batch: Batch,
  delayMin: number,
  nowMinutes: number,
): boolean {
  if (session && (session.status !== "scheduled" || session.notArrivedSent)) return false;
  const due = toMinutes(batch.start) + delayMin;
  return nowMinutes >= due && nowMinutes < toMinutes(batch.end);
}

/** The holiday that applies to this batch on this date, if any (a whole-centre one counts for every batch). */
export function holidayFor(holidays: Holiday[], batchId: string, date: string): Holiday | undefined {
  return holidays.find((h) => h.date === date && (h.batchId === null || h.batchId === batchId));
}

/** The batch with this day's times: a one-off change (reschedule) replaces the usual start and end. */
export function withDayTimes(batch: Batch, session?: Pick<Session, "start" | "end"> | null): Batch {
  return session?.start && session.end ? { ...batch, start: session.start, end: session.end } : batch;
}

/** True when this day's class runs at a different time from usual. */
export function isMoved(session?: Pick<Session, "start" | "end"> | null): boolean {
  return !!(session?.start && session.end);
}

export function sessionKey(batchId: string, date: string): string {
  return `${batchId}:${date}`;
}
