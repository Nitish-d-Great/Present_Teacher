"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/demoStore";

/** Wrapper for login/sign-up: sends signed-in users straight to Today. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const { ready, account } = useStore();
  const router = useRouter();
  useEffect(() => {
    if (ready && account) router.replace("/today");
  }, [ready, account, router]);
  if (!ready || account) return null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-10">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-2xl text-white">
          ✓
        </div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

export function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="text-sm font-medium text-emerald-700">
      {shown ? "Hide password" : "Show password"}
    </button>
  );
}
