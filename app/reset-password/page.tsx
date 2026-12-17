"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import * as actions from "@/app/actions";
import { AuthShell, PasswordToggle } from "@/components/AuthShell";
import { Button, Card, ErrorText, Field } from "@/components/ui";
import { useStore } from "@/lib/store";
import { MIN_PASSWORD_LENGTH } from "@/lib/validation";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const { resetPassword } = useStore();
  const [valid, setValid] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return setValid(false);
    actions.checkResetTokenAction(token).then(setValid, () => setValid(true)); // offline: let the submit report it
  }, [token]);

  if (valid === null) return <p className="text-center text-sm text-slate-500">Checking your link…</p>;
  if (!valid) {
    return (
      <div className="space-y-3 text-center">
        <p className="font-semibold text-slate-900">This link has expired or was already used</p>
        <p className="text-sm text-slate-600">Reset links work once, for 1 hour.</p>
        <Link href="/forgot-password" className="block">
          <Button className="w-full">Get a new link</Button>
        </Link>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (password !== confirm) return setError("The two passwords don't match");
        setBusy(true);
        const err = await resetPassword(token, password).catch(() => "No connection to the server. Please try again.");
        setBusy(false);
        setError(err);
        // On success the store logs in and the page moves to Today.
      }}
    >
      <Field
        label="New password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        type={showPw ? "text" : "password"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="new-password"
        required
      />
      <Field
        label="Type it again"
        type={showPw ? "text" : "password"}
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        autoComplete="new-password"
        required
      />
      <PasswordToggle shown={showPw} onToggle={() => setShowPw((s) => !s)} />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Saving…" : "Save and log in"}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" subtitle="Then you'll be logged in">
      <Card>
        <Suspense fallback={null}>
          <ResetForm />
        </Suspense>
      </Card>
    </AuthShell>
  );
}
