"use client";

import { useRef, useState } from "react";
import type { LeaveTypeSettings } from "@/domain/companies/settings";
import { isLeaveTypeEnabled, type LeaveRequest, type LeaveStatus, type LeaveType } from "@/domain/leave/leave";
import { Card, Field, buttonPrimary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { EVERY_MINUTE, useApiQuery, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { downloadAttachment, findProblem, uploadFile } from "@/lib/upload";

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

function countDays(startDate: string, endDate: string) {
  const [startYear, startMonth, startDay] = startDate.split("-").map(Number);
  const [endYear, endMonth, endDay] = endDate.split("-").map(Number);
  const start = Date.UTC(startYear, startMonth - 1, startDay);
  const end = Date.UTC(endYear, endMonth - 1, endDay);
  return Math.floor((end - start) / 86_400_000) + 1;
}

function statusStyle(status: LeaveStatus) {
  if (status === "approved") return "border tone-ok";
  if (status === "declined") return "border tone-danger";
  return "border border-line text-muted";
}

export default function EmployeeLeavePage() {
  const requestsQuery = useApiQuery<{ leaveRequests: LeaveRequest[] }>("/me/leave-requests", EVERY_MINUTE);
  const leaveTypesQuery = useApiQuery<LeaveTypeSettings>("/settings/leave-types");
  const refreshApiData = useRefreshApiData();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [chosenType, setLeaveType] = useState<LeaveType>("annual");
  const [reason, setReason] = useState("");
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setError] = useState("");
  const [message, setMessage] = useState("");
  const attachmentInput = useRef<HTMLInputElement>(null);

  const requests = requestsQuery.data?.leaveRequests ?? [];
  const loading = requestsQuery.isPending;
  const error = formError
    || (requestsQuery.error ? errorMessage(requestsQuery.error, "Could not load your leave requests.") : "");
  const leaveTypes = leaveTypesQuery.data;
  const leaveTypesError = leaveTypesQuery.error ? errorMessage(leaveTypesQuery.error, "Could not read leave types.") : "";
  // If the company switches a type off, fall back to annual leave.
  const leaveType = leaveTypes && !isLeaveTypeEnabled(chosenType, leaveTypes) ? "annual" : chosenType;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!leaveTypes) {
      setError("This leave type is unavailable. Select an enabled leave type.");
      return;
    }
    if (!startDate || !endDate || startDate > endDate) {
      setError("Choose a valid date range.");
      return;
    }
    if (!reason.trim()) {
      setError("Enter a reason for your request.");
      return;
    }

    setSaving(true);
    try {
      const attachmentFileId = attachmentFile ? await uploadFile("leave_attachment", attachmentFile) : undefined;
      await api("/me/leave-requests", "POST", { leaveType, startDate, endDate, reason, attachmentFileId });
      setStartDate("");
      setEndDate("");
      setLeaveType("annual");
      setReason("");
      setAttachmentFile(null);
      if (attachmentInput.current) attachmentInput.current.value = "";
      void refreshApiData("/me/leave-requests");
      setMessage("Your leave request was sent for review.");
    } catch (err) {
      setError(errorMessage(err, "Could not submit the leave request."));
    } finally {
      setSaving(false);
    }
  }

  async function handleDownload(id: string) {
    setError("");
    setDownloadingId(id);
    try {
      await downloadAttachment(id);
    } catch (err) {
      setError(errorMessage(err, "Could not download the attachment."));
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="max-w-5xl">
      <p className="mb-6 text-sm text-muted">
        Requests are sent to your company for review. Your request is not approved
        until its status changes.
      </p>
      <p className="mb-6 text-sm text-danger">Annual leave balances are not yet tracked or enforced.</p>

      <Card className="mb-6">
        <h2 className="mb-4 text-lg font-semibold">Request leave</h2>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Leave type">
            <select
              className="field"
              value={leaveType}
              disabled={!leaveTypes || saving}
              onChange={(event) => setLeaveType(event.target.value as LeaveType)}
            >
              <option value="annual">Annual leave</option>
              {leaveTypes?.sickEnabled && <option value="sick">Sick leave</option>}
              {leaveTypes?.otherEnabled && <option value="other">Other</option>}
            </select>
          </Field>
          <div className="hidden sm:block" />
          <Field label="First day">
            <input
              className="field"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              required
            />
          </Field>
          <Field label="Last day">
            <input
              className="field"
              type="date"
              min={startDate || undefined}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              required
            />
          </Field>
          <Field label="Reason">
            <textarea
              className="field min-h-24"
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </Field>
          <Field label="Supporting document (optional)">
            <input
              ref={attachmentInput}
              className="field"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              disabled={saving}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                const attachmentError = file
                  ? findProblem("leave_attachment", file)
                  : null;
                if (attachmentError) {
                  setError(attachmentError);
                  setAttachmentFile(null);
                  event.target.value = "";
                  return;
                }
                setError("");
                setAttachmentFile(file);
              }}
            />
            <p className="mt-1 text-xs text-muted">
              PDF, JPEG, or PNG up to 5 MB.
            </p>
            {attachmentFile && (
              <button
                type="button"
                className="mt-2 text-sm underline"
                onClick={() => {
                  setAttachmentFile(null);
                  if (attachmentInput.current) attachmentInput.current.value = "";
                }}
              >
                Remove {attachmentFile.name}
              </button>
            )}
          </Field>
          <div className="flex items-end">
            <button type="submit" className={`${buttonPrimary} w-full`} disabled={saving || !leaveTypes}>
              {saving ? (
                <SegmentedLoadingIndicator label="Submitting leave request" segmentSize={3} />
              ) : (
                "Submit request"
              )}
            </button>
          </div>
        </form>
        {leaveTypesError && <p role="alert" className="mt-4 text-sm text-danger">Could not load leave types: {leaveTypesError}</p>}
        {error && (
          <p role="alert" className="mt-4 text-sm text-danger">
            {error}
          </p>
        )}
        {message && <p className="mt-4 text-sm text-green-700">{message}</p>}
      </Card>

      <section>
        <h2 className="mb-4 text-lg font-semibold">Your requests</h2>
        {loading && (
          <div className="flex justify-center py-4">
            <SegmentedLoadingIndicator label="Loading leave requests" segmentSize={6} />
          </div>
        )}
        {!loading && requests.length === 0 && !error && (
          <Card>
            <p className="text-sm text-muted">You have not submitted any leave requests.</p>
          </Card>
        )}
        <div className="space-y-3">
          {requests.map((request) => (
            <Card key={request.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-medium">{leaveTypeLabels[request.leaveType]}</h3>
                  <p className="mt-1 text-sm text-muted">
                    {formatDate(request.startDate)} – {formatDate(request.endDate)}
                    {" · "}
                    {countDays(request.startDate, request.endDate)}{" "}
                    {countDays(request.startDate, request.endDate) === 1 ? "day" : "days"}
                  </p>
                </div>
                <span className={`px-3 py-1 text-xs font-medium capitalize ${statusStyle(request.status)}`}>
                  {request.status}
                </span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm">{request.reason}</p>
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
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
