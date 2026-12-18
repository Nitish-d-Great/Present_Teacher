/**
 * The owner's "Needs attention" list: students who keep missing class.
 * Uses the same rules as the reports (a class counts only if it was held, and only from the day the student was added).
 */
import { classDays, type ReportData, type ReportStudent } from "./reports";
import type { Batch } from "./types";

export const ATTENTION_WINDOW = 5; // look at each student's last 5 classes in a batch
export const ATTENTION_MISSED = 3; // flag them if they missed 3 or more of those

export type AttentionRow = {
  student: ReportStudent;
  batch: Batch;
  missed: number;
  of: number; // classes looked at (up to ATTENTION_WINDOW)
  lastCame: string | null; // YYYY-MM-DD of the last class they came to, within the loaded period
};

/**
 * Students who missed ATTENTION_MISSED or more of their last ATTENTION_WINDOW classes, per batch, worst first.
 * Today's class counts only once it has ended, so a class still in progress doesn't mark everyone absent.
 */
export function needsAttention(data: Omit<ReportData, "month">, today: string): AttentionRow[] {
  const days = classDays({ ...data, month: "" }).filter((d) => d.date < today || (d.date === today && d.status === "ended"));
  const rows: AttentionRow[] = [];
  for (const batch of data.batches) {
    if (batch.archived) continue;
    const batchDays = days.filter((d) => d.batch.id === batch.id); // newest first
    for (const student of data.students) {
      if (student.archived || !student.batchIds.includes(batch.id)) continue;
      const results = batchDays.flatMap((d) => d.rows.filter((r) => r.student.id === student.id).map((r) => ({ date: d.date, came: r.result.status !== "absent" })));
      const recent = results.slice(0, ATTENTION_WINDOW);
      const missed = recent.filter((r) => !r.came).length;
      if (missed < ATTENTION_MISSED) continue;
      rows.push({ student, batch, missed, of: recent.length, lastCame: results.find((r) => r.came)?.date ?? null });
    }
  }
  return rows.sort((a, b) => b.missed / b.of - a.missed / a.of || b.missed - a.missed || a.student.name.localeCompare(b.student.name));
}
