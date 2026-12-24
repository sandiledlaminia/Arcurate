// Sends email with Resend. This is the only file that knows how Resend works.

import type { EmailConfig } from "../config";
import type { EmailSender } from "./email";

export function resendSender({ apiKey, from }: EmailConfig): EmailSender {
  return {
    async send({ id, to, subject, text, html }) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: JSON.stringify({ from, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(10_000),
      });
      // The reply can repeat the address, so only the status is reported.
      if (!response.ok) throw new Error(`Resend replied ${response.status}.`);
    },
  };
}
