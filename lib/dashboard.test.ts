import { describe, it, expect } from "vitest";
import { needsAttention } from "./dashboard";
import type { ReportStudent } from "./reports";
import type { AttendanceEvent, Batch, Session } from "./types";

const maths: Batch = { id: "m", name: "Maths", subject: "Maths", days: [0, 1, 2, 3, 4, 5, 6], start: "16:00", end: "17:30", archived: false };
const student = (id: string, addedOn = "2026-11-01"): ReportStudent => ({
  id,
  name: id.toUpperCase(),
  parentName: null,
  parentPhone: "+919800000000",
  parentPhone2: null,
  optIn: "confirmed",
  batchIds: ["m"],
  archived: false,
  linkedParents: 1,
  addedOn,
});
let n = 0;
const came = (studentId: string): AttendanceEvent => ({ id: `e${n++}`, studentId, type: "in", at: "2026-12-01T10:30:00.000Z", messageSent: true });
const day = (date: string, present: string[], status: Session["status"] = "ended"): Session => ({
  batchId: "m",
  date,
  status,
  endedAt: null,
  notArrivedSent: false,
  events: present.map(came),
});

// Six classes, newest last. "a" came to all; "b" missed 3 of the last 5; "c" missed 2 of the last 5;
// "d" missed the last 4 (came only to the oldest two).
const sessions = [
  day("2026-12-10", ["a", "b", "c", "d"]),
  day("2026-12-11", ["a", "b", "c", "d"]),
  day("2026-12-12", ["a", "b"]),
  day("2026-12-13", ["a", "c"]),
  day("2026-12-14", ["a", "c"]),
  day("2026-12-15", ["a", "c"]),
];

describe("needsAttention", () => {
  const data = { batches: [maths], students: ["a", "b", "c", "d"].map((id) => student(id)), sessions };

  it("flags students who missed 3 or more of their last 5 classes, worst first", () => {
    const rows = needsAttention(data, "2026-12-16");
    expect(rows.map((r) => [r.student.id, r.missed, r.of, r.lastCame])).toEqual([
      ["d", 4, 5, "2026-12-11"],
      ["b", 3, 5, "2026-12-12"],
    ]);
  });

  it("ignores today's class until it has ended", () => {
    const today = day("2026-12-16", ["a"], "scheduled");
    expect(needsAttention({ ...data, sessions: [...sessions, today] }, "2026-12-16").map((r) => r.student.id)).toEqual(["d", "b"]);
    // Once ended, today's absence counts: b's last 5 now has 4 misses.
    const ended = day("2026-12-16", ["a"], "ended");
    expect(needsAttention({ ...data, sessions: [...sessions, ended] }, "2026-12-16").find((r) => r.student.id === "b")?.missed).toBe(4);
  });

  it("only counts classes after the student was added, and skips cancelled days", () => {
    const late = student("e", "2026-12-14"); // added recently: only 2 classes, both missed → not 3 yet
    const withCancelled = [...sessions, day("2026-12-16", [], "cancelled")];
    const rows = needsAttention({ ...data, students: [...data.students, late], sessions: withCancelled }, "2026-12-17");
    expect(rows.find((r) => r.student.id === "e")).toBeUndefined();
  });

  it("leaves out archived students and batches", () => {
    const rows = needsAttention({ ...data, students: data.students.map((s) => (s.id === "d" ? { ...s, archived: true } : s)) }, "2026-12-16");
    expect(rows.map((r) => r.student.id)).toEqual(["b"]);
    expect(needsAttention({ ...data, batches: [{ ...maths, archived: true }] }, "2026-12-16")).toEqual([]);
  });
});
