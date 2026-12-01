import { addDoc, collection, doc, onSnapshot, query, runTransaction, where, type Firestore } from "firebase/firestore";

export type TicketPriority = "low" | "medium" | "high";
export type TicketMessage = { from: "customer" | "staff"; author: string; body: string; at: string };
export type Ticket = { id: string; subject: string; tenantId: string; tenantName: string; from: string; status: "open" | "pending" | "closed"; priority: TicketPriority; messages: TicketMessage[]; createdAt: string; updatedAt: string };

export function validateTicketText(subject: string, message: string): string | null {
  if (!subject.trim() || subject.trim().length > 200) return "Enter a subject of up to 200 characters.";
  if (!message.trim() || message.trim().length > 5000) return "Enter a message of up to 5,000 characters.";
  return null;
}
export function validateMessage(message: string): string | null {
  return !message.trim() || message.trim().length > 5000 ? "Enter a message of up to 5,000 characters." : null;
}

export function watchTickets(db: Firestore, tenantId: string, onChange: (tickets: Ticket[]) => void, onError: (error: Error) => void) {
  return onSnapshot(query(collection(db, "tickets"), where("tenantId", "==", tenantId)), (snapshot) => {
    onChange(snapshot.docs.map((item) => ({ ...item.data(), id: item.id } as Ticket)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  }, onError);
}
export async function createTicket(db: Firestore, input: { tenantId: string; tenantName: string; email: string; subject: string; message: string; priority: TicketPriority }) {
  const error = validateTicketText(input.subject, input.message);
  if (error) throw new Error(error);
  const at = new Date().toISOString();
  await addDoc(collection(db, "tickets"), {
    tenantId: input.tenantId, tenantName: input.tenantName, from: input.email,
    subject: input.subject.trim(), priority: input.priority, status: "open",
    messages: [{ from: "customer", author: input.email, body: input.message.trim(), at }], createdAt: at, updatedAt: at,
  });
}
export async function replyToTicket(db: Firestore, ticketId: string, email: string, body: string) {
  const error = validateMessage(body);
  if (error) throw new Error(error);
  const ref = doc(db, "tickets", ticketId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists() || snapshot.data().status !== "open") throw new Error("This ticket is no longer open.");
    const at = new Date().toISOString();
    transaction.update(ref, { messages: [...snapshot.data().messages, { from: "customer", author: email, body: body.trim(), at }], updatedAt: at });
  });
}
