"use client";

import { useEffect, useState, type FormEvent } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { createTicket, replyToTicket, watchTickets, type Ticket, type TicketPriority } from "@/lib/tickets";
import { buttonPrimary, Card, Field } from "@/components/ui";

export default function SupportPage() {
  const [identity, setIdentity] = useState<{ tenantId: string; tenantName: string; email: string } | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("medium");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    let stopTickets: (() => void) | undefined;
    let generation = 0;
    const stopAuth = onAuthStateChanged(auth, async (user) => {
      const current = ++generation;
      stopTickets?.();
      if (!user?.email) { if (active) { setIdentity(null); setLoading(false); } return; }
      try {
        const profile = await getDoc(doc(db, "users", user.uid));
        const tenantId = profile.data()?.tenantId;
        if (typeof tenantId !== "string") throw new Error("No company is linked to this account.");
        const tenant = await getDoc(doc(db, "tenants", tenantId));
        if (!tenant.exists() || typeof tenant.data().name !== "string") throw new Error("Company profile not found.");
        if (!active || current !== generation) return;
        setIdentity({ tenantId, tenantName: tenant.data().name, email: user.email });
        stopTickets = watchTickets(db, tenantId, (items) => { setTickets(items); setLoading(false); }, (err) => { setError(err.message); setLoading(false); });
      } catch (err) { if (active && current === generation) { setError(err instanceof Error ? err.message : "Could not load support."); setLoading(false); } }
    });
    return () => { active = false; stopAuth(); stopTickets?.(); };
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!identity || busy) return;
    setBusy(true); setError(""); setNotice("");
    try { await createTicket(db, { ...identity, subject, message, priority }); setSubject(""); setMessage(""); setNotice("Ticket submitted."); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not create ticket."); }
    finally { setBusy(false); }
  }
  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!identity || !selected || busy) return;
    setBusy(true); setError(""); setNotice("");
    try { await replyToTicket(db, selected, identity.email, reply); setReply(""); setNotice("Reply sent."); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not send reply."); }
    finally { setBusy(false); }
  }
  const ticket = tickets.find((item) => item.id === selected);
  return <main className="max-w-5xl space-y-6">
    <div><h2 className="text-2xl font-semibold">Help & support</h2><p className="mt-1 text-sm text-muted">Contact the Arcurate team and follow your company’s requests.</p></div>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card><h3 className="mb-4 text-lg font-semibold">New ticket</h3><form onSubmit={submit} className="space-y-4">
        <Field label="Subject"><input className="field" maxLength={200} required value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label="Priority"><select className="field" value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></Field>
        <Field label="Message"><textarea className="field" rows={5} maxLength={5000} required value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
        <button className={buttonPrimary} disabled={busy || !identity}>Submit ticket</button>
      </form></Card>
      <Card><h3 className="mb-4 text-lg font-semibold">Company tickets</h3>
        {loading && <p className="text-sm text-muted">Loading tickets…</p>}
        {!loading && tickets.length === 0 && <p className="text-sm text-muted">No tickets yet.</p>}
        <ul className="divide-y divide-line">{tickets.map((item) => <li key={item.id}><button type="button" className="w-full py-3 text-left hover-tint" onClick={() => { setSelected(item.id); setReply(""); }}><span className="font-medium">{item.subject}</span><span className="ml-2 text-sm text-muted">{item.status} · {item.priority}</span></button></li>)}</ul>
      </Card>
    </div>
    {ticket && <Card><h3 className="text-lg font-semibold">{ticket.subject}</h3><p className="mt-1 text-sm text-muted">{ticket.status} · {ticket.priority}</p>
      <ol className="my-4 space-y-3">{ticket.messages.map((item, index) => <li key={`${item.at}-${index}`} className="border border-line bg-page p-3"><p className="text-xs text-muted">{item.author} · {item.from} · {item.at}</p><p className="mt-2 whitespace-pre-wrap text-sm">{item.body}</p></li>)}</ol>
      {ticket.status === "open" && <form onSubmit={sendReply} className="space-y-3"><Field label="Reply"><textarea className="field" rows={3} maxLength={5000} required value={reply} onChange={(e) => setReply(e.target.value)} /></Field><button className={buttonPrimary} disabled={busy}>Send reply</button></form>}
    </Card>}
  </main>;
}
