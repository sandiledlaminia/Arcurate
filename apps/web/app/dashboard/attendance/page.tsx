"use client";

import { useState } from "react";
import type { AttendanceRecord, AttendanceTag } from "@/domain/attendance/clock";
import { buttonPrimary, buttonSecondary, Card } from "@/components/ui";
import AttendanceSummary from "@/components/AttendanceSummary";
import { useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";

export default function AttendanceAdminPage() {
  const company = useMe().data?.company;
  const timeZone = company?.timeZone ?? "UTC";
  const tagsQuery = useApiQuery<{ tags: AttendanceTag[] }>("/attendance/tags");
  const recordsQuery = useApiQuery<{ records: AttendanceRecord[] }>("/attendance/records");
  const refreshApiData = useRefreshApiData();
  const [name, setName] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const tags = tagsQuery.data?.tags ?? [];
  const records = recordsQuery.data?.records ?? [];
  const loadError = tagsQuery.error ?? recordsQuery.error;
  const error = actionError || (loadError ? errorMessage(loadError, "Could not load attendance.") : "");
  const time = (value: string) => new Date(value).toLocaleString("en-ZA", { timeZone });

  async function createTag(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setActionError("");
    try {
      await api("/attendance/tags", "POST", { name });
      setName("");
      void refreshApiData("/attendance/tags");
    } catch (err) {
      setActionError(errorMessage(err, "Could not create tag."));
    } finally {
      setBusy(false);
    }
  }

  async function update(path: string, body?: unknown) {
    setActionError("");
    try {
      await api(`/attendance/${path}`, "POST", body);
    } catch (err) {
      setActionError(errorMessage(err, "Could not update attendance."));
    }
    // Reloads the tags, the records and the day's summary.
    void refreshApiData("/attendance");
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">Static NFC links do not prove presence. All attendance requires review. Days use {timeZone} time.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <AttendanceSummary timeZone={timeZone} />
      <Card>
        <h2 className="text-lg font-semibold">Door tags</h2>
        <form onSubmit={createTag} className="mt-4 flex flex-wrap gap-2">
          <input aria-label="Door name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required placeholder="Door name" className="border border-line bg-surface p-2" />
          <button className={buttonPrimary} disabled={busy || !name.trim()}>Create tag</button>
        </form>
        <ul className="mt-4 space-y-4">
          {tags.map((tag) => (
            <li key={tag.id} className="border-t border-line pt-3">
              <p>{tag.name} — {tag.active ? "Active" : "Revoked"}</p>
              <p className="break-all text-sm text-muted">{company ? `${window.location.origin}/attend?tenant=${encodeURIComponent(company.id)}&tag=${encodeURIComponent(tag.id)}` : ""}</p>
              {tag.active && <button className={`${buttonSecondary} mt-2`} onClick={() => void update(`tags/${tag.id}/revoke`)}>Revoke</button>}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">Latest attendance (up to 100)</h2>
        <ul className="mt-4 space-y-4">
          {records.map((record) => (
            <li key={record.id} className="border-t border-line pt-3">
              <p className="font-medium">{record.employeeName} — {record.day}</p>
              <p className="text-sm text-muted">
                In: {time(record.checkInAt)}
                {" · "}Out: {record.checkOutAt ? time(record.checkOutAt) : "Not recorded"}
                {" · "}Unverified · {record.reviewStatus}
              </p>
              {record.reviewStatus === "pending" && <div className="mt-2 flex gap-2">
                {(["approved", "rejected"] as const).map((status) => (
                  <button key={status} className={buttonSecondary} onClick={() => void update(`records/${record.id}/review`, { status })}>{status === "approved" ? "Approve" : "Reject"}</button>
                ))}
              </div>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
