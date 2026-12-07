import { describe, it, expect } from "vitest";
import { studentMark, canUndo, classEndedRecipients, notArrivedDue } from "./attendance";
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
