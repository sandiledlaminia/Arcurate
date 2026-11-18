"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from "firebase/firestore";
import { Card, buttonPrimary, buttonSecondary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { auth, db } from "@/lib/firebase";
import {
  downloadLeaveAttachment,
  leaveAttachmentStoragePath,
  type LeaveAttachment,
} from "@/lib/leave-attachments";

type LeaveType = "annual" | "sick" | "other";
type RequestStatus = "pending" | "approved" | "declined";

type LeaveRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  requestedBy: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: RequestStatus;
  createdAt?: Timestamp;
  attachment?: LeaveAttachment;
};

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

function statusStyle(status: RequestStatus) {
  if (status === "approved") return "border tone-ok";
  if (status === "declined") return "border tone-danger";
  return "border border-line text-muted";
}

export default function LeavePage() {
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let unsubscribeRequests: (() => void) | null = null;
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        const currentTenantId = userSnap.data()?.tenantId;
        if (typeof currentTenantId !== "string") {
          throw new Error("No company is linked to this account.");
        }
        if (!active) return;
        setTenantId(currentTenantId);
        setUid(user.uid);
        unsubscribeRequests = onSnapshot(
          query(
            collection(db, "tenants", currentTenantId, "leaveRequests"),
            orderBy("createdAt", "desc")
          ),
          (snapshot) => {
            setRequests(
              snapshot.docs.map((item) => ({
                id: item.id,
                ...(item.data() as Omit<LeaveRequest, "id">),
              }))
            );
            setLoading(false);
            setError("");
          },
          (snapshotError) => {
            setError(snapshotError.message);
            setLoading(false);
          }
        );
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load leave requests."
          );
          setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
      if (unsubscribeRequests) unsubscribeRequests();
    };
  }, []);

  async function handleReview(
    request: LeaveRequest,
    status: "approved" | "declined"
  ) {
    if (!tenantId || !uid) return;
    setError("");
    setSavingId(request.id);
    try {
      await updateDoc(
        doc(db, "tenants", tenantId, "leaveRequests", request.id),
        {
          status,
          reviewedBy: uid,
          reviewedAt: serverTimestamp(),
        }
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update the request."
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleDownload(request: LeaveRequest) {
    if (!tenantId || !request.attachment) return;
    setError("");
    setDownloadingId(request.id);
    try {
      await downloadLeaveAttachment(
        leaveAttachmentStoragePath(
          tenantId,
          request.employeeId,
          request.id
        ),
        request.attachment
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download the attachment."
      );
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
        <div className="flex items-center gap-3 text-sm text-muted">
          <SegmentedLoadingIndicator label="Loading leave requests" segmentSize={6} />
          <span>Loading leave requests...</span>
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
                {request.createdAt && (
                  <p className="mt-1 text-xs text-muted">
                    Submitted{" "}
                    {request.createdAt.toDate().toLocaleDateString("en-GB")}
                  </p>
                )}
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
                onClick={() => handleDownload(request)}
              >
                {downloadingId === request.id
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
                    <span className="inline-flex items-center gap-2">
                      <SegmentedLoadingIndicator label="Saving leave decision" segmentSize={3} />
                      Saving...
                    </span>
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
