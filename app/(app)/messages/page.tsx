"use client";

import { useStore } from "@/lib/store";
import { formatClock, todayIST } from "@/lib/time";
import { TEMPLATE_LABELS } from "@/lib/templates";
import { Badge, Card, displayPhone } from "@/components/ui";
import type { OutMessage, TemplateName } from "@/lib/types";

const TONES: Record<TemplateName, "green" | "amber" | "red" | "slate" | "blue"> = {
  opt_in: "blue",
  arrived: "green",
  not_arrived: "red",
  left_early: "amber",
  class_ended: "slate",
  class_cancelled: "amber",
  correction: "slate",
  cancel_undone: "green",
  end_undone: "slate",
  holiday: "blue",
  holiday_undone: "slate",
  rescheduled: "blue",
  reschedule_undone: "slate",
};

function DeliveryStatus({ m }: { m: OutMessage }) {
  if (m.channel !== "telegram") return <span className="text-slate-400">Not sent (from before Telegram)</span>;
  if (m.status === "sent" || m.status === "delivered" || m.status === "read") return <span className="font-medium text-emerald-700">✓ Sent</span>;
  if (m.status === "failed") return <span className="font-medium text-rose-700" title={m.error ?? ""}>✕ Failed</span>;
  return <span className="text-slate-500">Sending…</span>;
}

export default function MessagesPage() {
  const { data } = useStore();
  if (!data) return null;
  const today = todayIST();
  const todays = data.messages.filter((m) => todayIST(new Date(m.at)) === today);
  const failed = todays.filter((m) => m.status === "failed").length;

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Messages</h1>
      <p className="mb-4 text-sm text-slate-600">
        {todays.length} today{failed > 0 && <span className="text-rose-700"> · {failed} failed</span>} · sent to parents on Telegram
      </p>

      {data.messages.length === 0 && (
        <Card className="text-center text-sm text-slate-600">
          No messages yet. Connect a parent on Telegram (Students → tap a student), then mark that student In.
        </Card>
      )}

      <ul className="space-y-3">
        {data.messages.map((m) => (
          <li key={m.id}>
            <Card>
              <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                <Badge tone={TONES[m.template]}>{TEMPLATE_LABELS[m.template]}</Badge>
                <span className="truncate">
                  To {m.to.startsWith("+") ? displayPhone(m.to) : m.to} · {formatClock(m.at)}
                  {todayIST(new Date(m.at)) !== today && ` · ${new Date(m.at).toLocaleDateString("en-IN")}`}
                </span>
              </div>
              <p className="rounded-xl rounded-tl-sm bg-sky-50 px-3 py-2 text-sm whitespace-pre-line text-slate-900">{m.text}</p>
              <p className="mt-2 text-right text-xs">
                <DeliveryStatus m={m} />
              </p>
              {m.status === "failed" && m.error && <p className="mt-1 text-xs text-rose-700">{m.error}</p>}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
