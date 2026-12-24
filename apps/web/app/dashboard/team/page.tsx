"use client";

import { useState } from "react";
import { INVITATION_DAYS, type Team, type TeamInvitation, type TeamMember, type TeamRole } from "@/domain/team/team";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { Card, Field, buttonPrimary, buttonSecondary } from "@/components/ui";
import { useApiQuery, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";

const roleLabels: Record<TeamMember["role"], string> = { owner: "Owner", hr: "HR", payroll: "Payroll" };

const roleHelp: Record<TeamRole, string> = {
  hr: "HR manages employees, leave, attendance and most settings, but cannot run payroll.",
  payroll: "Payroll manages employees and runs payroll, but cannot see leave or attendance.",
};

function joinLink(invitation: TeamInvitation) {
  const url = new URL("/join", window.location.origin);
  url.searchParams.set("invitationId", invitation.id);
  return url.toString();
}

export default function TeamPage() {
  const { data: team, error: loadError, isPending } = useApiQuery<Team>("/team");
  const refreshApiData = useRefreshApiData();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("hr");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const error = actionError || (loadError ? errorMessage(loadError, "Could not load your team.") : "");

  async function run(work: () => Promise<string>, failed: string) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    setMessage("");
    let done = "";
    let problem = "";
    try {
      done = await work();
    } catch (err) {
      problem = errorMessage(err, failed);
    }
    // Update the lists first, so the message never points at something missing.
    await refreshApiData("/team");
    setMessage(done);
    setActionError(problem);
    setBusy(false);
  }

  function invite(event: React.FormEvent) {
    event.preventDefault();
    void run(async () => {
      const invitation = await api<TeamInvitation & { emailed: boolean }>("/team/invitations", "POST", { email, role });
      setEmail("");
      return invitation.emailed
        ? `Invitation sent to ${invitation.email}. If it does not arrive, copy the link below and send it yourself.`
        : `The invitation is ready, but it could not be emailed. Copy the link below and send it to ${invitation.email}.`;
    }, "Could not create the invitation.");
  }

  function copyLink(invitation: TeamInvitation) {
    void run(async () => {
      const link = joinLink(invitation);
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        return `Your browser blocked copying. Send this link to ${invitation.email}: ${link}`;
      }
      return `Link copied. Send it to ${invitation.email}. It only works for that email address.`;
    }, "Could not copy the link.");
  }

  function cancel(invitation: TeamInvitation) {
    void run(async () => {
      await api(`/team/invitations/${invitation.id}/cancel`, "POST");
      return `The invitation for ${invitation.email} was cancelled.`;
    }, "Could not cancel the invitation.");
  }

  function changeRole(member: TeamMember, newRole: TeamRole) {
    void run(async () => {
      await api(`/team/members/${encodeURIComponent(member.uid)}`, "PATCH", { role: newRole });
      return `${member.email} now has the ${roleLabels[newRole]} role.`;
    }, "Could not change the role.");
  }

  function remove(member: TeamMember) {
    if (!window.confirm(`Remove ${member.email} from your team? They lose access straight away.`)) return;
    void run(async () => {
      await api(`/team/members/${encodeURIComponent(member.uid)}/remove`, "POST");
      return `${member.email} no longer has access.`;
    }, "Could not remove this person.");
  }

  return (
    <main className="max-w-4xl space-y-6">
      <p className="text-sm text-muted">
        Choose who else can help run your company. Employees are not listed here. They get their own portal from the Users page.
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {message && <p role="status" className="break-words text-sm text-[var(--ok)]">{message}</p>}

      {team && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold">Add a team member</h2>
          <form onSubmit={invite} className="grid items-start gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
            <Field label="Email address">
              <input
                className="field"
                type="email"
                maxLength={254}
                placeholder="name@company.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </Field>
            <Field label="Role">
              <select className="field" value={role} onChange={(event) => setRole(event.target.value as TeamRole)}>
                <option value="hr">HR</option>
                <option value="payroll">Payroll</option>
              </select>
            </Field>
            <button className={`${buttonPrimary} sm:mt-6`} disabled={busy}>Send invitation</button>
          </form>
          <p className="mt-3 text-sm text-muted">{roleHelp[role]}</p>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 text-lg font-semibold">Your team</h2>
        {isPending && (
          <div className="flex justify-center py-4">
            <SegmentedLoadingIndicator label="Loading your team" segmentSize={6} />
          </div>
        )}
        <ul className="divide-y divide-line">
          {team?.members.map((member) => (
            <li key={member.uid} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0 break-all">{member.email}</span>
              {member.role === "owner" ? (
                <span className="text-sm text-muted">{roleLabels.owner}</span>
              ) : (
                <div className="flex items-center gap-2">
                  <select
                    className="field !w-auto"
                    aria-label={`Role for ${member.email}`}
                    value={member.role}
                    disabled={busy}
                    onChange={(event) => changeRole(member, event.target.value as TeamRole)}
                  >
                    <option value="hr">HR</option>
                    <option value="payroll">Payroll</option>
                  </select>
                  <button type="button" className={buttonSecondary} disabled={busy} onClick={() => remove(member)}>
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {team && team.invitations.length > 0 && (
        <Card>
          <h2 className="mb-1 text-lg font-semibold">Waiting to join</h2>
          <p className="mb-2 text-sm text-muted">
            Links last {INVITATION_DAYS} days. To send the email again, invite the same person again.
          </p>
          <ul className="divide-y divide-line">
            {team.invitations.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-all">{invitation.email}</p>
                  <p className="text-sm text-muted">
                    {roleLabels[invitation.role]} · expires {new Date(invitation.expiresAt).toLocaleDateString("en-GB")}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={buttonPrimary} disabled={busy} onClick={() => copyLink(invitation)}>Copy link</button>
                  <button type="button" className={buttonSecondary} disabled={busy} onClick={() => cancel(invitation)}>Cancel</button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </main>
  );
}
