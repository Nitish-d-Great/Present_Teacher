"use server";

/**
 * Everything the screens can ask the server to do. Each action checks the login session,
 * works only on the signed-in tutor's own centre, and returns a message plus the fresh state.
 */
import { after } from "next/server";
import { headers } from "next/headers";
import { AuthError, CredentialsSignin } from "next-auth";
import { auth, signIn, signOut } from "@/auth";
import { loadAppState } from "@/lib/server/data";
import {
  centreHasBatches,
  changeEmail,
  changePassword,
  createAccount,
  DEMO_EMAIL,
  DEMO_PASSWORD,
  ensureDemoAccount,
  seedSampleData,
  UserError,
} from "@/lib/server/accounts";
import { checkResetToken, requestPasswordReset, resetPassword } from "@/lib/server/passwordReset";
import * as attendance from "@/lib/server/attendance";
import * as roster from "@/lib/server/roster";
import { loadAttendance, loadReport } from "@/lib/server/reports";
import { needsAttention, type AttentionRow } from "@/lib/dashboard";
import { todayIST } from "@/lib/time";
import { saveCentreSettings } from "@/lib/server/settings";
import * as staff from "@/lib/server/staff";
import * as holidays from "@/lib/server/holidays";
import * as reschedule from "@/lib/server/reschedule";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { centres, users } from "@/db/schema";
import { deliverQueued } from "@/lib/server/delivery";
import type { ReportData } from "@/lib/reports";
import type {
  ActionResult,
  AppState,
  BatchInput,
  BatchParentLinks,
  CentreSettingsInput,
  HolidayInput,
  NewStudentInput,
  RescheduleInput,
  OptIn,
  ParentLinkInfo,
  Role,
  SignupInput,
  StaffInput,
  StaffMember,
} from "@/lib/types";

type Ctx = { userId: string; centreId: string; role: Role };

/** The logged-in user, re-checked against the database so a removed tutor is locked out straight away. */
async function currentUser(): Promise<Ctx | null> {
  const session = await auth();
  const u = session?.user;
  if (!u?.id || !u.centreId) return null;
  // A suspended centre's users are logged out at their next action.
  const [row] = await db
    .select({ role: users.role })
    .from(users)
    .innerJoin(centres, eq(centres.id, users.centreId))
    .where(and(eq(users.id, u.id), eq(users.centreId, u.centreId), isNull(users.disabledAt), eq(centres.status, "active")));
  if (!row) return null;
  return { userId: u.id, centreId: u.centreId, role: row.role === "owner" ? "owner" : "tutor" };
}

const EXPIRED: ActionResult = { error: "Your login has expired. Please log in again.", state: null };
const OWNER_ONLY = "Only the centre owner can do this";

/**
 * Runs a screen action for the logged-in user. Tutors can mark attendance, end or cancel a class and add
 * students; anything that changes setup (batches, imports, archiving, settings, staff) needs `owner: true`.
 */
async function act(fn: (c: Ctx) => Promise<string | void | undefined>, opts: { owner?: boolean } = {}): Promise<ActionResult> {
  const c = await currentUser();
  if (!c) return EXPIRED;
  if (opts.owner && c.role !== "owner") return { error: OWNER_ONLY, state: await loadAppState(c.userId, c.centreId) };
  try {
    const toast = (await fn(c)) ?? undefined;
    // Send any messages this action queued, after the response goes back (so taps stay fast).
    after(() => deliverQueued({ centreId: c.centreId }).catch((e) => console.error("delivery failed", e)));
    return { toast, state: await loadAppState(c.userId, c.centreId) };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message, state: await loadAppState(c.userId, c.centreId) };
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function getState(): Promise<AppState> {
  const c = await currentUser();
  return c ? loadAppState(c.userId, c.centreId) : null;
}

// ---------- accounts ----------

async function signInAndLoad(loginId: string, password: string): Promise<ActionResult> {
  try {
    await signIn("credentials", { loginId, password, redirect: false });
  } catch (e) {
    if (e instanceof CredentialsSignin && e.code === "locked") {
      return { error: "Too many wrong attempts. Please wait 15 minutes and try again." };
    }
    if (e instanceof CredentialsSignin && e.code === "suspended") {
      return { error: "This centre's account is paused. Please contact Present Teacher support." };
    }
    if (e instanceof AuthError) return { error: "Wrong email/mobile number or password" };
    throw e;
  }
  // The new login cookie only applies from the next request, so the screen calls getState() next.
  return {};
}

export async function loginAction(loginId: string, password: string): Promise<ActionResult> {
  return signInAndLoad(loginId, password);
}

export async function signupAction(input: SignupInput): Promise<ActionResult> {
  try {
    await createAccount(input);
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  return signInAndLoad(input.loginId, input.password);
}

export async function loginDemoAction(): Promise<ActionResult> {
  await ensureDemoAccount();
  return signInAndLoad(DEMO_EMAIL, DEMO_PASSWORD);
}

// ---------- forgotten and changed passwords ----------

/**
 * The address reset links point to. Uses the configured site address when hosted (APP_URL, or URL which
 * Netlify sets), never the request's own headers, so a forged request can't make the email link elsewhere.
 */
async function siteUrl(): Promise<string> {
  const configured = process.env.APP_URL || process.env.URL;
  if (configured) return configured;
  if (process.env.NODE_ENV === "development") {
    const h = await headers();
    return h.get("origin") ?? `http://${h.get("host")}`;
  }
  throw new Error("APP_URL is not set");
}

export async function requestPasswordResetAction(email: string): Promise<ActionResult> {
  try {
    await requestPasswordReset(email, await siteUrl());
    return {};
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[password reset]", e);
    return { error: "Couldn't send the email. Please try again in a few minutes." };
  }
}

export async function checkResetTokenAction(token: string): Promise<boolean> {
  return !!(await checkResetToken(token));
}

/** Sets the new password, then logs straight in with it. */
export async function resetPasswordAction(token: string, password: string): Promise<ActionResult> {
  let loginId: string;
  try {
    loginId = await resetPassword(token, password);
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  return signInAndLoad(loginId, password);
}

export async function changePasswordAction(currentPassword: string, newPassword: string) {
  return act(({ userId }) => changePassword(userId, currentPassword, newPassword));
}
export async function changeEmailAction(email: string, currentPassword: string) {
  return act(({ userId }) => changeEmail(userId, email, currentPassword));
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirect: false });
}

export async function loadSampleDataAction(): Promise<ActionResult> {
  return act(async ({ centreId }) => {
    if (await centreHasBatches(centreId)) throw new UserError("Sample data can only be added to an empty centre");
    await seedSampleData(centreId);
    return "Sample batches and students added";
  }, { owner: true });
}

// ---------- marking ----------

export async function markInAction(batchId: string, studentId: string) {
  return act(({ centreId, userId }) => attendance.markIn(centreId, userId, batchId, studentId));
}
export async function markOutEarlyAction(batchId: string, studentId: string) {
  return act(({ centreId, userId }) => attendance.markOutEarly(centreId, userId, batchId, studentId));
}
export async function undoAction(batchId: string, studentId: string) {
  return act(({ centreId, userId }) => attendance.undo(centreId, userId, batchId, studentId));
}
export async function endClassAction(batchId: string) {
  return act(({ centreId }) => attendance.endClass(centreId, batchId));
}
export async function cancelClassAction(batchId: string) {
  return act(({ centreId }) => attendance.cancelClass(centreId, batchId));
}
export async function reopenClassAction(batchId: string) {
  return act(({ centreId }) => attendance.reopenClass(centreId, batchId));
}
export async function addHolidayAction(input: HolidayInput) {
  return act(({ centreId, userId }) => holidays.addHoliday(centreId, userId, input), { owner: true });
}
export async function rescheduleClassAction(input: RescheduleInput) {
  return act(({ centreId }) => reschedule.rescheduleClass(centreId, input), { owner: true });
}
export async function undoRescheduleAction(batchId: string, date: string) {
  return act(({ centreId }) => reschedule.undoReschedule(centreId, batchId, date), { owner: true });
}
export async function removeHolidayAction(holidayId: string) {
  return act(({ centreId }) => holidays.removeHoliday(centreId, holidayId), { owner: true });
}

/** Called every 30 seconds while the app is open. The real scheduler will run this for all centres. */
export async function tickAction(): Promise<ActionResult | null> {
  const c = await currentUser();
  if (!c) return null;
  const n = await attendance.runNotArrived(c.centreId);
  // Also retries anything that failed to send earlier.
  await deliverQueued({ centreId: c.centreId }).catch((e) => console.error("delivery failed", e));
  if (!n) return { state: await loadAppState(c.userId, c.centreId) };
  return { toast: `Not arrived alert queued for ${n} parent${n === 1 ? "" : "s"}`, state: await loadAppState(c.userId, c.centreId) };
}

// ---------- students and batches ----------

/** Adds a student; with markInBatchId, also marks them In for today's class in that batch. */
export async function addStudentAction(input: NewStudentInput, markInBatchId?: string) {
  return act(async ({ centreId, userId }) => {
    const { id, message } = await roster.addStudent(centreId, userId, {
      ...input,
      batchIds: markInBatchId && !input.batchIds.includes(markInBatchId) ? [...input.batchIds, markInBatchId] : input.batchIds,
    });
    if (!markInBatchId) return message;
    await attendance.markIn(centreId, userId, markInBatchId, id);
    return `${input.name.trim()} added and marked In. Share the Telegram link with the parent`;
  });
}
export async function importStudentsAction(csv: string, parentPermission: boolean) {
  return act(({ centreId, userId }) => roster.importStudents(centreId, userId, csv, parentPermission), { owner: true });
}
export async function setStudentBatchesAction(studentId: string, batchIds: string[]) {
  return act(({ centreId }) => roster.setStudentBatches(centreId, studentId, batchIds), { owner: true });
}
export async function setOptInAction(studentId: string, optIn: OptIn) {
  return act(({ centreId }) => roster.setOptIn(centreId, studentId, optIn), { owner: true });
}
export async function archiveStudentAction(studentId: string) {
  return act(({ centreId }) => roster.archiveStudent(centreId, studentId), { owner: true });
}
export async function saveBatchAction(input: BatchInput) {
  return act(({ centreId }) => roster.saveBatch(centreId, input), { owner: true });
}
export async function archiveBatchAction(batchId: string) {
  return act(({ centreId }) => roster.archiveBatch(centreId, batchId), { owner: true });
}

// ---------- settings ----------

export async function saveSettingsAction(input: CentreSettingsInput) {
  return act(({ centreId }) => saveCentreSettings(centreId, input), { owner: true });
}

// ---------- staff ----------

export async function getStaffAction(): Promise<{ data?: StaffMember[]; error?: string }> {
  const c = await currentUser();
  if (!c) return { error: "Your login has expired. Please log in again." };
  if (c.role !== "owner") return { error: OWNER_ONLY };
  return { data: await staff.listStaff(c.centreId) };
}
export async function addTutorAction(input: StaffInput) {
  return act(({ centreId }) => staff.addTutor(centreId, input), { owner: true });
}
export async function resetTutorPasswordAction(userId: string, password: string) {
  return act(({ centreId }) => staff.resetTutorPassword(centreId, userId, password), { owner: true });
}
export async function removeTutorAction(userId: string) {
  return act(({ centreId }) => staff.removeTutor(centreId, userId), { owner: true });
}

// ---------- reports ----------

/** The owner's "Needs attention" list: students missing 3+ of their last 5 classes (looks back 45 days). */
export async function getAttentionAction(): Promise<{ data?: AttentionRow[]; error?: string }> {
  const c = await currentUser();
  if (!c) return { error: "Your login has expired. Please log in again." };
  if (c.role !== "owner") return { error: OWNER_ONLY };
  try {
    const today = todayIST();
    const from = todayIST(new Date(Date.now() - 45 * 86_400_000));
    return { data: needsAttention(await loadAttendance(c.centreId, from, today), today) };
  } catch (e) {
    console.error(e);
    return { error: "Couldn't load this list. Please try again." };
  }
}

export async function getReportAction(month: string): Promise<{ data?: ReportData; error?: string }> {
  const c = await currentUser();
  if (!c) return { error: "Your login has expired. Please log in again." };
  try {
    return { data: await loadReport(c.centreId, month) };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "Couldn't load the report. Please try again." };
  }
}

// ---------- parents on Telegram ----------

export async function getParentLinkAction(studentId: string): Promise<{ data?: ParentLinkInfo; error?: string }> {
  const c = await currentUser();
  if (!c) return { error: "Your login has expired. Please log in again." };
  try {
    return { data: await roster.getParentLink(c.centreId, studentId) };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
}

export async function getBatchParentLinksAction(batchId: string): Promise<{ data?: BatchParentLinks; error?: string }> {
  const c = await currentUser();
  if (!c) return { error: "Your login has expired. Please log in again." };
  try {
    return { data: await roster.getBatchParentLinks(c.centreId, batchId) };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
}

export async function resetParentLinkAction(studentId: string) {
  return act(({ centreId }) => roster.resetParentLink(centreId, studentId), { owner: true });
}

export async function disconnectParentsAction(studentId: string) {
  return act(({ centreId }) => roster.disconnectParents(centreId, studentId), { owner: true });
}
