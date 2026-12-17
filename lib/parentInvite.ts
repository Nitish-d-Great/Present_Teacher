/** The WhatsApp message a tutor sends a parent with their personal Telegram link. */
export function parentInvite(o: { parentName: string | null; studentName: string; centreName: string; url: string }): string {
  return (
    `Namaste${o.parentName ? ` ${o.parentName}` : ""}! ${o.centreName} will send ${o.studentName}'s attendance updates ` +
    `(arrived, not arrived, left early, class ended) on Telegram. Tap this link and press START to connect: ${o.url}`
  );
}

/** wa.me link that opens WhatsApp to this number with the message typed in. */
export function whatsappLink(e164: string, text: string): string {
  return `https://wa.me/${e164.replace(/^\+/, "")}?text=${encodeURIComponent(text)}`;
}
