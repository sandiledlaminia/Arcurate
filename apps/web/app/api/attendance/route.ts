import { createHash } from "node:crypto";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { effectiveEntitlements } from "../../../lib/entitlements";
import { attendanceDay, isDocumentId, nextAttendanceAction } from "../../../lib/attendance";

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ error: "Sign in to mark attendance." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("tenantId" in body) || !("requestId" in body)
      || !isDocumentId(body.tenantId) || !isDocumentId(body.requestId)) {
    return Response.json({ error: "Invalid attendance link or request." }, { status: 400 });
  }
  const tagId = "tagId" in body ? body.tagId : undefined;
  const requestedAction = "action" in body ? body.action : undefined;
  if (!((isDocumentId(tagId) && requestedAction === undefined)
      || (tagId === undefined && (requestedAction === "check-in" || requestedAction === "check-out")))) {
    return Response.json({ error: "Invalid attendance link or request." }, { status: 400 });
  }
  const { tenantId, requestId } = body;

  try {
    const app = getApps()[0] ?? initializeApp({ credential: applicationDefault() });
    const token = await getAuth(app).verifyIdToken(authorization.slice(7), true);
    if (!token.email_verified) {
      return Response.json({ error: "Verify your email before marking attendance." }, { status: 403 });
    }

    const db = getFirestore(app);
    const userRef = db.doc(`users/${token.uid}`);
    const tenantRef = db.doc(`tenants/${tenantId}`);
    const result = await db.runTransaction(async (transaction) => {
      const user = await transaction.get(userRef);
      const tenant = await transaction.get(tenantRef);
      const tenantData = tenant.data() ?? {};
      const planId = tenantData.plan;
      const plan = typeof planId === "string" && planId && typeof tenantData.status === "string" && tenantData.status !== "suspended"
        ? await transaction.get(db.doc(`plans/${planId}`)) : null;
      const entitlements = effectiveEntitlements(tenantData, plan?.data());
      if (entitlements.suspended) throw new AttendanceError("Your company is suspended.", 403);
      if (!entitlements.features.has("attendance")) throw new AttendanceError("Attendance is not enabled for your company.", 403);
      const tag = typeof tagId === "string"
        ? await transaction.get(tenantRef.collection("attendanceTags").doc(tagId))
        : null;
      const employeeId = user.data()?.employeeId;
      if (user.data()?.tenantId !== tenantId || !isDocumentId(employeeId)
          || (tag && (!tag.exists || tag.data()?.active !== true))) {
        throw new AttendanceError("This tag or employee account is not authorized.", 403);
      }
      const employee = await transaction.get(tenantRef.collection("employees").doc(employeeId));
      if (!employee.exists || employee.data()?.status !== "active" || employee.data()?.email !== token.email) {
        throw new AttendanceError("This employee account is not active.", 403);
      }
      const requestHash = createHash("sha256").update(`${token.uid}\0${requestId}`).digest("hex");
      const requestRef = tenantRef.collection("attendanceRequests").doc(requestHash);
      const previousRequest = await transaction.get(requestRef);
      if (previousRequest.exists) {
        const previous = previousRequest.data();
        if (previous?.employeeId !== employeeId || previous.tagId !== tagId || previous.requestedAction !== requestedAction) {
          throw new AttendanceError("This request ID has already been used.", 409);
        }
        return { action: previous.action, day: previous.day };
      }
      const now = Timestamp.now();
      const day = attendanceDay(now.toDate());
      const id = createHash("sha256").update(`${employeeId}\0${day}`).digest("hex");
      const ref = tenantRef.collection("attendance").doc(id);
      const snapshot = await transaction.get(ref);
      const data = snapshot.data();
      if (data && (!(data.checkInAt instanceof Timestamp) || typeof data.checkInRequestId !== "string"
          || (data.checkOutRequestId !== undefined && typeof data.checkOutRequestId !== "string"))) {
        throw new Error("Invalid stored attendance record.");
      }
      let action: "check-in" | "check-out" | "duplicate" | "complete";
      if (requestedAction === "check-in") {
        if (data) throw new AttendanceError("You have already checked in today.", 409);
        action = "check-in";
      } else if (requestedAction === "check-out") {
        if (!data) throw new AttendanceError("Check in before checking out.", 409);
        if (data.checkOutRequestId) throw new AttendanceError("You have already checked out today.", 409);
        action = "check-out";
      } else {
        action = nextAttendanceAction(data ? {
          checkInMillis: data.checkInAt.toMillis(),
          checkInRequestId: data.checkInRequestId,
          checkOutRequestId: data.checkOutRequestId,
        } : null, requestId, now.toMillis());
      }
      transaction.create(requestRef, {
        employeeId, action, day, createdAt: now,
        ...(typeof tagId === "string" ? { tagId } : { requestedAction }),
      });
      if (!data && action === "check-in") {
        transaction.create(ref, {
          employeeId, employeeName: employee.data()?.fullName ?? "", uid: token.uid,
          day, checkInAt: now, checkInRequestId: requestId,
          ...(typeof tagId === "string" ? { checkInTagId: tagId } : { checkInSource: "self-service" }),
          verification: "unverified", reviewStatus: "pending",
        });
      } else if (data && action === "check-out" && !data.checkOutRequestId) {
        transaction.update(ref, {
          checkOutAt: now, checkOutRequestId: requestId,
          ...(typeof tagId === "string" ? { checkOutTagId: tagId } : { checkOutSource: "self-service" }),
          reviewStatus: "pending", reviewedBy: null, reviewedAt: null,
        });
      }
      return { action, day };
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AttendanceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (typeof error === "object" && error !== null && "code" in error &&
        typeof error.code === "string" && [
          "auth/argument-error", "auth/id-token-expired", "auth/id-token-revoked",
          "auth/invalid-id-token", "auth/user-disabled", "auth/user-not-found",
        ].includes(error.code)) {
      return Response.json({ error: "Your session is invalid or expired. Sign in again." }, { status: 401 });
    }
    console.error("Attendance request failed:", error);
    return Response.json({ error: "Could not mark attendance. Please try again." }, { status: 500 });
  }
}

class AttendanceError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
