"use client";

import Link from "next/link";
import { useState } from "react";
import * as actions from "@/app/actions";
import { AuthShell } from "@/components/AuthShell";
import { Button, Card, ErrorText, Field } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <AuthShell title="Forgot your password?" subtitle="We'll email you a link to choose a new one">
      <Card>
        {sent ? (
          <div className="space-y-3 text-center">
            <p className="text-3xl" aria-hidden>
              ✉️
            </p>
            <p className="font-semibold text-slate-900">Check your email</p>
            <p className="text-sm text-slate-600">
              If an account uses <span className="font-medium text-slate-800">{email.trim()}</span>, we&apos;ve sent it a link. The link works for 1 hour.
              Check your spam folder if you don&apos;t see it.
            </p>
            <button className="text-sm font-medium text-emerald-700" onClick={() => setSent(false)}>
              Use a different email
            </button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const r = await actions.requestPasswordResetAction(email).catch(() => ({ error: "No connection to the server. Please try again." }));
              setBusy(false);
              setError(r.error ?? null);
              if (!r.error) setSent(true);
            }}
          >
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              required
            />
            <ErrorText>{error}</ErrorText>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Sending…" : "Email me a link"}
            </Button>
            <p className="text-center text-xs text-slate-500">
              Log in with a mobile number? Ask your centre owner to set a new password for you, or add an email in Settings once you&apos;re back in.
            </p>
          </form>
        )}
      </Card>
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-semibold text-emerald-700">
          ← Back to log in
        </Link>
      </p>
    </AuthShell>
  );
}
