import "server-only";

/**
 * Who is on the Present Teacher team. Comes only from the ADMIN_EMAILS setting (comma-separated),
 * never from anything a user can change.
 */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  return list.includes(email.toLowerCase());
}
