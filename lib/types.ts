export type Lang = "en" | "hi" | "both";
export type OptIn = "pending" | "confirmed" | "opted_out" | "no_whatsapp";
export type AlertKey = "arrived" | "not_arrived" | "left_early" | "class_ended";
export type TemplateName = AlertKey | "opt_in" | "correction";

export type Account = {
  id: string;
  name: string;
  email: string | null; // lowercase
  phone: string | null; // E.164
  passwordHash: string;
};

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
};

export type AttendanceEvent = {
  id: string;
  studentId: string;
  type: "in" | "out_early" | "undo";
  at: string; // ISO time
  messageSent: boolean;
};

export type Session = {
  batchId: string;
  date: string; // YYYY-MM-DD (IST)
  status: "scheduled" | "cancelled" | "ended";
  endedAt: string | null;
  notArrivedSent: boolean;
  events: AttendanceEvent[];
};

export type OutMessage = {
  id: string;
  at: string;
  template: TemplateName;
  studentName: string;
  toPhone: string;
  text: string;
};

/** Everything that belongs to one coaching centre. */
export type CentreData = {
  centre: Centre;
  batches: Batch[];
  students: Student[];
  sessions: Record<string, Session>; // key: `${batchId}:${date}`
  messages: OutMessage[];
};
