import type { AlertKey, Centre, Student, TemplateName } from "./types";
import { renderMessage, type TemplateVars } from "./templates";

export type PlannedMessage = { template: TemplateName; toPhone: string; body: string; studentId: string };

/**
 * Decides whether a parent may receive this template and builds the message(s).
 * - Opt-in goes only to parents who haven't answered yet.
 * - Everything else goes only to parents who replied YES, and only if the centre has that alert switched on.
 * - Both parent numbers get a copy.
 */
export function planParentMessages(
  centre: Centre,
  template: TemplateName,
  student: Pick<Student, "id" | "name" | "parentPhone" | "parentPhone2" | "optIn">,
  vars: Omit<TemplateVars, "centre" | "student">,
): PlannedMessage[] {
  if (template in centre.alerts && !centre.alerts[template as AlertKey]) return [];
  const allowed = template === "opt_in" ? student.optIn === "pending" : student.optIn === "confirmed";
  if (!allowed) return [];
  const body = renderMessage(template, centre.language, { centre: centre.name, student: student.name, ...vars });
  return [student.parentPhone, student.parentPhone2]
    .filter((p): p is string => !!p)
    .map((toPhone) => ({ template, toPhone, body, studentId: student.id }));
}

export function sentNote(sent: boolean, template: TemplateName, student: Pick<Student, "parentName" | "optIn">): string {
  const labels: Record<TemplateName, string> = {
    opt_in: "Opt-in",
    arrived: "Arrived",
    not_arrived: "Not arrived",
    left_early: "Left early",
    class_ended: "Class ended",
    correction: "Correction",
  };
  if (sent) return `${labels[template]} message queued for ${student.parentName ?? "parent"}`;
  if (student.optIn !== "confirmed") return "Saved. No WhatsApp: parent hasn't opted in";
  return "Saved. This alert is switched off";
}
