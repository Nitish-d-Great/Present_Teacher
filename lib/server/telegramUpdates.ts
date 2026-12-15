import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { centres, parentLinks, students } from "@/db/schema";
import type { Lang } from "@/lib/types";
import { sendTelegram } from "./telegram";
import { deactivateChat } from "./delivery";

export type TelegramUpdate = {
  update_id: number;
  message?: {
    chat: { id: number; type: string };
    from?: { first_name?: string; last_name?: string; username?: string };
    text?: string;
  };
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

/** Handles one message sent to the bot by a parent: /start <code> connects, /stop disconnects. */
export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  const msg = update.message;
  if (!msg || msg.chat.type !== "private" || !msg.text) return;
  const chatId = String(msg.chat.id);
  const text = msg.text.trim();
  const name = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || msg.from?.username || null;

  if (text.startsWith("/start")) {
    const code = text.slice("/start".length).trim();
    if (!code) return void (await sendTelegram(chatId, HELP));
    const [row] = await db
      .select({ s: students, c: centres })
      .from(students)
      .innerJoin(centres, eq(centres.id, students.centreId))
      .where(eq(students.telegramCode, code));
    if (!row || row.s.archived) return void (await sendTelegram(chatId, NOT_VALID));

    await db
      .insert(parentLinks)
      .values({ studentId: row.s.id, channel: "telegram", chatId, name })
      .onConflictDoUpdate({
        target: [parentLinks.studentId, parentLinks.channel, parentLinks.chatId],
        set: { active: true, name, linkedAt: new Date() },
      });
    await db.update(students).set({ optInStatus: "confirmed", optInAt: new Date() }).where(eq(students.id, row.s.id));
    await sendTelegram(
      chatId,
      bilingual(
        row.c.language,
        `✅ Connected! ${row.c.name} will send you attendance updates for ${row.s.name} here. To stop these messages, send /stop.`,
        `✅ जुड़ गए! ${row.c.name} आपको यहाँ ${row.s.name} की उपस्थिति की जानकारी भेजेगा। संदेश बंद करने के लिए /stop भेजें।`,
      ),
    );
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
