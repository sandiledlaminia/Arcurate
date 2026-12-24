"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AccountActivation from "@/components/AccountActivation";
import ScreenLoading from "@/components/ScreenLoading";
import { api } from "@/lib/api";

function JoinTeamForm() {
  const router = useRouter();
  const invitationId = useSearchParams().get("invitationId") ?? "";
  return (
    <AccountActivation
      label="Company team"
      title="Join your team"
      help="Use the email address your company sent this invitation to."
      linkProblem={invitationId ? null : "This invitation link is incomplete. Ask your company for a new one."}
      linkFailed="Could not add this account to the team."
      onVerified={async () => {
        // The server finds the company itself, from the verified email.
        await api("/invitation", "POST", { invitationId });
        router.replace("/dashboard");
      }}
    />
  );
}

export default function JoinTeamPage() {
  return (
    <Suspense fallback={<ScreenLoading label="Loading your invitation" />}>
      <JoinTeamForm />
    </Suspense>
  );
}
