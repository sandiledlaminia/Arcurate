"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AccountActivation from "@/components/AccountActivation";
import ScreenLoading from "@/components/ScreenLoading";
import { api } from "@/lib/api";

function EmployeeActivationForm() {
  const router = useRouter();
  const employeeId = useSearchParams().get("employeeId") ?? "";
  return (
    <AccountActivation
      label="Employee self-service"
      title="Activate your portal"
      help="Use the work email your company added to your employee profile."
      linkProblem={employeeId ? null : "This activation link is incomplete. Ask your company for a new one."}
      linkFailed="Could not link this account to the employee profile."
      onVerified={async () => {
        // The server finds the company itself, from the verified email.
        await api("/activation", "POST", { employeeId });
        router.replace("/portal");
      }}
    />
  );
}

export default function EmployeeActivationPage() {
  return (
    <Suspense fallback={<ScreenLoading label="Loading account activation" />}>
      <EmployeeActivationForm />
    </Suspense>
  );
}
