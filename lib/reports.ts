/**
 * Attendance report calculations. Pure functions, shared by the Reports screen and the Excel export.
 *
 * Rules:
 * - A class is "held" if it wasn't cancelled and the tutor marked someone or pressed End class.
 *   Days nobody marked are left out, so a forgotten day doesn't turn everyone absent.
 * - A student counts only for classes on or after the day they were added.
 * - Late = arrived more than LATE_AFTER_MIN minutes after the batch start time.
 */
import type { AttendanceEvent, Batch, Session, Student } from "./types";
import { minutesNowIST, toMinutes } from "./time";
import { withDayTimes } from "./attendance";

export const LATE_AFTER_MIN = 10;

/** A stretch of time a student was in a batch: from (inclusive, null = since added) to (exclusive, null = still in it). */
export type BatchPeriod = { batchId: string; from: string | null; to: string | null };

export type ReportStudent = Student & {
  addedOn: string; // YYYY-MM-DD (IST)
  /** Every batch they are or were in, with dates. Without it, their current batches count for all dates. */
  periods?: BatchPeriod[];
};

/** Was this student in this batch on this date? */
export function inBatchOn(student: ReportStudent, batchId: string, date: string): boolean {
  if (student.addedOn > date) return false;
  if (!student.periods) return student.batchIds.includes(batchId);
  return student.periods.some((p) => p.batchId === batchId && (!p.from || p.from <= date) && (!p.to || date < p.to));
}

export type ReportData = {
  month: string; // YYYY-MM
  batches: Batch[];
  students: ReportStudent[];
  sessions: Session[]; // sessions in the month, with their events
};

export type ClassStatus = "present" | "late" | "left_early" | "absent";

export type StudentInClass = {
  status: ClassStatus;
  late: boolean;
  leftEarly: boolean;
  inAt: string | null;
  outAt: string | null;
};

export type SummaryRow = {
  student: ReportStudent;
  held: number;
  attended: number;
  late: number;
  leftEarly: number;
  absent: number;
  percent: number | null; // null when no classes were held
};

export type ClassDay = {
  date: string;
  batch: Batch;
  status: Session["status"];
  present: number;
  late: number;
  leftEarly: number;
  absent: number;
  rows: { student: ReportStudent; result: StudentInClass }[];
};

export function classHeld(s: Session): boolean {
  return s.status !== "cancelled" && (s.status === "ended" || s.events.some((e) => e.type !== "undo"));
}

/** The events still in effect for one student after applying Undo. */
function effectiveEvents(events: AttendanceEvent[], studentId: string): AttendanceEvent[] {
  const stack: AttendanceEvent[] = [];
  for (const e of events) {
    if (e.studentId !== studentId) continue;
    if (e.type === "undo") stack.pop();
    else stack.push(e);
  }
  return stack;
}

export function studentInClass(session: Session, batch: Batch, studentId: string): StudentInClass {
  const stack = effectiveEvents(session.events, studentId);
  const inEvent = stack.find((e) => e.type === "in") ?? null;
  const last = stack.at(-1);
  const leftEarly = last?.type === "out_early";
  if (!inEvent) return { status: "absent", late: false, leftEarly: false, inAt: null, outAt: null };
  const late = minutesNowIST(new Date(inEvent.at)) > toMinutes(batch.start) + LATE_AFTER_MIN;
  return {
    status: leftEarly ? "left_early" : late ? "late" : "present",
    late,
    leftEarly,
    inAt: inEvent.at,
    outAt: leftEarly ? last!.at : null,
  };
}

function rosterFor(data: ReportData, batch: Batch, date: string): ReportStudent[] {
  return data.students
    .filter((s) => inBatchOn(s, batch.id, date))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Every held class in the month, newest first, optionally for one batch. */
export function classDays(data: ReportData, batchId?: string): ClassDay[] {
  const batchById = new Map(data.batches.map((b) => [b.id, b]));
  return data.sessions
    .filter((s) => classHeld(s) && (!batchId || s.batchId === batchId) && batchById.has(s.batchId))
    .map((s) => {
      // That day's times (a rescheduled class is "late" relative to its new start).
      const batch = withDayTimes(batchById.get(s.batchId)!, s);
      const rows = rosterFor(data, batch, s.date).map((student) => ({ student, result: studentInClass(s, batch, student.id) }));
      return {
        date: s.date,
        batch,
        status: s.status,
        present: rows.filter((r) => r.result.status !== "absent").length,
        late: rows.filter((r) => r.result.late).length,
        leftEarly: rows.filter((r) => r.result.leftEarly).length,
        absent: rows.filter((r) => r.result.status === "absent").length,
        rows,
      };
    })
    // A class with nobody enrolled (e.g. a new, empty batch) tells the owner nothing.
    .filter((d) => d.rows.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date) || a.batch.start.localeCompare(b.batch.start));
}

/** One row per student: classes held, attended, late, left early, absent. */
export function monthlySummary(data: ReportData, batchId?: string): SummaryRow[] {
  const totals = new Map<string, SummaryRow>();
  for (const day of classDays(data, batchId)) {
    for (const { student, result } of day.rows) {
      const row = totals.get(student.id) ?? { student, held: 0, attended: 0, late: 0, leftEarly: 0, absent: 0, percent: null };
      row.held++;
      if (result.status === "absent") row.absent++;
      else row.attended++;
      if (result.late) row.late++;
      if (result.leftEarly) row.leftEarly++;
      totals.set(student.id, row);
    }
  }
  // Students with no classes held still appear (with "—"), so the list matches the batch roster.
  for (const s of data.students) {
    if (s.archived || totals.has(s.id)) continue;
    if (batchId && !s.batchIds.includes(batchId)) continue;
    totals.set(s.id, { student: s, held: 0, attended: 0, late: 0, leftEarly: 0, absent: 0, percent: null });
  }
  return [...totals.values()]
    .map((r) => ({ ...r, percent: r.held ? Math.round((r.attended / r.held) * 100) : null }))
    .sort((a, b) => a.student.name.localeCompare(b.student.name));
}

/** One student's classes in the month, newest first. */
export function studentHistory(data: ReportData, studentId: string): { day: ClassDay; result: StudentInClass }[] {
  return classDays(data)
    .map((day) => ({ day, row: day.rows.find((r) => r.student.id === studentId) }))
    .filter((x): x is { day: ClassDay; row: ClassDay["rows"][number] } => !!x.row)
    .map(({ day, row }) => ({ day, result: row.result }));
}

/** "2026-12" → ["2026-12-01", "2026-12-31"] */
export function monthRange(month: string): [string, string] {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${month}-01`, `${month}-${String(last).padStart(2, "0")}`];
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export const STATUS_LABELS: Record<ClassStatus, string> = {
  present: "Present",
  late: "Late",
  left_early: "Left early",
  absent: "Absent",
};
