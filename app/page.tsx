"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/demoStore";

export default function Home() {
  const { ready, account } = useStore();
  const router = useRouter();
  useEffect(() => {
    if (ready) router.replace(account ? "/today" : "/login");
  }, [ready, account, router]);
  return null;
}
