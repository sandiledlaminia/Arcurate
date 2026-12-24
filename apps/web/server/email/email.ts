// Sends email. Another provider only needs a new EmailSender.
//
// Preparing and sending are two steps. Preparing counts the email in the
// database. Sending happens after that work ends, so a slow email service
// never holds a database connection.

import { and, eq, gt, sql } from "drizzle-orm";
import type { EmailContent } from "../../domain/email/emails";
import type { Actor } from "../../domain/permissions/permissions";
import { getConfig } from "../config";
import { companies, sentEmails } from "../db/schema";
import type { Transaction } from "../db/transaction";
import { resendSender } from "./resend";

export type Email = EmailContent & { id: string; to: string };

export interface EmailSender {
  // "id" stays the same if one email is sent twice, so it arrives once.
  send(email: Email): Promise<void>;
}

// Local work never emails anyone. The message appears in the terminal instead.
const logSender: EmailSender = {
  async send(email) {
    console.info(`\n--- Email to ${email.to} (not really sent)\n${email.subject}\n\n${email.text}\n---\n`);
  },
};

function getSender(): EmailSender {
  const { email } = getConfig();
  return email ? resendSender(email) : logSender;
}

// These stop someone using a free sign-up to send unwanted email.
export const DAILY_EMAILS_PER_COMPANY = 50;
export const DAILY_EMAILS_PER_PERSON = 3;

// Returns null when a daily limit is reached.
export async function prepareEmail(
  tx: Transaction,
  actor: Actor,
  kind: typeof sentEmails.$inferInsert.kind,
  to: string,
  write: (company: string, appUrl: string) => EmailContent
): Promise<Email | null> {
  const { companyId } = actor;
  // Emails prepared at the same moment wait here, so they cannot pass the limit.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`email:${companyId}`}, 0))`);
  const recent = await tx
    .select({ recipient: sentEmails.recipient })
    .from(sentEmails)
    .where(and(
      eq(sentEmails.companyId, companyId),
      gt(sentEmails.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000))
    ));
  const recipient = to.toLowerCase();
  if (
    recent.length >= DAILY_EMAILS_PER_COMPANY
    || recent.filter((email) => email.recipient === recipient).length >= DAILY_EMAILS_PER_PERSON
  ) return null;

  const [company] = await tx.select({ name: companies.name }).from(companies).where(eq(companies.id, companyId));
  const [{ id }] = await tx
    .insert(sentEmails)
    .values({ companyId, kind, recipient, sentBy: actor.uid })
    .returning({ id: sentEmails.id });
  return { id, to, ...write(company.name, getConfig().appUrl) };
}

// Returns false if it could not be sent, so the screen can offer the link.
export async function sendEmail(email: Email | null): Promise<boolean> {
  if (!email) return false;
  try {
    await getSender().send(email);
    return true;
  } catch (error) {
    console.error("Could not send an email:", error instanceof Error ? error.message : error);
    return false;
  }
}
