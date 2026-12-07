// All times in the app are India time (IST), whatever the phone's own setting.
const TZ = "Asia/Kolkata";
const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function istParts(d: Date) {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  return Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
}

export function todayIST(d = new Date()): string {
  const p = istParts(d);
  return `${p.year}-${p.month}-${p.day}`;
}

export function dayOfWeekIST(d = new Date()): number {
  return WEEKDAYS[istParts(d).weekday];
}

export function minutesNowIST(d = new Date()): number {
  const p = istParts(d);
  return Number(p.hour) * 60 + Number(p.minute);
}

/** "16:30" → 990 */
export function toMinutes(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

/** "16:30" → "4:30 PM" */
export function formatHM(hm: string): string {
  const [h, m] = hm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** A moment in time → "4:05 PM" in IST */
export function formatClock(d: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(typeof d === "string" ? new Date(d) : d)
    .toUpperCase();
}

/** "Monday, 7 December" */
export function formatLongDate(d = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
}
