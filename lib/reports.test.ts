import { describe, it, expect } from "vitest";
import { classDays, classHeld, monthlySummary, monthRange, shiftMonth, studentHistory, type ReportData, type ReportStudent } from "./reports";
import type { AttendanceEvent, Batch, Session } from "./types";

// 16:00 IST = 10:30 UTC
const at = (date: string, istHm: string) => {
  const [h, m] = istHm.split(":").map(Number);
  return new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m) - 330 * 60_000).toISOString();
};
let n = 0;
const ev = (studentId: string, type: AttendanceEvent["type"], when: string): AttendanceEvent => ({
  id: `e${n++}`,
  studentId,
  type,
  at: when,
  messageSent: true,
});

const maths: Batch = { id: "m", name: "Maths", subject: "Maths", days: [1, 3, 5], start: "16:00", end: "17:30", archived: false };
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
const session = (date: string, events: AttendanceEvent[], status: Session["status"] = "ended"): Session => ({
  batchId: "m",
  date,
  status,
  endedAt: null,
  notArrivedSent: false,
  events,
});

const data: ReportData = {
  month: "2026-12",
  batches: [maths],
  students: [student("a"), student("b"), student("c", "2026-12-03")],
  sessions: [
    // Dec 1: a on time, b late (16:15), c not yet added
    session("2026-12-01", [ev("a", "in", at("2026-12-01", "16:02")), ev("b", "in", at("2026-12-01", "16:15"))]),
    // Dec 3: a on time then left early, b absent, c on time
    session("2026-12-03", [
      ev("a", "in", at("2026-12-03", "15:58")),
      ev("a", "out_early", at("2026-12-03", "17:00")),
      ev("c", "in", at("2026-12-03", "16:05")),
    ]),
    // Dec 5: cancelled — not counted
    session("2026-12-05", [], "cancelled"),
    // Dec 8: opened but nobody marked and not ended — not counted
    session("2026-12-08", [], "scheduled"),
    // Dec 10: b marked then undone → absent; a present
    session("2026-12-10", [
      ev("b", "in", at("2026-12-10", "16:00")),
      ev("b", "undo", at("2026-12-10", "16:01")),
      ev("a", "in", at("2026-12-10", "16:00")),
    ], "scheduled"),
  ],
};

describe("classHeld", () => {
  it("skips cancelled and unmarked days", () => {
    expect(data.sessions.map(classHeld)).toEqual([true, true, false, false, true]);
  });
  it("leaves out classes with nobody enrolled", () => {
    const empty: Batch = { ...maths, id: "e", name: "Empty" };
    const withEmpty = { ...data, batches: [maths, empty], sessions: [...data.sessions, { ...session("2026-12-02", [], "ended"), batchId: "e" }] };
    expect(classDays(withEmpty).some((d) => d.batch.id === "e")).toBe(false);
  });
  it("counts an ended class even if nobody came", () => {
    expect(classHeld(session("2026-12-12", [], "ended"))).toBe(true);
  });
});

describe("monthlySummary", () => {
  const rows = Object.fromEntries(monthlySummary(data).map((r) => [r.student.id, r]));
  it("counts attended, late, left early and absent", () => {
    expect(rows.a).toMatchObject({ held: 3, attended: 3, late: 0, leftEarly: 1, absent: 0, percent: 100 });
    expect(rows.b).toMatchObject({ held: 3, attended: 1, late: 1, leftEarly: 0, absent: 2, percent: 33 });
  });
  it("only counts classes after the student was added", () => {
    expect(rows.c).toMatchObject({ held: 2, attended: 1, absent: 1, percent: 50 });
  });
});

describe("classDays", () => {
  it("lists held classes newest first with counts", () => {
    const days = classDays(data);
    expect(days.map((d) => d.date)).toEqual(["2026-12-10", "2026-12-03", "2026-12-01"]);
    expect(days[1]).toMatchObject({ present: 2, leftEarly: 1, absent: 1 });
    expect(days[2]).toMatchObject({ present: 2, late: 1, absent: 0 });
  });
});

describe("studentHistory", () => {
  it("gives each class with its status and times", () => {
    const h = studentHistory(data, "a");
    expect(h.map((x) => x.result.status)).toEqual(["present", "left_early", "present"]);
    expect(h[1].result.outAt).toBe(at("2026-12-03", "17:00"));
  });
});

describe("month helpers", () => {
  it("works out month ranges and moves between months", () => {
    expect(monthRange("2026-02")).toEqual(["2026-02-01", "2026-02-28"]);
    expect(monthRange("2028-02")).toEqual(["2028-02-01", "2028-02-29"]);
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});
