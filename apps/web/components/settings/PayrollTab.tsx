"use client";

import { CheckRow, Loaded, SettingsGroup } from "@/components/settings/SettingsGroup";
import { Field } from "@/components/ui";
import type { PayrollPack } from "@/domain/payroll/pack";
import type { SettingsForm } from "@/hooks/useApi";
import type { PayrollDraft } from "@/lib/payroll-draft";

type TextKey = Exclude<keyof PayrollDraft, "asOf" | "contributionBase" | "contributionReducesTaxable">;

const BANDS: { name: string; limit: TextKey | null; rate: TextKey }[] = [
  { name: "Band 1", limit: "firstBracketLimit", rate: "firstBracketRate" },
  { name: "Band 2", limit: "secondBracketLimit", rate: "secondBracketRate" },
  { name: "Band 3", limit: "thirdBracketLimit", rate: "thirdBracketRate" },
  { name: "Top band", limit: null, rate: "topBracketRate" },
];

const SHARES: { name: string; rate: TextKey; ceiling: TextKey }[] = [
  { name: "Employee", rate: "employeeContributionRate", ceiling: "employeeContributionCeiling" },
  { name: "Employer", rate: "employerContributionRate", ceiling: "employerContributionCeiling" },
];

export default function PayrollTab({ form, pack, symbol }: {
  form: SettingsForm<PayrollDraft | null>; // null when the country has no payroll yet
  pack: PayrollPack | null;
  symbol: string;
}) {
  return (
    <Loaded form={form}>
      {(draft) => {
        if (!draft) return <p className="p-5 text-sm text-muted">Payroll is not available for your company&apos;s country yet.</p>;

        function numberInput(key: TextKey, label: string, kind: "rate" | "limit" | "amount" | "optional") {
          return (
            <input
              className="field max-sm:!px-2"
              type="number"
              step="0.01"
              min={kind === "limit" ? "0.01" : "0"}
              max={kind === "rate" ? "100" : undefined}
              required={kind !== "optional"}
              placeholder={kind === "optional" ? "No ceiling" : undefined}
              aria-label={label}
              value={draft![key]}
              onChange={(event) => form.edit({ ...draft!, [key]: event.target.value })}
            />
          );
        }

        return (
          <>
            {pack && (
              <div className="bg-tint px-5 py-4 text-sm">
                <p className="font-semibold">These rates are estimates. Check them before real pay.</p>
                <details className="mt-1 text-muted">
                  <summary className="cursor-pointer">What to check, and where</summary>
                  <p className="mt-2 max-w-4xl">{pack.text.settingsWarning}</p>
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {pack.links.map((link) => (
                      <a key={link.url} className="text-main underline" href={link.url} target="_blank" rel="noreferrer">{link.label}</a>
                    ))}
                  </p>
                </details>
              </div>
            )}

            <SettingsGroup title="Income tax" description="Each band taxes the part of yearly pay that falls inside it.">
              <table className="w-full max-w-2xl text-sm">
                <thead>
                  <tr className="text-left">
                    <th className="w-[4.5rem] pb-1 sm:w-24"><span className="sr-only">Band</span></th>
                    <th className="field-label-cell pb-1 pr-2 sm:pr-3">Yearly pay up to ({symbol})</th>
                    <th className="field-label-cell w-20 pb-1 sm:w-40">Rate (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {BANDS.map((band) => (
                    <tr key={band.name}>
                      <th scope="row" className="py-1 pr-2 sm:pr-3 text-left font-medium">{band.name}</th>
                      <td className="py-1 pr-2 sm:pr-3">
                        {band.limit ? numberInput(band.limit, `${band.name} yearly limit`, "limit") : <span className="text-muted">Everything above</span>}
                      </td>
                      <td className="py-1">{numberInput(band.rate, `${band.name} rate`, "rate")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="max-w-xs">
                <Field label={`Yearly tax rebate (${symbol})`}>{numberInput("annualRebate", "Yearly tax rebate", "amount")}</Field>
              </div>
            </SettingsGroup>

            <SettingsGroup title={`${pack?.text.fundName ?? "Fund"} contributions`} description={pack?.text.ceilingHint}>
              <table className="w-full max-w-2xl text-sm">
                <thead>
                  <tr className="text-left">
                    <th className="w-[4.5rem] pb-1 sm:w-24"><span className="sr-only">Who pays</span></th>
                    <th className="field-label-cell pb-1 pr-2 sm:pr-3">Monthly ceiling ({symbol})</th>
                    <th className="field-label-cell w-20 pb-1 sm:w-40">Rate (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {SHARES.map((share) => (
                    <tr key={share.name}>
                      <th scope="row" className="py-1 pr-2 sm:pr-3 text-left font-medium">{share.name}</th>
                      <td className="py-1 pr-2 sm:pr-3">{numberInput(share.ceiling, `${share.name} monthly ceiling`, "optional")}</td>
                      <td className="py-1">{numberInput(share.rate, `${share.name} contribution rate`, "rate")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="max-w-xs">
                <Field label="Calculated on">
                  <select className="field" value={draft.contributionBase} onChange={(event) => form.edit({ ...draft, contributionBase: event.target.value as PayrollDraft["contributionBase"] })}>
                    <option value="basic">Basic salary</option>
                    <option value="gross">Gross pay</option>
                  </select>
                </Field>
              </div>
              <CheckRow
                label={`Take employee ${pack?.text.fundName ?? "contributions"} off taxable pay`}
                hint={pack?.text.reducesTaxableHint}
                checked={draft.contributionReducesTaxable}
                onChange={(contributionReducesTaxable) => form.edit({ ...draft, contributionReducesTaxable })}
              />
              <p className="text-xs text-muted">Paid monthly, in {pack?.text.currencyName}. Changes apply to future payroll only.</p>
            </SettingsGroup>
          </>
        );
      }}
    </Loaded>
  );
}
