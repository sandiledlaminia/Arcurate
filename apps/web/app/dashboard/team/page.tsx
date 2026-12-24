"use client";

import { useState } from "react";
import { INVITATION_DAYS, type Team, type TeamInvitation, type TeamMember, type TeamRole } from "@/domain/team/team";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { Card, CardHeader, Field, buttonPrimary, buttonSecondary, buttonSmall } from "@/components/ui";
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
    <main className="page">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {message && <p role="status" className="break-words text-sm text-[var(--ok)]">{message}</p>}

      <div className="grid flex-1 grid-cols-1 gap-5 max-xl:auto-rows-min xl:grid-cols-[24rem_minmax(0,1fr)]">
      {team && (
        <Card flush>
          <CardHeader title="Add a team member" note="Someone who helps run the company. Employees get their portal from the Employees page." />
          <form onSubmit={invite} className="space-y-4 px-5 pt-4">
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
            <button className={`${buttonPrimary} w-full`} disabled={busy}>Send invitation</button>
          </form>
          <p className="px-5 py-4 text-sm text-muted">{roleHelp[role]}</p>
        </Card>
      )}

      <div className="page-column">
      <Card flush className={team && team.invitations.length > 0 ? "" : "flex-1"}>
        <CardHeader title="Your team" />
        {isPending && (
          <div className="flex justify-center py-4">
            <SegmentedLoadingIndicator label="Loading your team" segmentSize={6} />
          </div>
        )}
        <ul className="divide-y divide-line">
          {team?.members.map((member) => (
            <li key={member.uid} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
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
        <Card flush className="flex-1">
          <CardHeader title="Waiting to join" note={`Links last ${INVITATION_DAYS} days. To send the email again, invite the same person again.`} />
          <ul className="divide-y divide-line">
            {team.invitations.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <p className="break-all">{invitation.email}</p>
                  <p className="text-sm text-muted">
                    {roleLabels[invitation.role]} · expires {new Date(invitation.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={buttonSmall} disabled={busy} onClick={() => copyLink(invitation)}>Copy link</button>
                  <button type="button" className={buttonSmall} disabled={busy} onClick={() => cancel(invitation)}>Cancel</button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      </div>
      </div>
    </main>
  );
}
