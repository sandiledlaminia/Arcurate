"use client";

import { useRef, useState } from "react";
import BusyLabel from "@/components/BusyLabel";
import type { LeaveTypeSettings } from "@/domain/companies/settings";
import { isLeaveTypeEnabled, type LeaveRequest, type LeaveType } from "@/domain/leave/leave";
import { Card, CardHeader, Field, ReviewBadge, buttonPrimary } from "@/components/ui";
import { EVERY_MINUTE, useApiQuery, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { formatCalendarDate, leaveTypeLabels } from "@/lib/calendar";
import { downloadAttachment, findProblem, uploadFile } from "@/lib/upload";

function countDays(startDate: string, endDate: string) {
  const [startYear, startMonth, startDay] = startDate.split("-").map(Number);
  const [endYear, endMonth, endDay] = endDate.split("-").map(Number);
  const start = Date.UTC(startYear, startMonth - 1, startDay);
  const end = Date.UTC(endYear, endMonth - 1, endDay);
  return Math.floor((end - start) / 86_400_000) + 1;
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
    <div className="grid flex-1 grid-cols-1 gap-5 max-xl:auto-rows-min xl:grid-cols-[26rem_minmax(0,1fr)]">
      <Card flush>
        <CardHeader title="Request leave" note="Your company reviews every request. Your leave balance is not checked here." />
        <form onSubmit={handleSubmit} className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
          <Field label="Leave type">
            <select
              className="field"
              value={leaveType}
              disabled={!leaveTypes || saving}
              onChange={(event) => setLeaveType(event.target.value as LeaveType)}
            >
              <option value="annual">Annual leave</option>
              {leaveTypes?.sickEnabled && <option value="sick">Sick leave</option>}
              {leaveTypes?.otherEnabled && <option value="other">Other leave</option>}
            </select>
          </Field>
          </div>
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
          <div className="sm:col-span-2">
          <Field label="Reason">
            <textarea
              className="field min-h-20"
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </Field>
          </div>
          <div className="sm:col-span-2">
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
          </div>
          <div className="space-y-3 sm:col-span-2">
            {leaveTypesError && <p role="alert" className="text-sm text-danger">Could not load leave types: {leaveTypesError}</p>}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {message && <p role="status" className="text-sm text-[var(--ok)]">{message}</p>}
            <button type="submit" data-tip="leave-send" className={`${buttonPrimary} w-full`} disabled={saving || !leaveTypes}>
              <BusyLabel busy={saving} label="Sending">Send request</BusyLabel>
            </button>
          </div>
        </form>
      </Card>

      <Card flush>
        <CardHeader title="Your requests" />
        {loading && <p className="px-5 py-4 text-sm text-muted">Loading…</p>}
        {!loading && requests.length === 0 && !error && <p className="px-5 py-4 text-sm text-muted">You have not asked for any leave yet.</p>}
        <ul className="divide-y divide-line">
          {requests.map((request) => {
            const days = countDays(request.startDate, request.endDate);
            return (
              <li key={request.id} className="flex items-start justify-between gap-4 px-5 py-3.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{leaveTypeLabels[request.leaveType]}</p>
                  <p className="text-muted">
                    {formatCalendarDate(request.startDate)}
                    {request.endDate !== request.startDate && ` – ${formatCalendarDate(request.endDate)}`} · {days} {days === 1 ? "day" : "days"}
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap break-words">{request.reason}</p>
                  {request.attachment && (
                    <button type="button" className="mt-1 break-all text-left underline underline-offset-2" disabled={downloadingId !== null} onClick={() => handleDownload(request.attachment!.id)}>
                      <BusyLabel busy={downloadingId === request.attachment.id} label="Downloading">{request.attachment.name}</BusyLabel>
                    </button>
                  )}
                </div>
                <ReviewBadge status={request.status} />
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
