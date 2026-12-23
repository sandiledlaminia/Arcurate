"use client";

import { useState } from "react";
import type { LeaveRequest, LeaveStatus, LeaveType } from "@/domain/leave/leave";
import { Card, buttonPrimary, buttonSecondary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { EVERY_MINUTE, useApiQuery, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { downloadAttachment } from "@/lib/upload";

const leaveTypeLabels: Record<LeaveType, string> = {
  annual: "Annual leave",
  sick: "Sick leave",
  other: "Other",
};

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function statusStyle(status: LeaveStatus) {
  if (status === "approved") return "border tone-ok";
  if (status === "declined") return "border tone-danger";
  return "border border-line text-muted";
}

export default function LeavePage() {
  const { data, error: loadError, isPending: loading } =
    useApiQuery<{ leaveRequests: LeaveRequest[] }>("/leave-requests", EVERY_MINUTE);
  const refreshApiData = useRefreshApiData();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState("");
  const requests = data?.leaveRequests ?? [];
  const error = reviewError || (loadError ? errorMessage(loadError, "Could not load leave requests.") : "");

  async function handleReview(
    request: LeaveRequest,
    status: "approved" | "declined"
  ) {
    setReviewError("");
    setSavingId(request.id);
    try {
      await api(`/leave-requests/${request.id}/review`, "POST", { status });
    } catch (err) {
      setReviewError(errorMessage(err, "Could not update the request."));
    } finally {
      // Also after a refusal: someone else may have reviewed it first.
      await refreshApiData("/leave-requests");
      void refreshApiData("/leave-notifications");
      setSavingId(null);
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

  const pendingCount = requests.filter((request) => request.status === "pending").length;

  return (
    <main className="max-w-6xl">
      <p className="mb-6 text-sm text-muted">
        Review employee time-off requests. {pendingCount} pending.
      </p>
      {error && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {error}
        </p>
      )}
      {loading && (
        <div className="flex justify-center py-4">
          <SegmentedLoadingIndicator label="Loading leave requests" segmentSize={6} />
        </div>
      )}
      {!loading && requests.length === 0 && !error && (
        <Card>
          <p className="text-sm text-muted">No leave requests have been submitted.</p>
        </Card>
      )}
      <div className="space-y-4">
        {requests.map((request) => (
          <Card key={request.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-semibold">{request.employeeName}</h2>
                <p className="mt-1 text-sm text-muted">
                  {leaveTypeLabels[request.leaveType]} · {formatDate(request.startDate)}
                  {" – "}
                  {formatDate(request.endDate)}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Submitted{" "}
                  {new Date(request.createdAt).toLocaleDateString("en-GB")}
                </p>
              </div>
              <span className={`px-3 py-1 text-xs font-medium capitalize ${statusStyle(request.status)}`}>
                {request.status}
              </span>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm">{request.reason}</p>
            {request.attachment && (
              <button
                type="button"
                className="mt-3 text-sm font-medium underline"
                disabled={downloadingId !== null}
                onClick={() => handleDownload(request.attachment!.id)}
              >
                {downloadingId === request.attachment.id
                  ? (
                    <span className="inline-flex items-center gap-2">
                      <SegmentedLoadingIndicator label="Downloading attachment" segmentSize={3} />
                      Downloading...
                    </span>
                  )
                  : `Download attachment: ${request.attachment.name}`}
              </button>
            )}
            {request.status === "pending" && (
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleReview(request, "approved")}
                  disabled={savingId !== null}
                  className={buttonPrimary}
                >
                  {savingId === request.id ? (
                    <SegmentedLoadingIndicator label="Saving leave decision" segmentSize={3} />
                  ) : (
                    "Approve"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleReview(request, "declined")}
                  disabled={savingId !== null}
                  className={buttonSecondary}
                >
                  Decline
                </button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </main>
  );
}
