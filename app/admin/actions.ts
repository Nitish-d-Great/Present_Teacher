"use server";

import { currentAdmin, extendTrial, setCentrePlan, setCentreStatus } from "@/lib/server/admin";
import { UserError } from "@/lib/server/accounts";

type Result = { error?: string };

/** Every admin action re-checks that the caller is on the ADMIN_EMAILS list. */
async function asAdmin(fn: () => Promise<void>): Promise<Result> {
  if (!(await currentAdmin())) return { error: "Not allowed" };
  try {
    await fn();
    return {};
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function suspendCentreAction(centreId: string) {
  return asAdmin(() => setCentreStatus(centreId, "suspended"));
}
export async function reactivateCentreAction(centreId: string) {
  return asAdmin(() => setCentreStatus(centreId, "active"));
}
export async function markPaidAction(centreId: string) {
  return asAdmin(() => setCentrePlan(centreId, "paid"));
}
export async function markTrialAction(centreId: string) {
  return asAdmin(() => setCentrePlan(centreId, "trial"));
}
export async function extendTrialAction(centreId: string) {
  return asAdmin(() => extendTrial(centreId));
}
