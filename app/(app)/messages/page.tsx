"use client";

import { useStore } from "@/lib/store";
import { formatClock, todayIST } from "@/lib/time";
import { TEMPLATE_LABELS } from "@/lib/templates";
import { Badge, Card, displayPhone } from "@/components/ui";
import type { TemplateName } from "@/lib/types";

const TONES: Record<TemplateName, "green" | "amber" | "red" | "slate" | "blue"> = {
  opt_in: "blue",
  arrived: "green",
  not_arrived: "red",
  left_early: "amber",
  class_ended: "slate",
  correction: "slate",
};

export default function MessagesPage() {
  const { data } = useStore();
  if (!data) return null;
  const today = todayIST();
  const todayCount = data.messages.filter((m) => todayIST(new Date(m.at)) === today).length;

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">WhatsApp messages</h1>
      <p className="mb-1 text-sm text-slate-600">{todayCount} today</p>
      <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
        WhatsApp isn&apos;t connected yet. These messages are saved exactly as parents will receive them, and will be sent once it is.
      </p>

      {data.messages.length === 0 && (
        <Card className="text-center text-sm text-slate-600">No messages yet. Mark a student In to see one.</Card>
      )}

      <ul className="space-y-3">
        {data.messages.map((m) => (
          <li key={m.id}>
            <Card>
              <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                <Badge tone={TONES[m.template]}>{TEMPLATE_LABELS[m.template]}</Badge>
                <span>
                  To {displayPhone(m.toPhone)} · {formatClock(m.at)}
                  {todayIST(new Date(m.at)) !== today && ` · ${new Date(m.at).toLocaleDateString("en-IN")}`}
                </span>
              </div>
              <p className="rounded-xl rounded-tl-sm bg-[#dcf8c6] px-3 py-2 text-sm whitespace-pre-line text-slate-900">{m.text}</p>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
