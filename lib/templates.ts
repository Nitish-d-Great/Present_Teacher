import type { Lang, TemplateName } from "./types";

export type TemplateVars = {
  centre: string;
  student?: string;
  subject?: string;
  time?: string;
  start?: string;
  date?: string; // e.g. "Sat, 7 Nov"
  reason?: string; // e.g. "Diwali"
};

const why = (v: TemplateVars) => (v.reason ? ` (${v.reason})` : "");

// Wording matches the six templates in the MVP plan (to be approved by Meta as "utility").
const TEMPLATES: Record<TemplateName, { en: (v: TemplateVars) => string; hi: (v: TemplateVars) => string }> = {
  opt_in: {
    en: (v) => `${v.centre} will send you attendance updates for ${v.student}. Reply YES to confirm.`,
    hi: (v) => `${v.centre} आपको ${v.student} की उपस्थिति की जानकारी भेजेगा। पुष्टि के लिए YES लिखें।`,
  },
  arrived: {
    en: (v) => `${v.centre}: ${v.student} entered the ${v.subject} class at ${v.time}.`,
    hi: (v) => `${v.centre}: ${v.student} ${v.time} बजे ${v.subject} की कक्षा में पहुँच गए।`,
  },
  not_arrived: {
    en: (v) => `${v.centre}: ${v.student} has not arrived for ${v.subject} (scheduled ${v.start}).`,
    hi: (v) => `${v.centre}: ${v.student} ${v.subject} की कक्षा (${v.start}) में अभी तक नहीं पहुँचे।`,
  },
  left_early: {
    en: (v) => `${v.centre}: ${v.student} left the ${v.subject} class early at ${v.time}.`,
    hi: (v) => `${v.centre}: ${v.student} ${v.time} बजे ${v.subject} की कक्षा से जल्दी निकल गए।`,
  },
  class_ended: {
    en: (v) => `${v.centre}: ${v.subject} class ended at ${v.time}.`,
    hi: (v) => `${v.centre}: ${v.subject} की कक्षा ${v.time} बजे समाप्त हुई।`,
  },
  class_cancelled: {
    en: (v) => `${v.centre}: Today's ${v.subject} class (${v.start}) is cancelled.`,
    hi: (v) => `${v.centre}: आज की ${v.subject} की कक्षा (${v.start}) रद्द कर दी गई है।`,
  },
  // Sent when a class is reopened after parents were already told it was cancelled or had ended.
  cancel_undone: {
    en: (v) => `${v.centre}: Please ignore the earlier message. Today's ${v.subject} class (${v.start}) is on as usual.`,
    hi: (v) => `${v.centre}: कृपया पिछला संदेश अनदेखा करें। आज की ${v.subject} की कक्षा (${v.start}) हमेशा की तरह होगी।`,
  },
  end_undone: {
    en: (v) => `${v.centre}: Please ignore the earlier message. Today's ${v.subject} class hasn't ended yet.`,
    hi: (v) => `${v.centre}: कृपया पिछला संदेश अनदेखा करें। आज की ${v.subject} की कक्षा अभी समाप्त नहीं हुई है।`,
  },
  // A holiday for the whole centre (no subject) or for one batch (subject set).
  holiday: {
    en: (v) =>
      v.subject ? `${v.centre}: No ${v.subject} class on ${v.date}${why(v)}.` : `${v.centre}: No classes on ${v.date}${why(v)}. The centre is closed that day.`,
    hi: (v) =>
      v.subject
        ? `${v.centre}: ${v.date}${why(v)} को ${v.subject} की कक्षा नहीं होगी।`
        : `${v.centre}: ${v.date}${why(v)} को कोई कक्षा नहीं होगी। उस दिन सेंटर बंद रहेगा।`,
  },
  holiday_undone: {
    en: (v) => `${v.centre}: Please ignore the earlier message. ${v.subject ? `The ${v.subject} class` : "Classes"} on ${v.date} will happen as usual.`,
    hi: (v) => `${v.centre}: कृपया पिछला संदेश अनदेखा करें। ${v.date} को ${v.subject ? `${v.subject} की कक्षा` : "कक्षाएँ"} हमेशा की तरह होंगी।`,
  },
  // A one-off time change: time = the new "5:00 PM–6:30 PM", start = the usual start time.
  rescheduled: {
    en: (v) => `${v.centre}: The ${v.subject} class on ${v.date} is moved to ${v.time} (usual time ${v.start}).`,
    hi: (v) => `${v.centre}: ${v.date} को ${v.subject} की कक्षा का समय बदलकर ${v.time} कर दिया गया है (सामान्य समय ${v.start})।`,
  },
  reschedule_undone: {
    en: (v) => `${v.centre}: Please ignore the earlier message. The ${v.subject} class on ${v.date} is at the usual time, ${v.start}.`,
    hi: (v) => `${v.centre}: कृपया पिछला संदेश अनदेखा करें। ${v.date} को ${v.subject} की कक्षा सामान्य समय ${v.start} पर ही होगी।`,
  },
  correction: {
    en: (v) => `${v.centre}: Please ignore the earlier message about ${v.student}. It was sent by mistake.`,
    hi: (v) => `${v.centre}: ${v.student} के बारे में पिछला संदेश गलती से गया था, कृपया अनदेखा करें।`,
  },
};

export function renderMessage(template: TemplateName, lang: Lang, vars: TemplateVars): string {
  const t = TEMPLATES[template];
  if (lang === "en") return t.en(vars);
  if (lang === "hi") return t.hi(vars);
  return `${t.en(vars)}\n\n${t.hi(vars)}`;
}

export const TEMPLATE_LABELS: Record<TemplateName, string> = {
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
