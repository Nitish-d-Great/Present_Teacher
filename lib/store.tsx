"use client";

/**
 * Screen-side data store. All data lives on the server (Neon); every action calls a server
 * action and replaces the local copy with the fresh state it returns.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as actions from "@/app/actions";
import { planStudentImport, type ImportPlan } from "./studentImport";
import type { ActionResult, AppState, BatchInput, CentreSettingsInput, HolidayInput, RescheduleInput, NewStudentInput, OptIn, SignupInput, StaffInput } from "./types";

export type ImportPreview = ImportPlan & { unknownBatches: string[] };
export type { NewStudentInput };

type Store = ReturnType<typeof useStoreValue>;
const StoreContext = createContext<Store | null>(null);

function useStoreValue() {
  const [state, setState] = useState<AppState>(null);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const inFlight = useRef(new Set<string>());

  const refresh = useCallback(async () => {
    setState(await actions.getState());
  }, []);

  useEffect(() => {
    actions
      .getState()
      .then(setState)
      .catch(() => setState(null))
      .finally(() => setReady(true));
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  }, []);

  /** Applies a result: new state, then a toast (or the error as a toast). */
  const apply = useCallback(
    (r: ActionResult) => {
      if (r.state !== undefined) setState(r.state);
      const msg = r.error ?? r.toast;
      if (msg) showToast(msg);
    },
    [showToast],
  );

  /** Runs an action once at a time per key, so a double tap doesn't send two requests. */
  const once = useCallback(
    async (key: string, run: () => Promise<ActionResult>) => {
      if (inFlight.current.has(key)) return;
      inFlight.current.add(key);
      try {
        apply(await run());
      } catch {
        showToast("No connection to the server. Please try again.");
      } finally {
        inFlight.current.delete(key);
      }
    },
    [apply, showToast],
  );

  /** For forms: returns the error to show inline instead of a toast. */
  const formAction = useCallback(
    async (run: () => Promise<ActionResult>): Promise<string | null> => {
      try {
        const r = await run();
        if (r.error) {
          if (r.state !== undefined) setState(r.state);
          return r.error;
        }
        apply(r);
        return null;
      } catch {
        return "No connection to the server. Please try again.";
      }
    },
    [apply],
  );

  // ----- accounts -----

  const afterLogin = useCallback(
    async (r: ActionResult) => {
      if (r.error) return r.error;
      await refresh();
      return null;
    },
    [refresh],
  );

  const signup = useCallback(async (input: SignupInput) => afterLogin(await actions.signupAction(input)), [afterLogin]);
  const login = useCallback(
    async (loginId: string, password: string) => afterLogin(await actions.loginAction(loginId, password)),
    [afterLogin],
  );
  const loginDemo = useCallback(async () => afterLogin(await actions.loginDemoAction()), [afterLogin]);
  const resetPassword = useCallback(
    async (token: string, password: string) => afterLogin(await actions.resetPasswordAction(token, password)),
    [afterLogin],
  );
  const changePassword = useCallback(
    (current: string, next: string) => formAction(() => actions.changePasswordAction(current, next)),
    [formAction],
  );
  const changeEmail = useCallback(
    (email: string, current: string) => formAction(() => actions.changeEmailAction(email, current)),
    [formAction],
  );
  const logout = useCallback(async () => {
    await actions.logoutAction();
    setState(null);
  }, []);
  const loadSampleData = useCallback(() => once("sample", actions.loadSampleDataAction), [once]);

  // ----- marking -----

  const markIn = useCallback((b: string, s: string) => once(`mark:${s}`, () => actions.markInAction(b, s)), [once]);
  const markOutEarly = useCallback((b: string, s: string) => once(`mark:${s}`, () => actions.markOutEarlyAction(b, s)), [once]);
  const undo = useCallback((b: string, s: string) => once(`mark:${s}`, () => actions.undoAction(b, s)), [once]);
  const endClass = useCallback((b: string) => once(`end:${b}`, () => actions.endClassAction(b)), [once]);
  const cancelClass = useCallback((b: string) => once(`end:${b}`, () => actions.cancelClassAction(b)), [once]);
  const reopenClass = useCallback((b: string) => once(`end:${b}`, () => actions.reopenClassAction(b)), [once]);

  // ----- holidays (owner) -----
  const addHoliday = useCallback((input: HolidayInput) => formAction(() => actions.addHolidayAction(input)), [formAction]);
  const removeHoliday = useCallback((id: string) => once(`holiday:${id}`, () => actions.removeHolidayAction(id)), [once]);
  const rescheduleClass = useCallback((input: RescheduleInput) => formAction(() => actions.rescheduleClassAction(input)), [formAction]);
  const undoReschedule = useCallback(
    (batchId: string, date: string) => once(`move:${batchId}:${date}`, () => actions.undoRescheduleAction(batchId, date)),
    [once],
  );

  // Not arrived alerts, checked while the app is open (a server scheduler will do this for all centres).
  const signedIn = !!state;
  const check = useCallback(async () => {
    try {
      const r = await actions.tickAction();
      if (r) apply(r);
    } catch {
      // offline: try again next time
    }
  }, [apply]);
  useEffect(() => {
    if (!signedIn) return;
    check();
    const t = window.setInterval(check, 30_000);
    return () => window.clearInterval(t);
  }, [signedIn, check]);

  // ----- students -----

  const addStudent = useCallback(
    (input: NewStudentInput, markInBatchId?: string) => formAction(() => actions.addStudentAction(input, markInBatchId)),
    [formAction],
  );

  const previewImport = useCallback(
    (csv: string): ImportPreview => {
      const d = state?.data;
      const plan = planStudentImport(csv, (d?.students ?? []).filter((s) => !s.archived));
      const known = new Set((d?.batches ?? []).filter((b) => !b.archived).map((b) => b.name.toLowerCase()));
      const unknown = new Set<string>();
      for (const row of [...plan.toCreate, ...plan.toUpdate]) {
        for (const b of row.batches) if (!known.has(b.toLowerCase())) unknown.add(b);
      }
      return { ...plan, unknownBatches: [...unknown] };
    },
    [state],
  );

  // The server re-checks the file itself; the preview is only for showing the tutor what will happen.
  const applyImport = useCallback(
    (csv: string, parentPermission: boolean) => once("import", () => actions.importStudentsAction(csv, parentPermission)),
    [once],
  );
  const setStudentBatches = useCallback(
    (id: string, batchIds: string[]) => formAction(() => actions.setStudentBatchesAction(id, batchIds)),
    [formAction],
  );
  const setOptIn = useCallback((id: string, optIn: OptIn) => once(`optin:${id}`, () => actions.setOptInAction(id, optIn)), [once]);
  const resetParentLink = useCallback((id: string) => once(`link:${id}`, () => actions.resetParentLinkAction(id)), [once]);
  const disconnectParents = useCallback((id: string) => once(`link:${id}`, () => actions.disconnectParentsAction(id)), [once]);
  const archiveStudent = useCallback((id: string) => once(`archive:${id}`, () => actions.archiveStudentAction(id)), [once]);

  // ----- batches -----

  const saveBatch = useCallback((input: BatchInput) => formAction(() => actions.saveBatchAction(input)), [formAction]);
  const archiveBatch = useCallback((id: string) => once(`archive:${id}`, () => actions.archiveBatchAction(id)), [once]);

  // ----- settings -----

  const saveSettings = useCallback((input: CentreSettingsInput) => formAction(() => actions.saveSettingsAction(input)), [formAction]);

  // ----- staff (owner only) -----

  const addTutor = useCallback((input: StaffInput) => formAction(() => actions.addTutorAction(input)), [formAction]);
  const resetTutorPassword = useCallback(
    (id: string, password: string) => formAction(() => actions.resetTutorPasswordAction(id, password)),
    [formAction],
  );
  const removeTutor = useCallback((id: string) => formAction(() => actions.removeTutorAction(id)), [formAction]);

  return {
    ready,
    account: state?.account ?? null,
    data: state?.data ?? null,
    toast,
    signup,
    login,
    loginDemo,
    logout,
    loadSampleData,
    markIn,
    markOutEarly,
    undo,
    endClass,
    cancelClass,
    reopenClass,
    addHoliday,
    removeHoliday,
    rescheduleClass,
    setStudentBatches,
    undoReschedule,
    /** Sends anything now due (e.g. the moment a class's 2-minute undo window ends). */
    sendDueNow: check,
    addStudent,
    previewImport,
    applyImport,
    setOptIn,
    resetParentLink,
    disconnectParents,
    refresh,
    archiveStudent,
    saveBatch,
    archiveBatch,
    saveSettings,
    resetPassword,
    changePassword,
    changeEmail,
    addTutor,
    resetTutorPassword,
    removeTutor,
    isOwner: state?.account.role === "owner",
  };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const value = useStoreValue();
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
