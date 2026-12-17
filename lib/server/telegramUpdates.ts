import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { centres, parentLinks, students } from "@/db/schema";
import type { Lang } from "@/lib/types";
import { sendTelegram, tg } from "./telegram";
import { deactivateChat } from "./delivery";

type Chat = { id: number; type: string };
type From = { first_name?: string; last_name?: string; username?: string };

export type TelegramUpdate = {
  update_id: number;
  message?: { message_id: number; chat: Chat; from?: From; text?: string };
  /** A tap on one of the bot's buttons. */
  callback_query?: { id: string; from: From; data?: string; message?: { message_id: number; chat: Chat } };
};

function bilingual(lang: Lang, en: string, hi: string): string {
  if (lang === "en") return en;
  if (lang === "hi") return hi;
  return `${en}\n\n${hi}`;
}

const NOT_VALID = bilingual(
  "both",
  "This link isn't valid any more. Please ask your coaching centre for a new one.",
  "यह लिंक अब मान्य नहीं है। कृपया अपने कोचिंग सेंटर से नया लिंक माँगें।",
);
const HELP = bilingual(
  "both",
  "This bot sends attendance updates from your child's coaching centre. To connect, tap the link the centre sent you. To stop messages, send /stop.",
  "यह बॉट आपके बच्चे के कोचिंग सेंटर से उपस्थिति की जानकारी भेजता है। जुड़ने के लिए सेंटर द्वारा भेजे गए लिंक पर टैप करें। संदेश बंद करने के लिए /stop भेजें।",
);

// Button data: "agree:<code>" or "decline:<code>" (Telegram allows up to 64 bytes).
const AGREE = "agree:";
const DECLINE = "decline:";

type Row = { s: typeof students.$inferSelect; c: typeof centres.$inferSelect };

async function findByCode(code: string): Promise<Row | null> {
  if (!code) return null;
  const [row] = await db
    .select({ s: students, c: centres })
    .from(students)
    .innerJoin(centres, eq(centres.id, students.centreId))
    .where(eq(students.telegramCode, code));
  return row && !row.s.archived ? row : null;
}

const displayName = (f?: From) => [f?.first_name, f?.last_name].filter(Boolean).join(" ") || f?.username || null;

function privacyUrl(): string | null {
  const site = process.env.APP_URL || process.env.URL;
  return site ? `${site.replace(/\/$/, "")}/privacy` : null;
}

/** What the parent is asked to agree to before they're connected. */
export function consentText(lang: Lang, centre: string, student: string, privacy: string | null): string {
  return bilingual(
    lang,
    [
      `${centre} would like to send you attendance updates for ${student} here: when they arrive, if they haven't arrived, if they leave early, and when class ends or is cancelled.`,
      `To do this, we keep your Telegram name and chat ID, linked to ${student}. You can stop at any time by sending /stop.`,
      privacy ? `Privacy Policy: ${privacy}` : null,
      "Do you agree?",
    ]
      .filter(Boolean)
      .join("\n\n"),
    [
      `${centre} आपको यहाँ ${student} की उपस्थिति की जानकारी भेजना चाहता है: पहुँचने पर, समय पर न पहुँचने पर, जल्दी जाने पर, और कक्षा समाप्त या रद्द होने पर।`,
      `इसके लिए हम आपका Telegram नाम और चैट ID, ${student} के साथ जोड़कर रखते हैं। आप कभी भी /stop भेजकर इसे बंद कर सकते हैं।`,
      privacy ? `गोपनीयता नीति: ${privacy}` : null,
      "क्या आप सहमत हैं?",
    ]
      .filter(Boolean)
      .join("\n\n"),
  );
}

function connectedText(row: Row): string {
  return bilingual(
    row.c.language,
    `✅ Connected! ${row.c.name} will send you attendance updates for ${row.s.name} here. To stop these messages, send /stop.`,
    `✅ जुड़ गए! ${row.c.name} आपको यहाँ ${row.s.name} की उपस्थिति की जानकारी भेजेगा। संदेश बंद करने के लिए /stop भेजें।`,
  );
}

/** Handles one update: /start <code> asks for consent, the buttons connect or decline, /stop disconnects. */
export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  if (update.callback_query) return handleButton(update.callback_query);

  const msg = update.message;
  if (!msg || msg.chat.type !== "private" || !msg.text) return;
  const chatId = String(msg.chat.id);
  const text = msg.text.trim();

  if (text.startsWith("/start")) {
    const code = text.slice("/start".length).trim();
    if (!code) return void (await sendTelegram(chatId, HELP));
    const row = await findByCode(code);
    if (!row) return void (await sendTelegram(chatId, NOT_VALID));

    // Already connected and agreed: nothing to ask again.
    const [link] = await db
      .select({ active: parentLinks.active, consentAt: parentLinks.consentAt })
      .from(parentLinks)
      .where(and(eq(parentLinks.studentId, row.s.id), eq(parentLinks.channel, "telegram"), eq(parentLinks.chatId, chatId)));
    if (link?.active && link.consentAt) return void (await sendTelegram(chatId, connectedText(row)));

    const both = row.c.language === "both";
    await sendTelegram(chatId, consentText(row.c.language, row.c.name, row.s.name, privacyUrl()), [
      { text: both || row.c.language === "en" ? "✅ I agree" : "✅ सहमत हूँ", callback_data: AGREE + code },
      { text: both || row.c.language === "en" ? "No thanks" : "नहीं", callback_data: DECLINE + code },
    ]);
    return;
  }

  if (text === "/stop") {
    const affected = await deactivateChat(chatId);
    await sendTelegram(
      chatId,
      affected.length
        ? bilingual(
            "both",
            "You won't get any more attendance updates. To start again, tap the link from your coaching centre.",
            "अब आपको उपस्थिति की जानकारी नहीं मिलेगी। फिर से शुरू करने के लिए अपने कोचिंग सेंटर का लिंक टैप करें।",
          )
        : HELP,
    );
    return;
  }

  // Parent replies aren't forwarded to the centre yet (planned: a simple inbox).
  await sendTelegram(chatId, HELP);
}

async function handleButton(q: NonNullable<TelegramUpdate["callback_query"]>): Promise<void> {
  // Stops the button's loading spinner. Harmless if it fails (e.g. the tap is too old).
  await tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => {});
  const chat = q.message?.chat;
  if (!chat || chat.type !== "private" || !q.data) return;
  const chatId = String(chat.id);

  // Take the buttons off the question so it can't be answered twice.
  await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: q.message!.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});

  const agree = q.data.startsWith(AGREE);
  if (!agree && !q.data.startsWith(DECLINE)) return;
  const row = await findByCode(q.data.slice((agree ? AGREE : DECLINE).length));
  if (!row) return void (await sendTelegram(chatId, NOT_VALID));

  if (agree) {
    const now = new Date();
    const name = displayName(q.from);
    await db
      .insert(parentLinks)
      .values({ studentId: row.s.id, channel: "telegram", chatId, name, consentAt: now })
      .onConflictDoUpdate({
        target: [parentLinks.studentId, parentLinks.channel, parentLinks.chatId],
        set: { active: true, name, linkedAt: now, consentAt: now },
      });
    await db.update(students).set({ optInStatus: "confirmed", optInAt: now }).where(eq(students.id, row.s.id));
    await sendTelegram(chatId, connectedText(row));
    return;
  }

  // Declined: make sure this chat gets nothing for this student (it may have connected before the consent step existed).
  await db
    .update(parentLinks)
    .set({ active: false })
    .where(and(eq(parentLinks.studentId, row.s.id), eq(parentLinks.channel, "telegram"), eq(parentLinks.chatId, chatId)));
  await sendTelegram(
    chatId,
    bilingual(
      row.c.language,
      `No problem. You won't get attendance updates for ${row.s.name}. If you change your mind, tap the centre's link again.`,
      `कोई बात नहीं। आपको ${row.s.name} की उपस्थिति की जानकारी नहीं मिलेगी। अगर आप बाद में चाहें, तो सेंटर का लिंक फिर से टैप करें।`,
    ),
  );
}
