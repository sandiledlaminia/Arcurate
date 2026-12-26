"use client";

import { useState } from "react";
import { localTime, type AttendanceRecord, type AttendanceTag } from "@/domain/attendance/clock";
import { Badge, Card, CardHeader, ReviewBadge, buttonSecondary, buttonSmall } from "@/components/ui";
import AttendanceSummary from "@/components/AttendanceSummary";
import { useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { formatCalendarDate } from "@/lib/calendar";

export default function AttendanceAdminPage() {
  const me = useMe().data;
  const company = me?.company;
  const timeZone = company?.timeZone ?? "UTC";
  const tagsQuery = useApiQuery<{ tags: AttendanceTag[] }>("/attendance/tags");
  const recordsQuery = useApiQuery<{ records: AttendanceRecord[] }>("/attendance/records");
  const refreshApiData = useRefreshApiData();
  const [name, setName] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const tags = tagsQuery.data?.tags ?? [];
  const records = recordsQuery.data?.records ?? [];
  const loadError = tagsQuery.error ?? recordsQuery.error;
  const error = actionError || (loadError ? errorMessage(loadError, "Could not load attendance.") : "");
  const waiting = records.filter((record) => record.reviewStatus === "pending" && record.employeeId !== me?.employee?.id).length;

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

  // The address a tag opens on an employee's phone.
  function tagLink(tag: AttendanceTag) {
    return company ? `${window.location.origin}/attend?tenant=${encodeURIComponent(company.id)}&tag=${encodeURIComponent(tag.id)}` : "";
  }

  async function copyLink(tag: AttendanceTag) {
    setActionError("");
    try {
      await navigator.clipboard.writeText(tagLink(tag));
      setCopiedId(tag.id);
    } catch {
      setActionError(`Your browser blocked copying. The link is: ${tagLink(tag)}`);
    }
  }

  function revoke(tag: AttendanceTag) {
    if (window.confirm(`Revoke the tag "${tag.name}"? It stops working straight away, and cannot be switched on again.`)) {
      void update(`tags/${tag.id}/revoke`);
    }
  }

  return (
    <main className="page">
      {error && <p role="alert" className="break-words text-sm text-danger">{error}</p>}
      <AttendanceSummary timeZone={timeZone} />

      <div className="grid flex-1 grid-cols-1 gap-5 xl:grid-cols-2">
      <Card flush>
        <CardHeader title="Clock records" note={waiting > 0 ? `${waiting} waiting for review` : "Nothing waiting for review"} />
        {records.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted">{recordsQuery.isPending ? "Loading…" : "Nobody has clocked in yet."}</p>
        ) : (
          <div className="max-h-[28rem] overflow-auto">
            <table className="data-table">
              <thead><tr><th>Employee</th><th>Day</th><th>In</th><th>Out</th><th>Review</th></tr></thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td className="font-medium">{record.employeeName}</td>
                    <td className="whitespace-nowrap">{formatCalendarDate(record.day)}</td>
                    <td>{localTime(new Date(record.checkInAt), timeZone)}</td>
                    <td>{record.checkOutAt ? localTime(new Date(record.checkOutAt), timeZone) : "–"}</td>
                    <td>
                      {record.reviewStatus === "pending" && record.employeeId === me?.employee?.id ? (
                        <span className="text-muted">Someone else must review yours</span>
                      ) : record.reviewStatus === "pending" ? (
                        <span className="flex gap-2">
                          <button data-tip="attendance-approve" className={buttonSmall} onClick={() => void update(`records/${record.id}/review`, { status: "approved" })}>Approve</button>
                          <button className={buttonSmall} onClick={() => void update(`records/${record.id}/review`, { status: "rejected" })}>Reject</button>
                        </span>
                      ) : <ReviewBadge status={record.reviewStatus} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {records.length >= 100 && <p className="border-t border-line px-5 py-3 text-xs text-muted">Showing the latest 100.</p>}
      </Card>

      <Card flush>
        <CardHeader title="Door tags" note="Employees tap a tag with their phone to clock in or out. A tap does not prove they were there.">
          <form onSubmit={createTag} className="flex w-full gap-2 sm:w-auto">
            <input aria-label="Door name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required placeholder="Door name" className="field min-w-0 sm:!w-52" />
            <button data-tip="tag-add" className={`${buttonSecondary} shrink-0`} disabled={busy || !name.trim()}>Add tag</button>
          </form>
        </CardHeader>
        {tags.length === 0 && <p className="px-5 py-4 text-sm text-muted">{tagsQuery.isPending ? "Loading…" : "No door tags yet."}</p>}
        <ul className="divide-y divide-line">
          {tags.map((tag) => (
            <li key={tag.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-sm">
              <span className="flex items-center gap-3">
                <span className="font-medium">{tag.name}</span>
                <Badge tone={tag.active ? "green" : "gray"}>{tag.active ? "Active" : "Revoked"}</Badge>
              </span>
              {tag.active && (
                <span className="flex gap-2">
                  <button type="button" data-tip="tag-copy" className={buttonSmall} onClick={() => void copyLink(tag)}>{copiedId === tag.id ? "Link copied" : "Copy link"}</button>
                  <button type="button" className={buttonSmall} onClick={() => revoke(tag)}>Revoke</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>
      </div>
    </main>
  );
}
