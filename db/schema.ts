import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
  date,
  time,
  numeric,
  primaryKey,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";

export const languageEnum = pgEnum("language", ["en", "hi", "both"]);
export const planEnum = pgEnum("plan", ["trial", "paid"]);
export const centreStatusEnum = pgEnum("centre_status", ["active", "suspended"]);
export const roleEnum = pgEnum("role", ["owner", "tutor", "admin"]);
export const optInEnum = pgEnum("opt_in_status", [
  "pending",
  "confirmed",
  "opted_out",
  "no_whatsapp",
]);
export const sessionStatusEnum = pgEnum("session_status", [
  "scheduled",
  "cancelled",
  "ended",
]);
export const eventTypeEnum = pgEnum("event_type", ["in", "out_early", "undo"]);
export const messageStatusEnum = pgEnum("message_status", [
  "queued",
  "sent",
  "delivered",
  "read",
  "failed",
]);

export const centres = pgTable("centres", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  city: text("city"),
  language: languageEnum("language").notNull().default("en"),
  notArrivedDelayMin: integer("not_arrived_delay_min").notNull().default(15),
  // e.g. { arrived: true, not_arrived: true, left_early: true, class_ended: true }
  alertsEnabled: jsonb("alerts_enabled").$type<Record<string, boolean>>(),
  plan: planEnum("plan").notNull().default("trial"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  status: centreStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  centreId: uuid("centre_id").references(() => centres.id),
  // Login: email OR mobile number (E.164), plus password. At least one identifier is required.
  email: text("email").unique(), // stored lowercase
  phone: text("phone").unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  role: roleEnum("role").notNull().default("owner"),
  totpSecret: text("totp_secret"), // admin only
  // Set when the owner removes a staff member: they can't log in any more, but their past marks keep their name.
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  // When this person ticked "I agree to the Terms of Use and Privacy Policy" (owners, at sign-up).
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("users_email_or_phone", sql`${t.email} IS NOT NULL OR ${t.phone} IS NOT NULL`),
]);

export const batches = pgTable("batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  centreId: uuid("centre_id").notNull().references(() => centres.id),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  daysOfWeek: integer("days_of_week").array().notNull(), // 0 = Sunday … 6 = Saturday
  startTime: time("start_time").notNull(),
  endTime: time("end_time").notNull(),
  archived: boolean("archived").notNull().default(false),
});

export const students = pgTable(
  "students",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    centreId: uuid("centre_id").notNull().references(() => centres.id),
    name: text("name").notNull(),
    parentName: text("parent_name"),
    parentPhone: text("parent_phone").notNull(), // E.164, e.g. +919876543210
    parentPhone2: text("parent_phone_2"),
    optInStatus: optInEnum("opt_in_status").notNull().default("pending"),
    optInAt: timestamp("opt_in_at", { withTimezone: true }),
    telegramCode: text("telegram_code").unique(), // used in the parent's t.me/<bot>?start=<code> link
    // When the centre confirmed it has the parents' permission to add this student, and who confirmed it.
    permissionAt: timestamp("permission_at", { withTimezone: true }),
    permissionBy: uuid("permission_by").references(() => users.id),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("students_centre_phone_idx").on(t.centreId, t.parentPhone)],
);

export const batchStudents = pgTable(
  "batch_students",
  {
    batchId: uuid("batch_id").notNull().references(() => batches.id),
    studentId: uuid("student_id").notNull().references(() => students.id),
    // The day they joined this batch (IST). Null = since the student was added.
    joinedOn: date("joined_on"),
  },
  (t) => [primaryKey({ columns: [t.batchId, t.studentId] })],
);

/**
 * Batches a student used to be in. When a student leaves a batch (moved to another, or moved up a class),
 * the row leaves batch_students and is kept here, so reports for those days still count them.
 */
export const batchHistory = pgTable(
  "batch_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    batchId: uuid("batch_id").notNull().references(() => batches.id),
    studentId: uuid("student_id").notNull().references(() => students.id),
    joinedOn: date("joined_on"), // null = since the student was added
    leftOn: date("left_on").notNull(), // first day they were no longer in the batch
  },
  (t) => [index("batch_history_student_idx").on(t.studentId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    batchId: uuid("batch_id").notNull().references(() => batches.id),
    date: date("date").notNull(),
    status: sessionStatusEnum("status").notNull().default("scheduled"),
    // When the class was ended or cancelled. Its "class ended/cancelled" messages carry the same created_at.
    endedAt: timestamp("ended_at", { withTimezone: true }),
    notArrivedSent: boolean("not_arrived_sent").notNull().default(false),
    // A one-off time change for this day (null = the batch's usual time).
    startTime: time("start_time"),
    endTime: time("end_time"),
    // When the time was changed. Its "class moved" messages carry the same created_at.
    rescheduledAt: timestamp("rescheduled_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("sessions_batch_date_idx").on(t.batchId, t.date)],
);

export const attendanceEvents = pgTable(
  "attendance_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id").notNull().references(() => sessions.id),
    studentId: uuid("student_id").notNull().references(() => students.id),
    type: eventTypeEnum("type").notNull(),
    eventTime: timestamp("event_time", { withTimezone: true }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    recordedBy: uuid("recorded_by").references(() => users.id),
    clientEventId: text("client_event_id").notNull().unique(), // makes offline retries safe
    messageSent: boolean("message_sent").notNull().default(false), // decides whether Undo sends a Correction
  },
  (t) => [index("attendance_session_student_idx").on(t.sessionId, t.studentId)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    centreId: uuid("centre_id").notNull().references(() => centres.id),
    studentId: uuid("student_id").references(() => students.id),
    template: text("template").notNull(),
    language: text("language").notNull(),
    channel: text("channel").notNull().default("whatsapp"), // "telegram" | "whatsapp"
    toPhone: text("to_phone"), // WhatsApp recipient
    toChatId: text("to_chat_id"), // Telegram recipient
    toLabel: text("to_label"), // who it went to, for the message log (e.g. parent's Telegram name)
    body: text("body").notNull(), // the exact text the parent receives
    providerMessageId: text("wa_message_id"), // id returned by Telegram/WhatsApp
    status: messageStatusEnum("status").notNull().default("queued"),
    error: text("error"),
    costInr: numeric("cost_inr", { precision: 8, scale: 3 }),
    attempts: integer("attempts").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("messages_wa_id_idx").on(t.providerMessageId), index("messages_status_idx").on(t.status)],
);

/** A parent's messaging account linked to a student (both parents can link to the same student). */
export const parentLinks = pgTable(
  "parent_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id").notNull().references(() => students.id),
    channel: text("channel").notNull().default("telegram"),
    chatId: text("chat_id").notNull(),
    name: text("name"), // the parent's name as shown on Telegram
    active: boolean("active").notNull().default(true), // false after /stop
    // When the parent tapped "I agree" in the bot. Null for parents who connected before the consent step existed.
    consentAt: timestamp("consent_at", { withTimezone: true }),
    linkedAt: timestamp("linked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("parent_links_unique").on(t.studentId, t.channel, t.chatId), index("parent_links_chat_idx").on(t.chatId)],
);

/** Failed login counter per email/mobile, used to lock out password guessing. */
export const loginAttempts = pgTable("login_attempts", {
  identifier: text("identifier").primaryKey(),
  failures: integer("failures").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

/**
 * A day off: no class for one batch (batchId) or for the whole centre (batchId null).
 * Parents are told once when it's added; their messages carry the same created_at, so removing it finds them.
 */
export const holidays = pgTable(
  "holidays",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    centreId: uuid("centre_id").notNull().references(() => centres.id),
    date: date("date").notNull(),
    batchId: uuid("batch_id").references(() => batches.id),
    reason: text("reason"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("holidays_centre_date_idx").on(t.centreId, t.date)],
);
