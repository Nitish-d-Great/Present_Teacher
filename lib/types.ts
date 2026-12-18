export type Lang = "en" | "hi" | "both";
export type OptIn = "pending" | "confirmed" | "opted_out" | "no_whatsapp";
export type AlertKey = "arrived" | "not_arrived" | "left_early" | "class_ended" | "class_cancelled";
export type TemplateName = AlertKey | "opt_in" | "correction" | "cancel_undone" | "end_undone" | "holiday" | "holiday_undone" | "rescheduled" | "reschedule_undone";

/** The signed-in tutor, as the screens see it (never includes the password hash). */
export type Role = "owner" | "tutor";

export type ClientAccount = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  /** On the Present Teacher team (can open /admin). */
  isAdmin?: boolean;
};

/** Someone who can log in to a centre, as the owner's Staff list shows them. */
export type StaffMember = { id: string; name: string; email: string | null; phone: string | null; role: Role };
export type StaffInput = { name: string; loginId: string; password: string };

export type Centre = {
  name: string;
  city: string;
  language: Lang;
  notArrivedDelayMin: number;
  alerts: Record<AlertKey, boolean>;
};

export type Batch = {
  id: string;
  name: string;
  subject: string;
  days: number[]; // 0 = Sunday … 6 = Saturday
  start: string; // "16:00" (IST)
  end: string; // "17:30" (IST)
  archived: boolean;
};

export type Student = {
  id: string;
  name: string;
  parentName: string | null;
  parentPhone: string; // E.164
  parentPhone2: string | null;
  optIn: OptIn;
  batchIds: string[];
  archived: boolean;
  linkedParents: number; // parents connected on Telegram (and not stopped)
};

export type AttendanceEvent = {
  id: string;
  studentId: string;
  type: "in" | "out_early" | "undo";
  at: string; // ISO time
  messageSent: boolean;
  by?: string | null; // id of the staff member who made the mark
};

export type Session = {
  batchId: string;
  date: string; // YYYY-MM-DD (IST)
  status: "scheduled" | "cancelled" | "ended";
  endedAt: string | null;
  notArrivedSent: boolean;
  events: AttendanceEvent[];
  /** A one-off time for this day ("HH:MM"); absent or null = the batch's usual time. */
  start?: string | null;
  end?: string | null;
  rescheduledAt?: string | null;
};

export type RescheduleInput = {
  batchId: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string;
  notifyParents: boolean;
};

export type OutMessage = {
  id: string;
  at: string;
  template: TemplateName;
  studentName: string;
  channel: string;
  to: string; // parent's Telegram name or phone
  text: string;
  status: "queued" | "sent" | "delivered" | "read" | "failed";
  error: string | null;
};

/** What the Students screen shows to help a parent connect on Telegram. */
export type ParentLinkInfo = {
  url: string | null; // null when the Telegram bot isn't set up
  parents: { name: string | null; active: boolean; linkedAt: string }[];
};

/** Each student's personal Telegram link for a batch, for connecting a whole class at once. */
export type BatchParentLinks = {
  batchId: string;
  links: Record<string, string>; // student id → link (empty when Telegram isn't set up)
};

/** A day with no class, for one batch or (batchId null) the whole centre. */
export type Holiday = {
  id: string;
  date: string; // YYYY-MM-DD
  batchId: string | null;
  reason: string | null;
  createdAt: string;
};

export type HolidayInput = {
  date: string;
  batchId: string | null;
  reason: string;
  notifyParents: boolean;
};

/** Everything that belongs to one coaching centre (today's sessions and recent messages only). */
export type CentreData = {
  centre: Centre;
  batches: Batch[];
  students: Student[];
  sessions: Record<string, Session>; // key: `${batchId}:${date}`
  messages: OutMessage[];
  staffNames: Record<string, string>; // user id → name, to show who made each mark (includes removed staff)
  holidays: Holiday[]; // today and later
};

export type AppState = { account: ClientAccount; data: CentreData } | null;

export type NewStudentInput = {
  name: string;
  parentName: string;
  parentPhone: string;
  parentPhone2: string;
  batchIds: string[];
  /** The person adding confirms the centre has the parents' permission. */
  parentPermission: boolean;
};

/** What the owner can change on the Settings screen. */
export type CentreSettingsInput = Pick<Centre, "name" | "city" | "language" | "notArrivedDelayMin" | "alerts">;

export const NOT_ARRIVED_DELAYS = [5, 10, 15, 20, 30] as const;

export type BatchInput = Omit<Batch, "id" | "archived"> & { id?: string };

export type SignupInput = {
  name: string;
  loginId: string;
  password: string;
  centreName: string;
  city: string;
  language: Lang;
  /** Ticked "I agree to the Terms of Use and Privacy Policy". */
  acceptTerms: boolean;
};

/** What every server action returns: a message to show, and the fresh state. */
export type ActionResult = { error?: string; toast?: string; state?: AppState };
