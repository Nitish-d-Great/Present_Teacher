import type { AlertKey, Centre, Student, TemplateName } from "./types";
import { renderMessage, type TemplateVars } from "./templates";

/** A parent's connected messaging account. */
export type Recipient = { channel: "telegram"; chatId: string; label: string | null };

export type PlannedMessage = { template: TemplateName; body: string; studentId: string; recipient: Recipient };

/**
 * Decides whether a student's parents get this alert and builds one message per connected parent.
 * - Only parents who connected (opt-in confirmed) get anything; /stop turns it off.
 * - The centre can switch each alert type off.
 * - The opt-in itself isn't a message any more: on Telegram the parent connects by tapping their link.
 */
export function planParentMessages(
  centre: Centre,
  template: TemplateName,
  student: Pick<Student, "id" | "name" | "optIn">,
  vars: Omit<TemplateVars, "centre" | "student">,
  recipients: Recipient[],
): PlannedMessage[] {
  if (template === "opt_in") return [];
  if (template in centre.alerts && !centre.alerts[template as AlertKey]) return [];
  if (student.optIn !== "confirmed" || !recipients.length) return [];
  const body = renderMessage(template, centre.language, { centre: centre.name, student: student.name, ...vars });
  return recipients.map((recipient) => ({ template, body, studentId: student.id, recipient }));
}

const LABELS: Record<TemplateName, string> = {
  opt_in: "Opt-in",
  arrived: "Arrived",
  not_arrived: "Not arrived",
  left_early: "Left early",
  class_ended: "Class ended",
  class_cancelled: "Class cancelled",
  correction: "Correction",
  cancel_undone: "Class back on",
  end_undone: "Class reopened",
  holiday: "Holiday",
  holiday_undone: "Holiday removed",
  rescheduled: "Time changed",
  reschedule_undone: "Time back to usual",
};

/** The toast shown after marking: says who was messaged, or why nobody was. */
export function sentNote(planned: PlannedMessage[], template: TemplateName, centre: Centre, student: Pick<Student, "parentName">): string {
  if (planned.length) {
    const who = planned.map((p) => p.recipient.label).filter(Boolean).join(", ") || student.parentName || "parent";
    return `${LABELS[template]} message sent to ${who}`;
  }
  if (template in centre.alerts && !centre.alerts[template as AlertKey]) return "Saved. This alert is switched off";
  return "Saved. No message: parent hasn't connected Telegram";
}
