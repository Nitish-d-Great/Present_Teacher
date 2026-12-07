"use client";

/**
 * Demo data store: keeps everything in this browser (localStorage) so the screens can be
 * tried without a database or WhatsApp account. Messages are written to an in-app log
 * instead of being sent. Will be replaced by API calls once Neon and Meta are set up.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import bcrypt from "bcryptjs";
import type { Account, AlertKey, Batch, CentreData, Lang, OptIn, Session, Student, TemplateName } from "./types";
import { canUndo, classEndedRecipients, notArrivedDue, sessionKey, studentMark } from "./attendance";
import { dayOfWeekIST, formatClock, formatHM, minutesNowIST, todayIST } from "./time";
import { renderMessage, TEMPLATE_LABELS, type TemplateVars } from "./templates";
import { normalizeIndianMobile, planStudentImport, studentKey, type ImportPlan } from "./studentImport";
import { parseLoginId, passwordProblem } from "./validation";
import { emptyCentreData, newCentre, sampleBatches, sampleStudents } from "./sampleData";

const STORAGE_KEY = "present-teacher-demo-v1";
const DEMO_EMAIL = "demo@presentteacher.app";
export const DEMO_PASSWORD = "demo1234";

type Persisted = { accounts: Account[]; currentAccountId: string | null; data: Record<string, CentreData> };
const EMPTY: Persisted = { accounts: [], currentAccountId: null, data: {} };

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ---------- helpers that work on a draft copy of one centre's data ----------

function getSession(d: CentreData, batchId: string, date: string): Session {
  const key = sessionKey(batchId, date);
  d.sessions[key] ??= { batchId, date, status: "scheduled", endedAt: null, notArrivedSent: false, events: [] };
  return d.sessions[key];
}

/** "Sends" a WhatsApp template to a student's parent(s). Returns false if it was not allowed. */
function sendToParent(d: CentreData, template: TemplateName, student: Student, vars: Omit<TemplateVars, "centre">, now: Date): boolean {
  if (template in d.centre.alerts && !d.centre.alerts[template as AlertKey]) return false;
  const allowed = template === "opt_in" ? student.optIn === "pending" : student.optIn === "confirmed";
  if (!allowed) return false;
  const text = renderMessage(template, d.centre.language, { centre: d.centre.name, student: student.name, ...vars });
  for (const phone of [student.parentPhone, student.parentPhone2]) {
    if (!phone) continue;
    d.messages.unshift({ id: uid(), at: now.toISOString(), template, studentName: student.name, toPhone: phone, text });
  }
  return true;
}

function sentNote(sent: boolean, template: TemplateName, student: Student): string {
  if (sent) return `${TEMPLATE_LABELS[template]} message sent to ${student.parentName ?? "parent"}`;
  if (student.optIn !== "confirmed") return "Saved. No WhatsApp: parent hasn't opted in";
  return "Saved. This alert is switched off";
}

// ---------- context ----------

export type NewStudentInput = {
  name: string;
  parentName: string;
  parentPhone: string;
  parentPhone2: string;
  batchIds: string[];
};

export type ImportPreview = ImportPlan & { unknownBatches: string[] };

type Store = ReturnType<typeof useStoreValue>;
const StoreContext = createContext<Store | null>(null);

function useStoreValue() {
  const [state, setState] = useState<Persisted>(EMPTY);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const ref = useRef<Persisted>(EMPTY);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        ref.current = JSON.parse(raw) as Persisted;
        setState(ref.current);
      }
    } catch {
      // storage blocked or corrupt: start empty
    }
    setReady(true);
  }, []);

  const commit = useCallback((next: Persisted) => {
    ref.current = next;
    setState(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // storage full or blocked: keep working in memory
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  }, []);

  /** Runs `fn` on a copy of the signed-in centre's data and saves the result. */
  const mutate = useCallback(
    <T,>(fn: (d: CentreData, now: Date) => T): T => {
      const s = ref.current;
      const id = s.currentAccountId;
      if (!id || !s.data[id]) throw new Error("Not signed in");
      const draft = structuredClone(s.data[id]);
      const result = fn(draft, new Date());
      commit({ ...s, data: { ...s.data, [id]: draft } });
      return result;
    },
    [commit],
  );

  const account = state.accounts.find((a) => a.id === state.currentAccountId) ?? null;
  const data = account ? (state.data[account.id] ?? null) : null;

  // ----- accounts -----

  const signup = useCallback(
    async (input: { name: string; loginId: string; password: string; centreName: string; city: string; language: Lang }) => {
      const id = parseLoginId(input.loginId);
      if (!input.name.trim()) return "Enter your name";
      if (!id) return "Enter a valid email or 10-digit mobile number";
      const pwProblem = passwordProblem(input.password);
      if (pwProblem) return pwProblem;
      if (!input.centreName.trim()) return "Enter your coaching centre's name";
      const s = ref.current;
      if (s.accounts.some((a) => a.email === id.value || a.phone === id.value)) {
        return `An account with this ${id.kind === "email" ? "email" : "mobile number"} already exists. Log in instead.`;
      }
      const acc: Account = {
        id: uid(),
        name: input.name.trim(),
        email: id.kind === "email" ? id.value : null,
        phone: id.kind === "phone" ? id.value : null,
        passwordHash: await bcrypt.hash(input.password, 10),
      };
      const centre = newCentre(input.centreName.trim(), input.city.trim(), input.language);
      commit({
        accounts: [...s.accounts, acc],
        currentAccountId: acc.id,
        data: { ...s.data, [acc.id]: emptyCentreData(centre) },
      });
      return null;
    },
    [commit],
  );

  const login = useCallback(
    async (loginId: string, password: string) => {
      const id = parseLoginId(loginId);
      const s = ref.current;
      const acc = id && s.accounts.find((a) => a.email === id.value || a.phone === id.value);
      // Same message either way, so nobody can probe which accounts exist.
      if (!acc || !(await bcrypt.compare(password, acc.passwordHash))) return "Wrong email/mobile number or password";
      commit({ ...s, currentAccountId: acc.id });
      return null;
    },
    [commit],
  );

  const loginDemo = useCallback(async () => {
    const s = ref.current;
    const existing = s.accounts.find((a) => a.email === DEMO_EMAIL);
    if (existing) {
      commit({ ...s, currentAccountId: existing.id });
      return;
    }
    const acc: Account = {
      id: uid(),
      name: "Demo Tutor",
      email: DEMO_EMAIL,
      phone: null,
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
    };
    const data = emptyCentreData(newCentre("Sharma Classes", "Kanpur", "both"));
    data.batches = sampleBatches();
    data.students = sampleStudents();
    commit({ accounts: [...s.accounts, acc], currentAccountId: acc.id, data: { ...s.data, [acc.id]: data } });
  }, [commit]);

  const logout = useCallback(() => commit({ ...ref.current, currentAccountId: null }), [commit]);

  const loadSampleData = useCallback(
    () =>
      mutate((d) => {
        d.batches = sampleBatches();
        d.students = sampleStudents();
        d.sessions = {};
      }),
    [mutate],
  );

  // ----- marking -----

  const markIn = useCallback(
    (batchId: string, studentId: string) => {
      const note = mutate((d, now) => {
        const batch = d.batches.find((b) => b.id === batchId)!;
        const student = d.students.find((s) => s.id === studentId)!;
        const session = getSession(d, batchId, todayIST(now));
        if (session.status !== "scheduled" || studentMark(session.events, studentId).status !== "none") return null;
        const sent = sendToParent(d, "arrived", student, { subject: batch.subject, time: formatClock(now) }, now);
        session.events.push({ id: uid(), studentId, type: "in", at: now.toISOString(), messageSent: sent });
        return sentNote(sent, "arrived", student);
      });
      if (note) showToast(note);
    },
    [mutate, showToast],
  );

  const markOutEarly = useCallback(
    (batchId: string, studentId: string) => {
      const note = mutate((d, now) => {
        const batch = d.batches.find((b) => b.id === batchId)!;
        const student = d.students.find((s) => s.id === studentId)!;
        const session = getSession(d, batchId, todayIST(now));
        if (session.status !== "scheduled" || studentMark(session.events, studentId).status !== "in") return null;
        const sent = sendToParent(d, "left_early", student, { subject: batch.subject, time: formatClock(now) }, now);
        session.events.push({ id: uid(), studentId, type: "out_early", at: now.toISOString(), messageSent: sent });
        return sentNote(sent, "left_early", student);
      });
      if (note) showToast(note);
    },
    [mutate, showToast],
  );

  const undo = useCallback(
    (batchId: string, studentId: string) => {
      const note = mutate((d, now) => {
        const student = d.students.find((s) => s.id === studentId)!;
        const session = getSession(d, batchId, todayIST(now));
        const mark = studentMark(session.events, studentId);
        if (session.status !== "scheduled" || !canUndo(mark, now)) return "Undo is only possible within 10 minutes";
        session.events.push({ id: uid(), studentId, type: "undo", at: now.toISOString(), messageSent: false });
        if (mark.event?.messageSent) {
          sendToParent(d, "correction", student, {}, now);
          return `Undone. Correction message sent to ${student.parentName ?? "parent"}`;
        }
        return "Undone";
      });
      showToast(note);
    },
    [mutate, showToast],
  );

  const endClass = useCallback(
    (batchId: string) => {
      const note = mutate((d, now) => {
        const batch = d.batches.find((b) => b.id === batchId)!;
        const session = getSession(d, batchId, todayIST(now));
        if (session.status !== "scheduled") return "Class already closed";
        const ids = d.students.filter((s) => !s.archived && s.batchIds.includes(batchId)).map((s) => s.id);
        let count = 0;
        for (const id of classEndedRecipients(session.events, ids)) {
          const student = d.students.find((s) => s.id === id)!;
          if (sendToParent(d, "class_ended", student, { subject: batch.subject, time: formatClock(now) }, now)) count++;
        }
        session.status = "ended";
        session.endedAt = now.toISOString();
        return `Class ended. ${count} parent${count === 1 ? "" : "s"} notified`;
      });
      showToast(note);
    },
    [mutate, showToast],
  );

  const cancelClass = useCallback(
    (batchId: string) => {
      mutate((d, now) => {
        const session = getSession(d, batchId, todayIST(now));
        if (session.status === "scheduled") session.status = "cancelled";
      });
      showToast("Today's class cancelled. No Not arrived alerts will go out");
    },
    [mutate, showToast],
  );

  // ----- automatic Not arrived alerts (the real app runs this on the server every minute) -----

  useEffect(() => {
    if (!ready) return;
    const check = () => {
      const s = ref.current;
      const d = s.currentAccountId ? s.data[s.currentAccountId] : null;
      if (!d) return;
      const now = new Date();
      const date = todayIST(now);
      const mins = minutesNowIST(now);
      const dow = dayOfWeekIST(now);
      const due = d.batches.filter(
        (b) =>
          !b.archived &&
          b.days.includes(dow) &&
          d.centre.alerts.not_arrived &&
          notArrivedDue(d.sessions[sessionKey(b.id, date)], b, d.centre.notArrivedDelayMin, mins),
      );
      if (!due.length) return;
      const sentCount = mutate((draft, at) => {
        let n = 0;
        for (const batch of due) {
          const session = getSession(draft, batch.id, date);
          session.notArrivedSent = true;
          for (const st of draft.students) {
            if (st.archived || !st.batchIds.includes(batch.id)) continue;
            if (studentMark(session.events, st.id).status !== "none") continue;
            if (sendToParent(draft, "not_arrived", st, { subject: batch.subject, start: formatHM(batch.start) }, at)) n++;
          }
        }
        return n;
      });
      if (sentCount) showToast(`Not arrived alert sent to ${sentCount} parent${sentCount === 1 ? "" : "s"}`);
    };
    check();
    const t = window.setInterval(check, 20_000);
    return () => window.clearInterval(t);
  }, [ready, state.currentAccountId, mutate, showToast]);

  // ----- students -----

  const addStudent = useCallback(
    (input: NewStudentInput): string | null => {
      const name = input.name.trim().replace(/\s+/g, " ");
      if (!name) return "Enter the student's name";
      const phone = normalizeIndianMobile(input.parentPhone);
      if (!phone) return "Enter a valid 10-digit parent mobile number";
      let phone2: string | null = null;
      if (input.parentPhone2.trim()) {
        phone2 = normalizeIndianMobile(input.parentPhone2);
        if (!phone2) return "Second number is not a valid mobile number";
      }
      const d = ref.current.currentAccountId ? ref.current.data[ref.current.currentAccountId] : null;
      const key = studentKey(name, phone);
      if (d?.students.some((s) => !s.archived && studentKey(s.name, s.parentPhone) === key)) {
        return "This student is already added with the same parent number";
      }
      mutate((draft, now) => {
        const student: Student = {
          id: uid(),
          name,
          parentName: input.parentName.trim() || null,
          parentPhone: phone,
          parentPhone2: phone2,
          optIn: "pending",
          batchIds: input.batchIds,
          archived: false,
        };
        draft.students.push(student);
        sendToParent(draft, "opt_in", student, {}, now);
      });
      showToast(`${name} added. Opt-in message sent to parent`);
      return null;
    },
    [mutate, showToast],
  );

  const previewImport = useCallback((csv: string): ImportPreview => {
    const s = ref.current;
    const d = s.currentAccountId ? s.data[s.currentAccountId] : null;
    const existing = (d?.students ?? []).filter((st) => !st.archived);
    const plan = planStudentImport(csv, existing);
    const known = new Set((d?.batches ?? []).filter((b) => !b.archived).map((b) => b.name.toLowerCase()));
    const unknown = new Set<string>();
    for (const row of [...plan.toCreate, ...plan.toUpdate]) {
      for (const b of row.batches) if (!known.has(b.toLowerCase())) unknown.add(b);
    }
    return { ...plan, unknownBatches: [...unknown] };
  }, []);

  const applyImport = useCallback(
    (plan: ImportPreview) => {
      mutate((d, now) => {
        const batchIdByName = new Map(d.batches.filter((b) => !b.archived).map((b) => [b.name.toLowerCase(), b.id]));
        const toIds = (names: string[]) =>
          names.map((n) => batchIdByName.get(n.toLowerCase())).filter((id): id is string => !!id);
        for (const row of plan.toUpdate) {
          const st = d.students.find((s) => s.id === row.studentId);
          if (!st) continue;
          st.parentName = row.parentName ?? st.parentName;
          st.parentPhone2 = row.parentPhone2 ?? st.parentPhone2;
          if (row.batches.length) st.batchIds = toIds(row.batches);
        }
        for (const row of plan.toCreate) {
          const student: Student = {
            id: uid(),
            name: row.name,
            parentName: row.parentName,
            parentPhone: row.parentPhone,
            parentPhone2: row.parentPhone2,
            optIn: "pending",
            batchIds: toIds(row.batches),
            archived: false,
          };
          d.students.push(student);
          sendToParent(d, "opt_in", student, {}, now);
        }
      });
      showToast(`${plan.toCreate.length} added, ${plan.toUpdate.length} updated`);
    },
    [mutate, showToast],
  );

  const setOptIn = useCallback(
    (studentId: string, optIn: OptIn) =>
      mutate((d) => {
        const st = d.students.find((s) => s.id === studentId);
        if (st) st.optIn = optIn;
      }),
    [mutate],
  );

  const archiveStudent = useCallback(
    (studentId: string) =>
      mutate((d) => {
        const st = d.students.find((s) => s.id === studentId);
        if (st) st.archived = true;
      }),
    [mutate],
  );

  // ----- batches -----

  const saveBatch = useCallback(
    (input: Omit<Batch, "id" | "archived"> & { id?: string }): string | null => {
      if (!input.name.trim()) return "Enter a batch name";
      if (!input.subject.trim()) return "Enter the subject";
      if (!input.days.length) return "Pick at least one day";
      if (!input.start || !input.end || input.end <= input.start) return "End time must be after start time";
      mutate((d) => {
        const clean = { ...input, name: input.name.trim(), subject: input.subject.trim(), days: [...input.days].sort() };
        const existing = input.id && d.batches.find((b) => b.id === input.id);
        if (existing) Object.assign(existing, clean);
        else d.batches.push({ ...clean, id: uid(), archived: false });
      });
      showToast(input.id ? "Batch updated" : "Batch created");
      return null;
    },
    [mutate, showToast],
  );

  const archiveBatch = useCallback(
    (batchId: string) =>
      mutate((d) => {
        const b = d.batches.find((x) => x.id === batchId);
        if (b) b.archived = true;
      }),
    [mutate],
  );

  return {
    ready,
    account,
    data,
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
    addStudent,
    previewImport,
    applyImport,
    setOptIn,
    archiveStudent,
    saveBatch,
    archiveBatch,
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
