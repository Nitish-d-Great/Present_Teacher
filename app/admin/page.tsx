import { notFound } from "next/navigation";
import { adminOverview, currentAdmin } from "@/lib/server/admin";
import { AdminPanel } from "./AdminPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · Present Teacher", robots: { index: false } };

/** For the Present Teacher team only (ADMIN_EMAILS). Everyone else gets "page not found". */
export default async function AdminPage() {
  const admin = await currentAdmin();
  if (!admin) notFound();
  return <AdminPanel overview={await adminOverview()} adminEmail={admin.email} />;
}
