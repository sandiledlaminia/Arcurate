import { SettingsGroup } from "@/components/settings/SettingsGroup";
import ThemeToggle from "@/components/ThemeToggle";

const ROLE_NAMES: Record<string, string> = { owner: "Owner", payroll: "Payroll administrator", hr: "HR" };

export default function AccountTab({ email, role, companyId }: { email: string; role: string; companyId: string }) {
  return (
    <>
      <SettingsGroup title="Signed in as">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="field-label">Email</dt>
            <dd className="break-words font-medium">{email || "Unknown"}</dd>
          </div>
          <div>
            <dt className="field-label">Role</dt>
            <dd className="font-medium">{ROLE_NAMES[role] ?? "Unknown"}</dd>
          </div>
        </dl>
      </SettingsGroup>
      <SettingsGroup title="Light or dark" description="Only changes this browser, and applies straight away.">
        <ThemeToggle />
      </SettingsGroup>
      <SettingsGroup title="Support" description="Give this number when you ask for help.">
        <p className="break-all font-mono text-sm">{companyId}</p>
      </SettingsGroup>
    </>
  );
}
