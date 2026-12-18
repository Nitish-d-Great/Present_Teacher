"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useStore } from "@/lib/store";

const NAV = [
  { href: "/today", label: "Today", icon: "📅" },
  { href: "/students", label: "Students", icon: "👦" },
  { href: "/batches", label: "Batches", icon: "📚" },
  { href: "/reports", label: "Reports", icon: "📊" },
  { href: "/messages", label: "Messages", icon: "💬" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { ready, account, data, toast, logout } = useStore();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !account) router.replace("/login");
  }, [ready, account, router]);

  if (!ready || !account || !data) return null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col print:max-w-none">
      <header className="sticky top-0 z-20 print:hidden flex items-center justify-between bg-emerald-600 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{data.centre.name}</p>
          <p className="truncate text-xs text-emerald-100">
            {account.name}
            {account.role === "tutor" && " · Tutor"}
          </p>
        </div>
        <div className="ml-3 flex shrink-0 items-center">
          <Link
            href="/settings"
            aria-label="Settings"
            className={`rounded-lg px-3 py-2 text-sm font-medium active:bg-emerald-700 ${pathname.startsWith("/settings") ? "bg-emerald-700" : ""}`}
          >
            ⚙ Settings
          </Link>
          <button onClick={logout} className="rounded-lg px-3 py-2 text-sm font-medium active:bg-emerald-700">
            Log out
          </button>
        </div>
      </header>

      <main className="flex-1 px-4 pt-4 pb-28 print:p-0">{children}</main>

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 top-20 z-30 print:hidden mx-auto max-w-sm rounded-xl bg-slate-900 px-4 py-3 text-center text-sm text-white shadow-lg"
        >
          {toast}
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-20 print:hidden border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {NAV.map((n) => {
            const active = pathname.startsWith(n.href) || (n.href === "/today" && (pathname.startsWith("/session") || pathname.startsWith("/holidays"))) ||
              (n.href === "/students" && pathname.startsWith("/connect"));
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-xs font-medium ${active ? "text-emerald-700" : "text-slate-500"}`}
              >
                <span className="text-xl" aria-hidden>
                  {n.icon}
                </span>
                {n.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
