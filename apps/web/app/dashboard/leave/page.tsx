"use client";

import { useState } from "react";
import BusyLabel from "@/components/BusyLabel";
import type { LeaveRequest } from "@/domain/leave/leave";
import { Avatar, Card, CardHeader, ReviewBadge, buttonPrimary, buttonSecondary } from "@/components/ui";
import { EVERY_MINUTE, useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { formatCalendarDate, leaveTypeLabels } from "@/lib/calendar";
import { downloadAttachment } from "@/lib/upload";

function dateRange({ startDate, endDate }: LeaveRequest) {
  return startDate === endDate ? formatCalendarDate(startDate) : `${formatCalendarDate(startDate)} – ${formatCalendarDate(endDate)}`;
}

export default function LeavePage() {
  const ownEmployeeId = useMe().data?.employee?.id;
  const { data, error: loadError, isPending: loading } =
    useApiQuery<{ leaveRequests: LeaveRequest[] }>("/leave-requests", EVERY_MINUTE);
  const refreshApiData = useRefreshApiData();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [saving, setSaving] = useState<{ id: string; status: "approved" | "declined" } | null>(null);
  const [reviewError, setReviewError] = useState("");
  const requests = data?.leaveRequests ?? [];
  const error = reviewError || (loadError ? errorMessage(loadError, "Could not load leave requests.") : "");

  async function handleReview(
    request: LeaveRequest,
    status: "approved" | "declined"
  ) {
    setReviewError("");
    setSaving({ id: request.id, status });
    try {
      await api(`/leave-requests/${request.id}/review`, "POST", { status });
    } catch (err) {
      setReviewError(errorMessage(err, "Could not update the request."));
    } finally {
      // Also after a refusal: someone else may have reviewed it first.
      await refreshApiData("/leave-requests");
      void refreshApiData("/leave-notifications");
      setSaving(null);
    }
  }

  async function handleDownload(id: string) {
    setReviewError("");
    setDownloadingId(id);
    try {
      await downloadAttachment(id);
    } catch (err) {
      setReviewError(errorMessage(err, "Could not download the attachment."));
    } finally {
      setDownloadingId(null);
    }
  }

  const waiting = requests.filter((request) => request.status === "pending");
  const forYou = waiting.filter((request) => request.employeeId !== ownEmployeeId).length;
  const reviewed = requests.filter((request) => request.status !== "pending");

  function attachmentLink(request: LeaveRequest) {
    if (!request.attachment) return null;
    return (
      <button
        type="button"
        className="break-all text-left underline underline-offset-2 disabled:opacity-60"
        disabled={downloadingId !== null}
        onClick={() => handleDownload(request.attachment!.id)}
      >
        <BusyLabel busy={downloadingId === request.attachment.id} label="Downloading">{request.attachment.name}</BusyLabel>
      </button>
    );
  }

  return (
    <main className="page">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <Card flush>
        <CardHeader title="Waiting for you" note={loading ? undefined : forYou === 0 ? "Nothing to review." : `${forYou} to review`} />
        {loading && <p className="px-5 py-4 text-sm text-muted">Loading…</p>}
        <ul className="divide-y divide-line">
          {waiting.map((request) => (
            <li key={request.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4 text-sm">
              <div className="flex min-w-0 flex-1 gap-3">
                <Avatar name={request.employeeName} />
                <div className="min-w-0">
                  <p className="font-medium">{request.employeeName}</p>
                  <p className="text-muted">{leaveTypeLabels[request.leaveType]} · {dateRange(request)}</p>
                  <p className="mt-2 whitespace-pre-wrap break-words">{request.reason}</p>
                  {request.attachment && <p className="mt-1">{attachmentLink(request)}</p>}
                </div>
              </div>
              {request.employeeId === ownEmployeeId ? (
                <p className="text-muted">Your own request. Someone else must review it.</p>
              ) : (
                <div className="flex gap-2">
                  <button type="button" data-tip="leave-approve" className={buttonPrimary} disabled={saving !== null} onClick={() => handleReview(request, "approved")}>
                    <BusyLabel busy={saving?.id === request.id && saving.status === "approved"} label="Saving">Approve</BusyLabel>
                  </button>
                  <button type="button" className={buttonSecondary} disabled={saving !== null} onClick={() => handleReview(request, "declined")}>
                    <BusyLabel busy={saving?.id === request.id && saving.status === "declined"} label="Saving">Decline</BusyLabel>
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {!loading && (
        <Card flush className="flex-1">
          <CardHeader title="Reviewed" />
          {reviewed.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">Requests you approve or decline are kept here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Reason</th><th>Document</th><th>Decision</th></tr></thead>
                <tbody>
                  {reviewed.map((request) => (
                    <tr key={request.id}>
                      <td className="font-medium">{request.employeeName}</td>
                      <td className="whitespace-nowrap">{leaveTypeLabels[request.leaveType]}</td>
                      <td className="whitespace-nowrap">{dateRange(request)}</td>
                      <td className="min-w-40 whitespace-pre-wrap break-words text-muted">{request.reason}</td>
                      <td className="min-w-32">{attachmentLink(request) ?? <span className="text-muted">–</span>}</td>
                      <td><ReviewBadge status={request.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </main>
  );
}
