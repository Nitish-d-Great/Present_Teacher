import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { centres } from "@/db/schema";
import { NOT_ARRIVED_DELAYS, type CentreSettingsInput, type Lang } from "@/lib/types";
import { DEFAULT_ALERTS } from "./data";
import { UserError } from "./accounts";

const LANGS: Lang[] = ["en", "hi", "both"];

/** Saves the centre's name, message language, Not arrived delay and which alerts go out. */
export async function saveCentreSettings(centreId: string, input: CentreSettingsInput): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new UserError("Enter your coaching centre's name");
  if (name.length > 80) throw new UserError("Centre name is too long");
  if (!LANGS.includes(input.language)) throw new UserError("Choose a message language");
  if (!(NOT_ARRIVED_DELAYS as readonly number[]).includes(input.notArrivedDelayMin)) throw new UserError("Choose a Not arrived delay");
  // Only known alert types, each true/false.
  const alerts = Object.fromEntries(Object.keys(DEFAULT_ALERTS).map((k) => [k, input.alerts?.[k as keyof typeof DEFAULT_ALERTS] !== false]));

  await db
    .update(centres)
    .set({
      name,
      city: input.city.trim().slice(0, 80) || null,
      language: input.language,
      notArrivedDelayMin: input.notArrivedDelayMin,
      alertsEnabled: alerts,
    })
    .where(eq(centres.id, centreId));
  return "Settings saved";
}
