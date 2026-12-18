import { describe, it, expect } from "vitest";
import { studentMark, canUndo, classEndedRecipients, notArrivedDue, closeNoticeLeft, CLOSE_NOTICE_DELAY_MS, holidayFor, withDayTimes } from "./attendance";
import { parseLoginId, passwordProblem } from "./validation";
import type { AttendanceEvent, Batch, Session } from "./types";

const ev = (studentId: string, type: AttendanceEvent["type"], at = "2026-12-07T10:30:00Z"): AttendanceEvent => ({
  id: Math.random().toString(),
  studentId,
  type,
  at,
  messageSent: true,
});

describe("studentMark", () => {
  it("follows in → out early", () => {
    expect(studentMark([ev("a", "in"), ev("a", "out_early")], "a").status).toBe("out_early");
  });
  it("undo reverts only the latest event", () => {
    expect(studentMark([ev("a", "in"), ev("a", "out_early"), ev("a", "undo")], "a").status).toBe("in");
    expect(studentMark([ev("a", "in"), ev("a", "undo")], "a").status).toBe("none");
  });
  it("ignores other students", () => {
    expect(studentMark([ev("b", "in")], "a").status).toBe("none");
  });
});

describe("canUndo", () => {
  it("allows undo within 10 minutes only", () => {
    const mark = studentMark([ev("a", "in", "2026-12-07T10:00:00Z")], "a");
    expect(canUndo(mark, new Date("2026-12-07T10:09:00Z"))).toBe(true);
    expect(canUndo(mark, new Date("2026-12-07T10:11:00Z"))).toBe(false);
  });
});

describe("classEndedRecipients", () => {
  it("includes only students still In", () => {
    const events = [ev("a", "in"), ev("b", "in"), ev("b", "out_early"), ev("c", "in"), ev("c", "undo")];
    expect(classEndedRecipients(events, ["a", "b", "c", "d"])).toEqual(["a"]);
  });
});

describe("notArrivedDue", () => {
  const batch: Batch = { id: "b", name: "Maths", subject: "Maths", days: [1], start: "16:00", end: "17:30", archived: false };
  const session = (over: Partial<Session>): Session => ({
    batchId: "b", date: "2026-12-07", status: "scheduled", endedAt: null, notArrivedSent: false, events: [], ...over,
  });
  it("is due after start + delay, before the end", () => {
    expect(notArrivedDue(undefined, batch, 15, 16 * 60 + 14)).toBe(false);
    expect(notArrivedDue(undefined, batch, 15, 16 * 60 + 15)).toBe(true);
    expect(notArrivedDue(undefined, batch, 15, 17 * 60 + 30)).toBe(false);
  });
  it("is never sent twice or on a cancelled day", () => {
    expect(notArrivedDue(session({ notArrivedSent: true }), batch, 15, 16 * 60 + 20)).toBe(false);
    expect(notArrivedDue(session({ status: "cancelled" }), batch, 15, 16 * 60 + 20)).toBe(false);
  });
});

describe("login validation", () => {
  it("accepts email or Indian mobile", () => {
    expect(parseLoginId(" Tutor@Gmail.com ")).toEqual({ kind: "email", value: "tutor@gmail.com" });
    expect(parseLoginId("98765 43210")).toEqual({ kind: "phone", value: "+919876543210" });
    expect(parseLoginId("not-an-id")).toBeNull();
    expect(parseLoginId("a@b")).toBeNull();
  });
  it("requires 8+ character passwords", () => {
    expect(passwordProblem("short")).toMatch(/at least 8/);
    expect(passwordProblem("longenough")).toBeNull();
  });
});

describe("closeNoticeLeft (2-minute undo before parents are told)", () => {
  const closedAt = "2026-12-18T10:00:00.000Z";
  const at = (s: number) => new Date(Date.parse(closedAt) + s * 1000);

  it("counts down from 2 minutes after the class is ended or cancelled", () => {
    expect(closeNoticeLeft({ status: "ended", endedAt: closedAt }, at(0))).toBe(CLOSE_NOTICE_DELAY_MS);
    expect(closeNoticeLeft({ status: "cancelled", endedAt: closedAt }, at(90))).toBe(30_000);
  });
  it("is 0 once the 2 minutes are up", () => {
    expect(closeNoticeLeft({ status: "ended", endedAt: closedAt }, at(120))).toBe(0);
    expect(closeNoticeLeft({ status: "ended", endedAt: closedAt }, at(600))).toBe(0);
  });
  it("is 0 for an open class, or a cancelled one from before the close time was kept", () => {
    expect(closeNoticeLeft({ status: "scheduled", endedAt: null }, at(0))).toBe(0);
    expect(closeNoticeLeft({ status: "cancelled", endedAt: null }, at(0))).toBe(0);
    expect(closeNoticeLeft(undefined, at(0))).toBe(0);
  });
});

describe("holidayFor", () => {
  const hols = [
    { id: "1", date: "2026-12-25", batchId: null, reason: "Christmas", createdAt: "" },
    { id: "2", date: "2026-12-26", batchId: "b1", reason: null, createdAt: "" },
  ];
  it("a whole-centre holiday applies to every batch", () => {
    expect(holidayFor(hols, "b1", "2026-12-25")?.id).toBe("1");
    expect(holidayFor(hols, "b9", "2026-12-25")?.id).toBe("1");
  });
  it("a batch holiday applies only to that batch", () => {
    expect(holidayFor(hols, "b1", "2026-12-26")?.id).toBe("2");
    expect(holidayFor(hols, "b2", "2026-12-26")).toBeUndefined();
    expect(holidayFor(hols, "b1", "2026-12-27")).toBeUndefined();
  });
});

describe("withDayTimes", () => {
  const b: Batch = { id: "b", name: "Maths", subject: "Maths", days: [1], start: "16:00", end: "17:30", archived: false };
  it("uses the day's one-off time when set, the usual time otherwise", () => {
    expect(withDayTimes(b, { start: "17:00", end: "18:30" })).toMatchObject({ start: "17:00", end: "18:30" });
    expect(withDayTimes(b, { start: null, end: null })).toBe(b);
    expect(withDayTimes(b, undefined)).toBe(b);
  });
  it("Not arrived follows the new start time", () => {
    const moved = withDayTimes(b, { start: "17:00", end: "18:30" });
    expect(notArrivedDue(undefined, moved, 15, 16 * 60 + 20)).toBe(false); // 4:20 PM: old due time, but class now starts at 5
    expect(notArrivedDue(undefined, moved, 15, 17 * 60 + 15)).toBe(true);
  });
});
