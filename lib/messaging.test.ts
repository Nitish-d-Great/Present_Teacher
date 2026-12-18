import { describe, it, expect } from "vitest";
import { planParentMessages, sentNote, type Recipient } from "./messaging";
import { renderMessage } from "./templates";
import type { Centre } from "./types";

const centre: Centre = {
  name: "Sharma Classes",
  city: "Kanpur",
  language: "en",
  notArrivedDelayMin: 15,
  alerts: { arrived: true, not_arrived: true, left_early: true, class_ended: false, class_cancelled: true },
};
const mum: Recipient = { channel: "telegram", chatId: "111", label: "Sunita" };
const dad: Recipient = { channel: "telegram", chatId: "222", label: "Rakesh" };
const student = { id: "s1", name: "Aarav", optIn: "confirmed" as const, parentName: "Rakesh" };
const vars = { subject: "Maths", time: "4:05 PM" };

describe("planParentMessages", () => {
  it("sends one message to each connected parent", () => {
    const planned = planParentMessages(centre, "arrived", student, vars, [mum, dad]);
    expect(planned.map((p) => p.recipient.chatId)).toEqual(["111", "222"]);
    expect(planned[0].body).toBe("Sharma Classes: Aarav entered the Maths class at 4:05 PM.");
  });
  it("sends nothing if no parent is connected, the parent stopped, or the alert is off", () => {
    expect(planParentMessages(centre, "arrived", student, vars, [])).toEqual([]);
    expect(planParentMessages(centre, "arrived", { ...student, optIn: "opted_out" }, vars, [mum])).toEqual([]);
    expect(planParentMessages(centre, "class_ended", student, vars, [mum])).toEqual([]);
  });
  it("tells parents when a class is cancelled", () => {
    const [m] = planParentMessages(centre, "class_cancelled", student, { subject: "Maths", start: "4:00 PM" }, [mum]);
    expect(m.body).toBe("Sharma Classes: Today's Maths class (4:00 PM) is cancelled.");
  });
  it("never sends the old opt-in message (parents connect via their link)", () => {
    expect(planParentMessages(centre, "opt_in", { ...student, optIn: "pending" }, {}, [mum])).toEqual([]);
  });
});

describe("sentNote", () => {
  it("names who got the message, or says why nobody did", () => {
    expect(sentNote(planParentMessages(centre, "arrived", student, vars, [mum, dad]), "arrived", centre, student)).toBe(
      "Arrived message sent to Sunita, Rakesh",
    );
    expect(sentNote([], "arrived", centre, student)).toBe("Saved. No message: parent hasn't connected Telegram");
    expect(sentNote([], "class_ended", centre, student)).toBe("Saved. This alert is switched off");
  });
});

describe("reopen messages", () => {
  const vars = { centre: "Sharma Classes", subject: "Maths", start: "4:00 PM" };
  it("tells parents a cancelled class is back on", () => {
    expect(renderMessage("cancel_undone", "en", vars)).toBe("Sharma Classes: Please ignore the earlier message. Today's Maths class (4:00 PM) is on as usual.");
  });
  it("tells parents an ended class hasn't ended, in both languages when set", () => {
    const both = renderMessage("end_undone", "both", vars);
    expect(both).toContain("Today's Maths class hasn't ended yet.");
    expect(both).toContain("अभी समाप्त नहीं हुई है");
  });
});

describe("holiday messages", () => {
  it("whole centre, with a reason", () => {
    expect(renderMessage("holiday", "en", { centre: "Sharma Classes", date: "Fri, 25 Dec", reason: "Christmas" })).toBe(
      "Sharma Classes: No classes on Fri, 25 Dec (Christmas). The centre is closed that day.",
    );
  });
  it("one batch, no reason", () => {
    expect(renderMessage("holiday", "en", { centre: "Sharma Classes", date: "Sat, 26 Dec", subject: "Maths" })).toBe("Sharma Classes: No Maths class on Sat, 26 Dec.");
  });
  it("removal says classes happen as usual, in Hindi too", () => {
    const both = renderMessage("holiday_undone", "both", { centre: "Sharma Classes", date: "Fri, 25 Dec" });
    expect(both).toContain("Classes on Fri, 25 Dec will happen as usual.");
    expect(both).toContain("कक्षाएँ हमेशा की तरह होंगी");
  });
});

describe("time change messages", () => {
  const v = { centre: "Sharma Classes", subject: "Maths", date: "Sat, 19 Dec", time: "5:00 PM–6:30 PM", start: "4:00 PM" };
  it("says the new time and the usual one", () => {
    expect(renderMessage("rescheduled", "en", v)).toBe("Sharma Classes: The Maths class on Sat, 19 Dec is moved to 5:00 PM–6:30 PM (usual time 4:00 PM).");
  });
  it("undo puts it back to the usual time", () => {
    expect(renderMessage("reschedule_undone", "en", v)).toBe("Sharma Classes: Please ignore the earlier message. The Maths class on Sat, 19 Dec is at the usual time, 4:00 PM.");
  });
});
